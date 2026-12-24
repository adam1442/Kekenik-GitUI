//! Finds the portable data folder and points every temporary or cache location
//! inside it, before any window or child process exists.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

use kekenik_core::paths::{self, Launch, Os, RootError};

use crate::messages;

pub struct Paths {
    pub program_dir: PathBuf,
    pub data_dir: PathBuf,
    /// Variables changed for this process, to restore for programs that belong
    /// to the desktop, such as the file manager.
    pub replaced: Vec<(&'static str, Option<OsString>)>,
}

pub enum StartupError {
    Root(RootError),
    Window(String),
    WebViewMissing,
}

pub fn prepare() -> Result<Paths, StartupError> {
    let executable = std::env::current_exe().map_err(|_| StartupError::Root(RootError::Unknown))?;
    let appimage = std::env::var_os("APPIMAGE").map(PathBuf::from);
    let appdir = std::env::var_os("APPDIR").map(PathBuf::from);
    let launch = Launch {
        executable: &executable,
        appimage: appimage.as_deref(),
        appdir: appdir.as_deref(),
    };
    let program_dir = paths::program_dir(Os::CURRENT, &launch).map_err(StartupError::Root)?;
    let data_dir = paths::open_data_dir(Os::CURRENT, &launch).map_err(StartupError::Root)?;

    let temporary = data_dir.join("tmp");
    // Leftovers of the previous run; a second running copy keeps what is in use.
    let _ = std::fs::remove_dir_all(&temporary);
    paths::ensure_writable(&temporary).map_err(StartupError::Root)?;
    let mut replaced = Vec::new();
    let mut redirect = |name: &'static str, folder: &Path| {
        replaced.push((name, std::env::var_os(name)));
        std::env::set_var(name, folder);
    };
    for name in ["TMPDIR", "TEMP", "TMP"] {
        redirect(name, &temporary);
    }
    if cfg!(target_os = "linux") {
        redirect("XDG_CACHE_HOME", &data_dir.join("cache"));
        redirect("XDG_DATA_HOME", &data_dir.join("share"));
    }
    Ok(Paths {
        program_dir,
        data_dir,
        replaced,
    })
}

/// A native dialog needs no webview, so it writes nothing anywhere.
pub fn show_blocking_error(error: &StartupError) {
    let text = match error {
        StartupError::Root(RootError::NotWritable { data_dir, reason }) => {
            messages::not_writable(&data_dir.display().to_string(), reason)
        }
        StartupError::Root(RootError::Translocated(_)) => messages::TRANSLOCATED.to_string(),
        StartupError::Root(RootError::Unknown) => messages::NO_PROGRAM_FOLDER.to_string(),
        StartupError::Window(reason) => messages::window_failed(reason),
        StartupError::WebViewMissing => messages::WEBVIEW_MISSING.to_string(),
    };
    eprintln!("{}: {text}", messages::ERROR_TITLE);
    rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Error)
        .set_title(messages::ERROR_TITLE)
        .set_description(text)
        .show();
}
