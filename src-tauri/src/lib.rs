mod cache;
mod commands;
mod export;
mod models;
mod services;
mod session;

use commands::{
    export_batch, export_image, generate_preview, generate_thumbnail, import_files,
    pick_output_directory, read_exif,
};
use session::{load_image_session, save_image_session};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            cache::ensure_cache_dirs(&app.handle())?;
            session::ensure_app_data_dir(&app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            import_files,
            pick_output_directory,
            load_image_session,
            save_image_session,
            generate_thumbnail,
            generate_preview,
            read_exif,
            export_image,
            export_batch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
