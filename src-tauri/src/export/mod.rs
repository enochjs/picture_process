use std::path::Path;

use crate::models::{EditOperation, ExportItem, ExportOptions, ExportResult};
use crate::services::apply_pipeline;

pub fn export_single(
    input_path: &str,
    output_path: &str,
    operations: &[EditOperation],
) -> Result<ExportResult, String> {
    export_one(input_path, output_path, operations)
}

pub fn export_batch_inner(
    items: &[ExportItem],
    options: &ExportOptions,
) -> Result<Vec<ExportResult>, String> {
    let output_dir = Path::new(&options.output_dir);
    if output_dir.exists() && !output_dir.is_dir() {
        return Err(format!(
            "export target must be a directory, not a file: {}",
            options.output_dir
        ));
    }
    std::fs::create_dir_all(output_dir).map_err(|e| e.to_string())?;

    let mut results = Vec::with_capacity(items.len());

    for item in items {
        let output_path = resolve_output_path(output_dir, &item.output_name, options.overwrite)?;
        results.push(export_one(&item.path, &output_path, &item.operations)?);
    }

    Ok(results)
}

fn export_one(
    input_path: &str,
    output_path: &str,
    operations: &[EditOperation],
) -> Result<ExportResult, String> {
    let output = Path::new(output_path);

    if paths_resolve_to_same_file(Path::new(input_path), output) {
        return Ok(ExportResult {
            input_path: input_path.to_string(),
            output_path: output_path.to_string(),
            success: false,
            error: Some("refusing to overwrite the source image file".into()),
        });
    }

    if let Some(parent) = output.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let result: Result<(), String> = if operations.is_empty() {
        std::fs::copy(input_path, output).map_err(|e| e.to_string()).map(|_| ())
    } else {
        apply_pipeline(input_path, operations, output).map(|_| ())
    };

    match result {
        Ok(()) => Ok(ExportResult {
            input_path: input_path.to_string(),
            output_path: output_path.to_string(),
            success: true,
            error: None,
        }),
        Err(error) => Ok(ExportResult {
            input_path: input_path.to_string(),
            output_path: output_path.to_string(),
            success: false,
            error: Some(error),
        }),
    }
}

fn paths_resolve_to_same_file(left: &Path, right: &Path) -> bool {
    if left == right {
        return true;
    }

    match (std::fs::canonicalize(left), std::fs::canonicalize(right)) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    }
}

fn resolve_output_path(
    output_dir: &Path,
    output_name: &str,
    overwrite: bool,
) -> Result<String, String> {
    let file_name = Path::new(output_name)
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| !name.is_empty())
        .ok_or_else(|| format!("invalid output name: {output_name}"))?;

    let mut candidate = output_dir.join(file_name);

    if overwrite || !candidate.exists() {
        return Ok(candidate.to_string_lossy().to_string());
    }

    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("export");
    let extension = Path::new(file_name)
        .extension()
        .and_then(|s| s.to_str())
        .map(|ext| format!(".{ext}"))
        .unwrap_or_default();

    let mut index = 1u32;
    loop {
        candidate = output_dir.join(format!("{stem} ({index}){extension}"));
        if !candidate.exists() {
            return Ok(candidate.to_string_lossy().to_string());
        }
        index += 1;
        if index > 10_000 {
            return Err(format!("could not resolve unique path for {output_name}"));
        }
    }
}
