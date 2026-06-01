use std::path::PathBuf;

use tauri::{AppHandle, Manager};

const SESSION_FILE: &str = "session.json";

pub fn ensure_app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

fn session_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(ensure_app_data_dir(app)?.join(SESSION_FILE))
}

#[tauri::command]
pub fn load_image_session(app: AppHandle) -> Result<Option<String>, String> {
    let path = session_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }

    std::fs::read_to_string(path)
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_image_session(app: AppHandle, payload: String) -> Result<(), String> {
    let path = session_path(&app)?;
    std::fs::write(path, payload).map_err(|error| error.to_string())
}
