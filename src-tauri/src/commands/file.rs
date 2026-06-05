use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

use crate::cache::{self, is_supported_image, is_supported_pdf};
use crate::models::ImageFile;
use crate::services::{import_image_file, render_pdf_pages};

#[tauri::command]
pub async fn import_files(app: AppHandle, paths: Vec<String>) -> Result<Vec<ImageFile>, String> {
    tauri::async_runtime::spawn_blocking(move || import_files_inner(&app, paths))
        .await
        .map_err(|error| error.to_string())?
}

fn import_files_inner(app: &AppHandle, paths: Vec<String>) -> Result<Vec<ImageFile>, String> {
    cache::ensure_cache_dirs(app)?;

    let mut imported = Vec::new();
    let mut errors = Vec::new();

    for path in paths {
        if is_supported_image(&path) {
            match import_single(app, &path) {
                Ok(file) => imported.push(file),
                Err(error) => {
                    eprintln!("import failed for {path}: {error}");
                    errors.push(format!("{path}: {error}"));
                }
            }
        } else if is_supported_pdf(&path) {
            match import_pdf(app, &path) {
                Ok(mut files) => imported.append(&mut files),
                Err(error) => {
                    eprintln!("PDF import failed for {path}: {error}");
                    errors.push(format!("{path}: {error}"));
                }
            }
        }
    }

    if imported.is_empty() && !errors.is_empty() {
        return Err(errors.join("\n"));
    }

    Ok(imported)
}

fn import_single(app: &AppHandle, path: &str) -> Result<ImageFile, String> {
    let thumbnail_output = cache::thumbnail_path(app, path)?;
    import_image_file(path, &thumbnail_output)
}

fn import_pdf(app: &AppHandle, path: &str) -> Result<Vec<ImageFile>, String> {
    let rendered_pages = render_pdf_pages(app, path)?;
    let mut imported = Vec::with_capacity(rendered_pages.len());

    for page_path in rendered_pages {
        let page_path = page_path.to_string_lossy().to_string();
        let file = import_single(app, &page_path)?;
        imported.push(file);
    }

    Ok(imported)
}

#[tauri::command]
pub async fn pick_output_directory(app: AppHandle) -> Result<Option<String>, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let (tx, rx) = std::sync::mpsc::sync_channel(1);

    let mut dialog = app.dialog().file().set_title("选择导出文件夹");
    #[cfg(any(windows, target_os = "macos"))]
    {
        dialog = dialog.set_parent(&window);
    }
    dialog.pick_folder(move |folder| {
        let _ = tx.send(folder);
    });

    let folder = tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|error| error.to_string())?
        .map_err(|_| "folder picker closed".to_string())?;

    Ok(folder.map(|path| path.simplified().to_string()))
}
