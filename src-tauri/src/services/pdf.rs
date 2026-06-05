use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::UNIX_EPOCH;

use tauri::AppHandle;
#[cfg(not(target_os = "macos"))]
use tauri::Manager;

use crate::cache;

const PDF_RENDER_CACHE_VERSION: &str = "pdf_render_v2_upright";

const PDF_RENDER_SCRIPT: &str = r#"
import AppKit
import Foundation
import PDFKit

let args = CommandLine.arguments
guard args.count == 3 else {
    fputs("usage: render_pdf.swift <input-pdf> <output-dir>\n", stderr)
    exit(64)
}

let inputURL = URL(fileURLWithPath: args[1])
let outputURL = URL(fileURLWithPath: args[2], isDirectory: true)
let allowedNameScalars = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
let underscore = "_".unicodeScalars.first!
let inputBaseName = inputURL.deletingPathExtension().lastPathComponent
let safeBaseName = String(String.UnicodeScalarView(inputBaseName.unicodeScalars.map {
    allowedNameScalars.contains($0) ? $0 : underscore
}))
let outputPrefix = safeBaseName.isEmpty ? "document" : safeBaseName

guard let document = PDFDocument(url: inputURL) else {
    fputs("failed to open PDF\n", stderr)
    exit(65)
}

let fileManager = FileManager.default
try fileManager.createDirectory(at: outputURL, withIntermediateDirectories: true)

let pageCount = document.pageCount
guard pageCount > 0 else {
    fputs("PDF has no pages\n", stderr)
    exit(66)
}

let baseScale: CGFloat = 2.0
let maxPixelEdge: CGFloat = 4096.0

for pageIndex in 0..<pageCount {
    guard let page = document.page(at: pageIndex) else {
        fputs("failed to read page \(pageIndex + 1)\n", stderr)
        exit(67)
    }

    let bounds = page.bounds(for: .cropBox)
    let scale = min(baseScale, maxPixelEdge / max(bounds.width, bounds.height))
    let pixelWidth = max(1, Int((bounds.width * scale).rounded(.up)))
    let pixelHeight = max(1, Int((bounds.height * scale).rounded(.up)))

    guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
          let context = CGContext(
            data: nil,
            width: pixelWidth,
            height: pixelHeight,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
          ) else {
        fputs("failed to create render context for page \(pageIndex + 1)\n", stderr)
        exit(68)
    }

    context.setFillColor(NSColor.white.cgColor)
    context.fill(CGRect(x: 0, y: 0, width: pixelWidth, height: pixelHeight))
    context.saveGState()
    context.scaleBy(x: scale, y: scale)
    context.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
    page.draw(with: .cropBox, to: context)
    context.restoreGState()

    guard let cgImage = context.makeImage() else {
        fputs("failed to create image for page \(pageIndex + 1)\n", stderr)
        exit(69)
    }

    let bitmap = NSBitmapImageRep(cgImage: cgImage)
    guard let pngData = bitmap.representation(using: .png, properties: [:]) else {
        fputs("failed to encode PNG for page \(pageIndex + 1)\n", stderr)
        exit(70)
    }

    let pageName = String(format: "%@_page_%04d.png", outputPrefix, pageIndex + 1)
    let pageURL = outputURL.appendingPathComponent(pageName)
    try pngData.write(to: pageURL, options: .atomic)
    print(pageURL.path)
}
"#;

pub fn render_pdf_pages(app: &AppHandle, pdf_path: &str) -> Result<Vec<PathBuf>, String> {
    render_pdf_pages_platform(app, pdf_path)
}

#[cfg(target_os = "macos")]
fn render_pdf_pages_platform(app: &AppHandle, pdf_path: &str) -> Result<Vec<PathBuf>, String> {
    let pdf = Path::new(pdf_path);
    if !pdf.is_file() {
        return Err(format!("PDF file not found: {pdf_path}"));
    }

    let output_dir = pdf_output_dir(app, pdf_path)?;
    std::fs::create_dir_all(&output_dir).map_err(|e| e.to_string())?;

    let swift_cache_dir = cache::swift_module_cache_dir(app)?;
    let mut child = Command::new("/usr/bin/swift")
        .arg("-")
        .arg(pdf_path)
        .arg(&output_dir)
        .env("CLANG_MODULE_CACHE_PATH", &swift_cache_dir)
        .env("SWIFT_MODULE_CACHE_PATH", &swift_cache_dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("failed to start PDF renderer: {error}"))?;

    {
        let stdin = child
            .stdin
            .as_mut()
            .ok_or_else(|| "failed to open PDF renderer stdin".to_string())?;
        stdin
            .write_all(PDF_RENDER_SCRIPT.as_bytes())
            .map_err(|error| format!("failed to write PDF renderer script: {error}"))?;
    }

    let output = child
        .wait_with_output()
        .map_err(|error| format!("PDF renderer failed: {error}"))?;

    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if error.is_empty() {
            format!("PDF renderer exited with status {}", output.status)
        } else {
            error
        });
    }

    let rendered_paths = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(PathBuf::from)
        .collect::<Vec<_>>();

    if rendered_paths.is_empty() {
        return Err("PDF renderer did not produce any pages".to_string());
    }

    Ok(rendered_paths)
}

