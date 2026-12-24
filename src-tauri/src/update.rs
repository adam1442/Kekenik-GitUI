//! Update commands. The work is in `kekenik_core::update`; this adds the state
//! between "check", "download" and "restart", and starts the new version.

use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use kekenik_core::paths::Os;
use kekenik_core::update::{self, Install, Release};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};

use crate::commands::{blocking, lock, AppState, CommandError};
use crate::window;

#[derive(Default)]
pub struct Updates {
    release: Mutex<Option<Release>>,
    downloaded: Mutex<Option<PathBuf>>,
    /// Present while a download runs.
    cancel: Mutex<Option<Arc<AtomicBool>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Available {
    version: String,
    notes: String,
    size: u64,
}

#[derive(Serialize)]
pub struct Status {
    /// This copy can replace itself.
    supported: bool,
    available: Option<Available>,
}

impl From<update::Error> for CommandError {
    fn from(error: update::Error) -> Self {
        match error {
            update::Error::Network(detail) => Self::new("network", detail),
            update::Error::Untrusted(detail) => Self::new("update-untrusted", detail),
            update::Error::Cancelled => Self::new("cancelled", ""),
            update::Error::Install(detail) => Self::new("update-install", detail),
        }
    }
}

fn install() -> Option<Install> {
    let executable = std::env::current_exe().ok()?;
    let appimage = std::env::var_os("APPIMAGE").map(PathBuf::from);
    update::detect(Os::CURRENT, &executable, appimage.as_deref())
}

fn folder(state: &AppState) -> PathBuf {
    state.data_dir.join("updates")
}

/// Removes what the last update left behind. The previous program can still be
/// closing, so deleting it is retried for a while in the background.
pub fn clean_up(state: &AppState) {
    let program = state.program_dir.clone();
    let updates = folder(state);
    if update::clean_up(&program, &updates).is_empty() {
        return;
    }
    std::thread::spawn(move || {
        for _ in 0..10 {
            std::thread::sleep(std::time::Duration::from_secs(2));
            if update::clean_up(&program, &updates).is_empty() {
                break;
            }
        }
    });
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Status, CommandError> {
    blocking(app, |state| {
        let release = update::check(env!("CARGO_PKG_VERSION"), Os::CURRENT)?;
        let available = release.as_ref().map(|release| Available {
            version: release.version.clone(),
            notes: release.notes.clone(),
            size: release.artifact.size,
        });
        *lock(&state.updates.release) = release;
        *lock(&state.updates.downloaded) = None;
        Ok(Status {
            supported: install().is_some(),
            available,
        })
    })
    .await
}

#[tauri::command]
pub async fn update_download(
    app: AppHandle,
    on_progress: Channel<u64>,
) -> Result<(), CommandError> {
    blocking(app, move |state| {
        let release = lock(&state.updates.release)
            .clone()
            .ok_or_else(|| CommandError::new("not-allowed", "check for updates first"))?;
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut running = lock(&state.updates.cancel);
            if running.is_some() {
                return Err(CommandError::new("update-busy", "already downloading"));
            }
            *running = Some(cancel.clone());
        }
        let result = update::download(&release, &folder(state), &cancel, &mut |done| {
            let _ = on_progress.send(done);
        });
        *lock(&state.updates.cancel) = None;
        *lock(&state.updates.downloaded) = Some(result?);
        Ok(())
    })
    .await
}

#[tauri::command]
pub fn update_cancel(state: State<'_, AppState>) {
    if let Some(cancel) = lock(&state.updates.cancel).as_ref() {
        cancel.store(true, Ordering::Relaxed);
    }
}

/// Swaps the files, starts the new version and closes this one.
#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), CommandError> {
    let handle = app.clone();
    blocking(app.clone(), move |state| {
        // Git must not run while its own files are replaced.
        let _idle = state
            .busy
            .try_write()
            .map_err(|_| CommandError::new("update-busy", "git is running"))?;
        let install = install()
            .ok_or_else(|| CommandError::new("update-install", "not a release package"))?;
        let release = lock(&state.updates.release).clone();
        let downloaded = lock(&state.updates.downloaded).clone();
        let (Some(release), Some(downloaded)) = (release, downloaded) else {
            return Err(CommandError::new("not-allowed", "nothing was downloaded"));
        };
        update::check_file(&downloaded, &release.artifact, update::PUBLIC_KEY)?;
        let updates = folder(state);
        let moves = update::stage(&install, &downloaded, &updates.join("staging"))?;
        window::remember(&handle, window::MAIN);
        let swapped = update::swap(&moves)?;
        let started = update::record(&updates, &swapped)
            .and_then(|()| start(state, &install).map_err(update::Error::from));
        if let Err(error) = started {
            swapped.restore()?;
            return Err(error.into());
        }
        state.log.info(&format!("updated to {}", release.version));
        Ok(())
    })
    .await?;
    app.exit(0);
    Ok(())
}

fn start(state: &AppState, install: &Install) -> std::io::Result<()> {
    let mut command = Command::new(install.program_dir.join(&install.launch));
    command.current_dir(&install.program_dir);
    // The new copy sets up its own folders from the original environment.
    for (name, value) in &state.replaced {
        match value {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
    if cfg!(target_os = "linux") {
        for name in ["APPIMAGE", "APPDIR", "ARGV0", "OWD"] {
            command.env_remove(name);
        }
    }
    command.spawn().map(drop)
}
