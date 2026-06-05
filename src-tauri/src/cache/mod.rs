use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

const THUMBNAILS_DIR: &str = "thumbnails";
const PREVIEWS_DIR: &str = "previews";
const TEMP_DIR: &str = "temp";
const PDF_PAGES_DIR: &str = "pdf_pages";
const SWIFT_MODULE_CACHE_DIR: &str = "swift_module_cache";

pub fn ensure_cache_dirs(app: &AppHandle) -> Result<(), String> {
    for dir in [THUMBNAILS_DIR, PREVIEWS_DIR, TEMP_DIR] {
        std::fs::create_dir_all(cache_subdir(app, dir)?).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn thumbnails_dir(app: &AppHandle) -> Result<PathBuf, String> {
    cache_subdir(app, THUMBNAILS_DIR)
}

pub fn previews_dir(app: &AppHandle) -> Result<PathBuf, String> {
    cache_subdir(app, PREVIEWS_DIR)
}

pub fn pdf_pages_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = cache_subdir(app, TEMP_DIR)?.join(PDF_PAGES_DIR);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

pub fn swift_module_cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = cache_subdir(app, TEMP_DIR)?.join(SWIFT_MODULE_CACHE_DIR);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

pub fn cache_key(path: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(path.as_bytes());
    format!("{:x}", hasher.finalize())
}

pub fn thumbnail_path(app: &AppHandle, source_path: &str) -> Result<PathBuf, String> {
    Ok(thumbnails_dir(app)?.join(format!("{}_oriented_v2.jpg", cache_key(source_path))))
}

pub fn preview_path(
    app: &AppHandle,
    source_path: &str,
    operations_key: &str,
    extension: &str,
) -> Result<PathBuf, String> {
    let ext = extension.trim_start_matches('.');
    Ok(previews_dir(app)?.join(format!(
        "{}_{}.{}",
        cache_key(source_path),
        operations_key,
        ext
    )))
}

fn cache_subdir(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    app.path()
        .app_cache_dir()
        .map_err(|e| e.to_string())
        .map(|dir| dir.join(name))
}

pub fn is_supported_image(path: &str) -> bool {
    let file_path = Path::new(path);
    if !file_path.is_file() {
        return false;
    }

    file_path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "jpg" | "jpeg" | "png" | "webp" | "gif" | "tif" | "tiff" | "avif" | "bmp"
            )
        })
        .unwrap_or(false)
}

pub fn is_supported_pdf(path: &str) -> bool {
    let file_path = Path::new(path);
    if !file_path.is_file() {
        return false;
    }

    file_path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("pdf"))
        .unwrap_or(false)
}
