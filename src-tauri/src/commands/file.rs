use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

use crate::cache::{self, is_supported_image};
use crate::models::ImageFile;
use crate::services::import_image_file;

#[tauri::command]
pub async fn import_files(
    app: AppHandle,
    paths: Vec<String>,
) -> Result<Vec<ImageFile>, String> {
    tauri::async_runtime::spawn_blocking(move || import_files_inner(&app, paths))
        .await
        .map_err(|error| error.to_string())?
}

fn import_files_inner(app: &AppHandle, paths: Vec<String>) -> Result<Vec<ImageFile>, String> {
    cache::ensure_cache_dirs(app)?;

    let mut imported = Vec::new();

    for path in paths {
        if !is_supported_image(&path) {
            continue;
        }

        match import_single(app, &path) {
            Ok(file) => imported.push(file),
            Err(error) => eprintln!("import failed for {path}: {error}"),
        }
    }

    Ok(imported)
}

fn import_single(app: &AppHandle, path: &str) -> Result<ImageFile, String> {
    let thumbnail_output = cache::thumbnail_path(app, path)?;
    import_image_file(path, &thumbnail_output)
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
