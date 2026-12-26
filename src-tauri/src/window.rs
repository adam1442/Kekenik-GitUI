//! Every window is created here, so that all of them keep their webview data in
//! the portable folder and remember their place.

use kekenik_core::store::{self, WindowState};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

use crate::commands::AppState;

pub const MAIN: &str = "main";

/// A new label must also be listed in `capabilities/default.json`.
pub fn create(app: &AppHandle, label: &str) -> tauri::Result<WebviewWindow> {
    let mut config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or(tauri::Error::WindowNotFound)?;
    config.label = label.to_string();
    // Windows 10 has square corners: the page rounds them on a clear window,
    // which must then have no shadow or frame around it.
    if cfg!(windows) {
        config.transparent = true;
        config.shadow = false;
    }
    let data_dir = &app.state::<AppState>().data_dir;
    // WKWebView (macOS) ignores the data directory; see docs/PORTABILITY.md.
    let window = tauri::WebviewWindowBuilder::from_config(app, &config)?
        .data_directory(data_dir.join("webview"))
        .build()?;
    if label == MAIN {
        if let Some(state) = store::load_window(data_dir) {
            restore(&window, state);
        }
        fit_to_screen(&window);
    }
    Ok(window)
}

fn restore(window: &WebviewWindow, state: WindowState) {
    // The saved monitor may be gone, for example on another PC.
    let visible = window.available_monitors().is_ok_and(|monitors| {
        monitors.iter().any(|monitor| {
            let (origin, size) = (monitor.position(), monitor.size());
            let x = state.x.saturating_add(100);
            let y = state.y.saturating_add(20);
            x >= origin.x
                && y >= origin.y
                && x < origin.x + size.width as i32
                && y < origin.y + size.height as i32
        })
    });
    if visible {
        let _ = window.set_size(PhysicalSize::new(state.width, state.height));
        let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
    }
    if state.maximized {
        let _ = window.maximize();
    }
}

/// Scaled laptop screens (1366×768 at 125 % or 150 %) are smaller than the
/// default window, so it is maximized rather than left hanging off the edge.
fn fit_to_screen(window: &WebviewWindow) {
    let Ok(Some(monitor)) = window.current_monitor() else {
        return;
    };
    let Ok(size) = window.outer_size() else {
        return;
    };
    let area = monitor.work_area().size;
    if size.width > area.width || size.height > area.height {
        let _ = window.maximize();
    }
}

pub fn remember(app: &AppHandle, label: &str) {
    if label != MAIN {
        return;
    }
    let Some(window) = app.get_webview_window(label) else {
        return;
    };
    if window.is_minimized().unwrap_or(true) {
        return;
    }
    let state = app.state::<AppState>();
    let maximized = window.is_maximized().unwrap_or(false);
    // While maximized, keep the earlier bounds to return to.
    let previous = store::load_window(&state.data_dir).filter(|_| maximized);
    let next = match (previous, window.outer_position(), window.inner_size()) {
        (Some(previous), ..) => WindowState {
            maximized,
            ..previous
        },
        (None, Ok(position), Ok(size)) => WindowState {
            version: 1,
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
            maximized,
        },
        _ => return,
    };
    if let Err(error) = store::save_window(&state.data_dir, &next) {
        state.log.error(&format!("window state not saved: {error}"));
    }
}