#[cfg(not(target_os = "macos"))]
fn render_pdf_pages_platform(app: &AppHandle, pdf_path: &str) -> Result<Vec<PathBuf>, String> {
    let pdf = Path::new(pdf_path);
    if !pdf.is_file() {
        return Err(format!("PDF file not found: {pdf_path}"));
    }

    let output_dir = pdf_output_dir(app, pdf_path)?;
    std::fs::create_dir_all(&output_dir).map_err(|e| e.to_string())?;

    let output_prefix = output_dir.join(format!("{}_page", safe_file_stem(pdf)));
    let mut attempted = Vec::new();

    for command_path in pdftoppm_candidates(app) {
        attempted.push(command_path.display().to_string());
        let output = match Command::new(&command_path)
            .arg("-png")
            .arg("-r")
            .arg("144")
            .arg(pdf_path)
            .arg(&output_prefix)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
        {
            Ok(output) => output,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(error) => {
                return Err(format!(
                    "failed to start pdftoppm at {}: {error}",
                    command_path.display()
                ));
            }
        };

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if stderr.is_empty() {
                format!("pdftoppm exited with status {}", output.status)
            } else {
                stderr
            });
        }

        return collect_poppler_pages(&output_dir, &output_prefix);
    }

    Err(format!(
        "pdftoppm not found. Install Poppler and add it to PATH, or bundle it under src-tauri/resources/poppler. Tried: {}",
        attempted.join(", ")
    ))
}

fn pdf_output_dir(app: &AppHandle, pdf_path: &str) -> Result<PathBuf, String> {
    let metadata = std::fs::metadata(pdf_path).map_err(|e| e.to_string())?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let key = cache::cache_key(&format!(
        "{PDF_RENDER_CACHE_VERSION}:{pdf_path}:{}:{modified}",
        metadata.len()
    ));
    Ok(cache::pdf_pages_dir(app)?.join(key))
}

#[cfg(not(target_os = "macos"))]
fn pdftoppm_candidates(app: &AppHandle) -> Vec<PathBuf> {
    let executable_name = if cfg!(windows) {
        "pdftoppm.exe"
    } else {
        "pdftoppm"
    };

    let mut candidates = Vec::new();

    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("poppler").join(executable_name));
        candidates.push(resource_dir.join("bin").join(executable_name));
        candidates.push(resource_dir.join(executable_name));
    }

    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(exe_dir) = current_exe.parent() {
            candidates.push(exe_dir.join("poppler").join(executable_name));
            candidates.push(exe_dir.join(executable_name));
        }
    }

    candidates.push(PathBuf::from(executable_name));
    candidates
}

#[cfg(not(target_os = "macos"))]
fn collect_poppler_pages(output_dir: &Path, output_prefix: &Path) -> Result<Vec<PathBuf>, String> {
    let prefix = output_prefix
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| "invalid PDF output prefix".to_string())?;
    let expected_prefix = format!("{prefix}-");
    let mut pages = Vec::new();

    for entry in std::fs::read_dir(output_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };

        if !file_name.starts_with(&expected_prefix)
            || path.extension().and_then(|ext| ext.to_str()) != Some("png")
        {
            continue;
        }

        let page_number = file_name
            .trim_start_matches(&expected_prefix)
            .trim_end_matches(".png")
            .parse::<usize>()
            .unwrap_or(usize::MAX);
        pages.push((page_number, path));
    }

    pages.sort_by_key(|(page_number, _)| *page_number);
    let pages = pages.into_iter().map(|(_, path)| path).collect::<Vec<_>>();

    if pages.is_empty() {
        return Err("pdftoppm did not produce any pages".to_string());
    }

    Ok(pages)
}

#[cfg(not(target_os = "macos"))]
fn safe_file_stem(path: &Path) -> String {
    let stem = path
        .file_stem()
        .and_then(|name| name.to_str())
        .unwrap_or("document");
    let safe = stem
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '_'
            }
        })
        .collect::<String>();

    if safe.is_empty() {
        "document".to_string()
    } else {
        safe
    }
}
