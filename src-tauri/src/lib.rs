mod commands;
mod messages;
mod startup;
mod update;
mod window;

use tauri::{DragDropEvent, Manager, RunEvent, WindowEvent};

pub fn run() {
    // Before anything that could write to the user profile or need a window.
    let paths = match startup::prepare() {
        Ok(paths) => paths,
        Err(error) => {
            startup::show_blocking_error(&error);
            std::process::exit(1);
        }
    };
    // Without the runtime a window cannot be created; say so in a native dialog.
    let webview_ready = tauri::webview_version().is_ok_and(|v| !v.is_empty() && v != "0.0.0.0");
    if cfg!(windows) && !webview_ready {
        startup::show_blocking_error(&startup::StartupError::WebViewMissing);
        std::process::exit(1);
    }
    let state = commands::AppState::new(paths);
    update::clean_up(&state);
    let log = state.log.clone();
    std::panic::set_hook(Box::new(move |panic| log.error(&panic.to_string())));
    state.log.info(&format!(
        "Kekenik {} started; git: {:?}",
        env!("CARGO_PKG_VERSION"),
        state.git_info().version
    ));

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(state)
        .setup(|app| {
            window::create(app.handle(), window::MAIN)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                commands::dropped(&window.state::<commands::AppState>(), paths);
            }
            if matches!(event, WindowEvent::CloseRequested { .. }) {
                window::remember(window.app_handle(), window.label());
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::git_detect,
            commands::settings_load,
            commands::settings_save,
            commands::repo_recent,
            commands::repo_open,
            commands::repo_security,
            commands::repo_trust,
            commands::folder_trust,
            commands::folder_pick,
            commands::repo_adopt,
            commands::file_read,
            commands::file_write,
            commands::file_read_base64,
            commands::file_show,
            commands::repo_watch,
            commands::repo_state_exists,
            commands::git_run,
            commands::git_cancel,
            commands::identity_load,
            commands::identity_detect,
            commands::identity_save,
            commands::token_status,
            commands::token_save,
            commands::token_unlock,
            commands::token_forget,
            commands::open_data_folder,
            commands::folder_create,
            commands::repo_forget,
            commands::github_api,
            commands::drop_listen,
            commands::editor_get,
            commands::editor_pick,
            commands::editor_clear,
            commands::open_terminal,
            commands::open_web,
            update::update_check,
            update::update_download,
            update::update_cancel,
            update::update_install,
        ])
        .build(tauri::generate_context!());
    match app {
        Ok(app) => app.run(|app, event| {
            // Exiting without closing the window must still keep its place.
            if matches!(event, RunEvent::ExitRequested { .. }) {
                window::remember(app, window::MAIN);
            }
        }),
        Err(error) => {
            startup::show_blocking_error(&startup::StartupError::Window(error.to_string()));
            std::process::exit(1);
        }
    }
}
