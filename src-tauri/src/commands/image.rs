use tauri::AppHandle;

use crate::cache;
use crate::export;
use crate::models::{EditOperation, ExportItem, ExportOptions, ExportResult, PreviewResult};
use crate::services::{apply_pipeline, create_preview, create_thumbnail, resolve_output_format};

#[tauri::command]
pub fn generate_thumbnail(app: AppHandle, path: String) -> Result<String, String> {
    cache::ensure_cache_dirs(&app)?;
    let output = cache::thumbnail_path(&app, &path)?;

    if !output.exists() {
        create_thumbnail(&path, &output)?;
    }

    Ok(output.to_string_lossy().to_string())
}

fn generate_preview_inner(
    app: &AppHandle,
    path: &str,
    operations: &[EditOperation],
) -> Result<PreviewResult, String> {
    cache::ensure_cache_dirs(app)?;

    let operations_key = if operations.is_empty() {
        "original".to_string()
    } else {
        format!(
            "{:x}",
            md5::compute(serde_json::to_string(operations).map_err(|e| e.to_string())?)
        )
    };

    let output_format = resolve_output_format(operations);
    let extension = crate::services::format_file_extension(&output_format);
    let output = cache::preview_path(app, path, &operations_key, extension)?;

    let (width, height, size) = if operations.is_empty() {
        create_preview(path, &output)?
    } else {
        apply_pipeline(path, operations, &output)?
    };

    Ok(PreviewResult {
        preview_path: output.to_string_lossy().to_string(),
        width,
        height,
        size,
    })
}

#[tauri::command]
pub async fn generate_preview(
    app: AppHandle,
    path: String,
    operations: Vec<EditOperation>,
) -> Result<PreviewResult, String> {
    tauri::async_runtime::spawn_blocking(move || generate_preview_inner(&app, &path, &operations))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn read_exif(path: String) -> Result<serde_json::Value, String> {
    Err(format!("read_exif not implemented: {path}"))
}

#[tauri::command]
pub fn export_image(
    path: String,
    output_path: String,
    operations: Vec<EditOperation>,
) -> Result<ExportResult, String> {
    export::export_single(&path, &output_path, &operations)
}

#[tauri::command]
pub fn export_batch(
    items: Vec<ExportItem>,
    options: ExportOptions,
) -> Result<Vec<ExportResult>, String> {
    export::export_batch_inner(&items, &options)
}
