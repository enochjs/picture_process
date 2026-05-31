use tauri::AppHandle;

use crate::cache::{self, is_supported_image};
use crate::models::ImageFile;
use crate::services::{create_thumbnail, read_image_file};

#[tauri::command]
pub fn import_files(app: AppHandle, paths: Vec<String>) -> Result<Vec<ImageFile>, String> {
    cache::ensure_cache_dirs(&app)?;

    let mut imported = Vec::new();

    for path in paths {
        if !is_supported_image(&path) {
            continue;
        }

        match import_single(&app, &path) {
            Ok(file) => imported.push(file),
            Err(error) => eprintln!("import failed for {path}: {error}"),
        }
    }

    Ok(imported)
}

fn import_single(app: &AppHandle, path: &str) -> Result<ImageFile, String> {
    let mut file = read_image_file(path)?;
    let thumbnail_output = cache::thumbnail_path(app, path)?;

    if !thumbnail_output.exists() {
        create_thumbnail(path, &thumbnail_output)?;
    }

    file.thumbnail_path = Some(thumbnail_output.to_string_lossy().to_string());
    Ok(file)
}

#[tauri::command]
pub fn pick_output_directory() -> Result<Option<String>, String> {
    Ok(None)
}
