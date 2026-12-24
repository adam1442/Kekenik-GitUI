mod commands;
mod git;
mod paths;
mod store;

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{Manager, WebviewWindowBuilder};

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let executable = std::env::current_exe()?;
            let appimage = std::env::var_os("APPIMAGE").map(PathBuf::from);
            let data_dir = paths::data_dir(&executable, appimage.as_deref())
                .ok_or("cannot locate the program folder")?;
            std::fs::create_dir_all(&data_dir)?;

            // The window is created here so the webview profile also stays in
            // the portable folder (ignored by WKWebView on macOS).
            let config = app
                .config()
                .app
                .windows
                .first()
                .cloned()
                .ok_or("missing window configuration")?;
            app.manage(commands::AppState {
                data_dir: data_dir.clone(),
                opened: Mutex::new(HashSet::new()),
            });
            WebviewWindowBuilder::from_config(app.handle(), &config)?
                .data_directory(data_dir.join("webview"))
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::settings_load,
            commands::settings_save,
            commands::repo_pick,
            commands::repo_recent,
            commands::repo_open,
            commands::git_run,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Kekenik");
}
