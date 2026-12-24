//! The only surface the webview can call.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::{git, store};

pub struct AppState {
    pub data_dir: PathBuf,
    /// Repositories opened in this session; git runs nowhere else.
    pub opened: Mutex<HashSet<String>>,
}

#[derive(Serialize)]
pub struct CommandError {
    code: &'static str,
    detail: String,
}

impl CommandError {
    fn new(code: &'static str, detail: impl ToString) -> Self {
        Self {
            code,
            detail: detail.to_string(),
        }
    }

    fn storage(error: std::io::Error) -> Self {
        Self::new("storage", error)
    }
}

impl From<git::GitError> for CommandError {
    fn from(error: git::GitError) -> Self {
        match error {
            git::GitError::NotAllowed(what) => Self::new("not-allowed", what),
            git::GitError::NotFound => Self::new("git-not-found", ""),
            git::GitError::MissingFolder(path) => Self::new("folder-missing", path),
            git::GitError::Io(detail) => Self::new("io", detail),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: &'static str,
    data_dir: String,
    git_version: Option<String>,
}

#[derive(Serialize)]
pub struct GitOutput {
    code: i32,
    stdout: String,
    stderr: String,
}

async fn blocking<T: Send + 'static>(
    task: impl FnOnce() -> Result<T, CommandError> + Send + 'static,
) -> Result<T, CommandError> {
    tauri::async_runtime::spawn_blocking(task)
        .await
        .map_err(|error| CommandError::new("io", error))?
}

/// Resolves the work tree root of `folder` and marks it as opened.
fn register(state: &AppState, folder: &Path) -> Result<String, CommandError> {
    let args = ["rev-parse".to_string(), "--show-toplevel".to_string()];
    let output = git::run(folder, &args)?;
    if output.code != 0 {
        return Err(CommandError::new("not-a-repository", output.stderr));
    }
    let root = output.stdout.trim_end_matches(['\n', '\r']).to_string();
    store::remember_repository(&state.data_dir, &root).map_err(CommandError::storage)?;
    state
        .opened
        .lock()
        .map_err(|error| CommandError::new("io", error))?
        .insert(root.clone());
    Ok(root)
}

#[tauri::command]
pub async fn app_info(state: State<'_, AppState>) -> Result<AppInfo, CommandError> {
    let data_dir = state.data_dir.display().to_string();
    blocking(move || {
        Ok(AppInfo {
            version: env!("CARGO_PKG_VERSION"),
            data_dir,
            git_version: git::version(),
        })
    })
    .await
}

#[tauri::command]
pub async fn settings_load(state: State<'_, AppState>) -> Result<Option<String>, CommandError> {
    store::load_settings(&state.data_dir).map_err(CommandError::storage)
}

#[tauri::command]
pub async fn settings_save(
    state: State<'_, AppState>,
    contents: String,
) -> Result<(), CommandError> {
    store::save_settings(&state.data_dir, &contents).map_err(CommandError::storage)
}

#[tauri::command]
pub async fn repo_pick(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, CommandError> {
    let Some(folder) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let folder = folder
        .into_path()
        .map_err(|error| CommandError::new("io", error))?;
    register(&state, &folder).map(Some)
}

#[tauri::command]
pub async fn repo_recent(state: State<'_, AppState>) -> Result<Vec<String>, CommandError> {
    store::recent_repositories(&state.data_dir).map_err(CommandError::storage)
}

#[tauri::command]
pub async fn repo_open(state: State<'_, AppState>, path: String) -> Result<String, CommandError> {
    let known = store::recent_repositories(&state.data_dir).map_err(CommandError::storage)?;
    if !known.contains(&path) {
        return Err(CommandError::new("not-allowed", path));
    }
    register(&state, Path::new(&path))
}

#[tauri::command]
pub async fn git_run(
    state: State<'_, AppState>,
    repository: String,
    args: Vec<String>,
) -> Result<GitOutput, CommandError> {
    let opened = state
        .opened
        .lock()
        .map_err(|error| CommandError::new("io", error))?
        .contains(&repository);
    if !opened {
        return Err(CommandError::new("not-allowed", repository));
    }
    blocking(move || {
        let output = git::run(Path::new(&repository), &args)?;
        Ok(GitOutput {
            code: output.code,
            stdout: output.stdout,
            stderr: output.stderr,
        })
    })
    .await
}
