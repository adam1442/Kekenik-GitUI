//! The only surface the webview can call.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, RwLock};
use std::time::Duration;

use crate::update::Updates;
use kekenik_core::git::allow::{self, Kind};
use kekenik_core::git::clone;
use kekenik_core::git::discover::{discover, GitInfo};
use kekenik_core::git::identity::{self, Identity};
use kekenik_core::git::queue::Queue;
use kekenik_core::git::run::{Output, Request, Runner};
use kekenik_core::git::{harden, GitError};
use kekenik_core::logging::Logger;
use kekenik_core::secrets::{Mode, SecretError, Status, TokenVault};
use kekenik_core::{bytes, files, github, open, store, watch};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

use crate::{messages, startup::Paths};

pub struct AppState {
    pub data_dir: PathBuf,
    pub program_dir: PathBuf,
    pub replaced: Vec<(&'static str, Option<std::ffi::OsString>)>,
    pub log: Arc<Logger>,
    git: RwLock<GitInfo>,
    /// Repositories opened in this session; git runs nowhere else.
    opened: Mutex<HashSet<String>>,
    /// Folders picked for creating or downloading a project.
    picked: Mutex<HashSet<String>>,
    /// The folder Git last refused because another account owns it, and the
    /// `safe.directory` value Git asked for.
    refused: Mutex<Option<(PathBuf, String)>>,
    queue: Queue,
    /// Destinations of downloads in progress.
    cloning: Mutex<HashSet<PathBuf>>,
    /// Where folders dropped on the window are reported.
    drop: Mutex<Option<Channel<String>>>,
    /// Watches the project on screen; replaced when another one is shown.
    watcher: Mutex<Option<Box<dyn std::any::Any + Send>>>,
    operations: Mutex<HashMap<String, Arc<AtomicBool>>>,
    vault: TokenVault,
    /// Held shared while git runs; an update needs it alone.
    pub busy: RwLock<()>,
    pub updates: Updates,
}

pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

fn find_git(program_dir: &Path) -> GitInfo {
    discover(program_dir, std::env::var_os("PATH").as_deref())
}

impl AppState {
    pub fn new(paths: Paths) -> Self {
        Self {
            log: Arc::new(Logger::new(&paths.data_dir)),
            git: RwLock::new(find_git(&paths.program_dir)),
            opened: Mutex::default(),
            picked: Mutex::default(),
            refused: Mutex::default(),
            queue: Queue::default(),
            cloning: Mutex::default(),
            drop: Mutex::default(),
            watcher: Mutex::default(),
            operations: Mutex::default(),
            vault: TokenVault::new(&paths.data_dir),
            busy: RwLock::default(),
            updates: Updates::default(),
            data_dir: paths.data_dir,
            program_dir: paths.program_dir,
            replaced: paths.replaced,
        }
    }

    pub fn git_info(&self) -> GitInfo {
        self.git.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    fn runner(&self) -> Result<Runner, CommandError> {
        let info = self.git_info();
        match info.path {
            Some(git) if info.usable => Ok(Runner {
                git,
                data_dir: self.data_dir.clone(),
            }),
            _ => Err(GitError::NotFound.into()),
        }
    }

    fn ensure_opened(&self, repository: &str) -> Result<(), CommandError> {
        if lock(&self.opened).contains(repository) {
            Ok(())
        } else {
            Err(CommandError::new("not-allowed", repository))
        }
    }

    fn trusted(&self, repository: &str) -> Result<bool, CommandError> {
        Ok(store::repositories(&self.data_dir)?
            .iter()
            .any(|r| r.path == repository && r.trusted))
    }
}

#[derive(Debug, Serialize)]
pub struct CommandError {
    code: &'static str,
    detail: String,
}

impl CommandError {
    pub fn new(code: &'static str, detail: impl ToString) -> Self {
        Self {
            code,
            detail: detail.to_string(),
        }
    }
}

impl From<std::io::Error> for CommandError {
    fn from(error: std::io::Error) -> Self {
        Self::new("storage", error)
    }
}

impl From<GitError> for CommandError {
    fn from(error: GitError) -> Self {
        match error {
            GitError::NotAllowed(what) => Self::new("not-allowed", what),
            GitError::NotFound => Self::new("git-not-found", ""),
            GitError::MissingFolder(path) => Self::new("folder-missing", path),
            GitError::Cancelled => Self::new("cancelled", ""),
            GitError::TimedOut => Self::new("timed-out", ""),
            GitError::Io(detail) => Self::new("io", detail),
        }
    }
}

impl From<SecretError> for CommandError {
    fn from(error: SecretError) -> Self {
        match error {
            SecretError::InvalidToken => Self::new("token-invalid", ""),
            SecretError::WeakPassphrase => Self::new("passphrase-weak", ""),
            SecretError::WrongPassphrase => Self::new("passphrase-wrong", ""),
            SecretError::Unreadable => Self::new("token-unreadable", ""),
            SecretError::Unsupported => Self::new("token-unsupported", ""),
            SecretError::Io(detail) => Self::new("storage", detail),
        }
    }
}

/// Runs slow work (processes, disk, key derivation) off the UI thread.
pub async fn blocking<T: Send + 'static>(
    app: AppHandle,
    task: impl FnOnce(&AppState) -> Result<T, CommandError> + Send + 'static,
) -> Result<T, CommandError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let result = task(&state);
        if let Err(error) = &result {
            state
                .log
                .error(&format!("{}: {}", error.code, error.detail));
        }
        result
    })
    .await
    .map_err(|error| CommandError::new("io", error))?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: &'static str,
    data_dir: String,
    git: GitInfo,
}

#[tauri::command]
pub async fn app_info(state: State<'_, AppState>) -> Result<AppInfo, CommandError> {
    Ok(AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        data_dir: state.data_dir.display().to_string(),
        git: state.git_info(),
    })
}

/// Looks for git again, after the user installed it.
#[tauri::command]
pub async fn git_detect(app: AppHandle) -> Result<GitInfo, CommandError> {
    blocking(app, |state| {
        let info = find_git(&state.program_dir);
        *state.git.write().unwrap_or_else(|e| e.into_inner()) = info.clone();
        Ok(info)
    })
    .await
}

#[derive(Serialize)]
pub struct SavedSettings {
    contents: Option<String>,
    recovered: bool,
}

#[tauri::command]
pub async fn settings_load(app: AppHandle) -> Result<SavedSettings, CommandError> {
    blocking(app, |state| {
        let loaded = store::load_settings(&state.data_dir)?;
        Ok(SavedSettings {
            contents: loaded.value,
            recovered: loaded.recovered,
        })
    })
    .await
}

#[tauri::command]
pub async fn settings_save(app: AppHandle, contents: String) -> Result<(), CommandError> {
    blocking(app, move |state| {
        Ok(store::save_settings(&state.data_dir, &contents)?)
    })
    .await
}

/// Resolves the work tree root of `folder` and marks it as opened.
fn register(state: &AppState, folder: PathBuf) -> Result<String, CommandError> {
    let request = Request {
        repository: folder.clone(),
        args: vec!["rev-parse".into(), "--show-toplevel".into()],
        ..Request::default()
    };
    let output = state
        .runner()?
        .run(request, &state.queue, &AtomicBool::new(false))
        .map_err(|error| match error {
            // Reading the config fails first when the folder is not a project.
            GitError::Io(detail) => CommandError::new("not-a-repository", detail),
            other => other.into(),
        })?;
    if output.code != 0 {
        let code = if output.stderr.contains("dubious ownership") {
            *lock(&state.refused) =
                identity::safe_directory(&output.stderr).map(|value| (folder, value));
            "unsafe-directory"
        } else {
            "not-a-repository"
        };
        return Err(CommandError::new(code, output.stderr));
    }
    let root = output.stdout.trim_end_matches(['\n', '\r']).to_string();
    store::remember_repository(&state.data_dir, &root)?;
    lock(&state.opened).insert(root.clone());
    Ok(root)
}

#[tauri::command]
pub async fn repo_recent(app: AppHandle) -> Result<Vec<String>, CommandError> {
    blocking(app, |state| {
        Ok(store::repositories(&state.data_dir)?
            .into_iter()
            .map(|r| r.path)
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn repo_open(app: AppHandle, path: String) -> Result<String, CommandError> {
    blocking(app, move |state| {
        if !store::repositories(&state.data_dir)?
            .iter()
            .any(|r| r.path == path)
        {
            return Err(CommandError::new("not-allowed", path));
        }
        register(state, PathBuf::from(bytes::to_os(&path)))
    })
    .await
}

/// Trusts the folder Git last refused. The page passes no path, and a native
/// dialog asks first, so the page cannot do this on its own.
#[tauri::command]
pub async fn folder_trust(app: AppHandle) -> Result<Option<String>, CommandError> {
    let dialog = app.clone();
    blocking(app, move |state| {
        let Some((folder, value)) = lock(&state.refused).clone() else {
            return Ok(None);
        };
        let allowed = dialog
            .dialog()
            .message(messages::folder_question(&value))
            .title(messages::FOLDER_TITLE)
            .buttons(MessageDialogButtons::OkCancelCustom(
                messages::FOLDER_CONFIRM.into(),
                messages::FOLDER_CANCEL.into(),
            ))
            .blocking_show();
        if !allowed {
            return Ok(None);
        }
        identity::add_safe_directory(&state.runner()?.git, &state.data_dir, &value)?;
        lock(&state.refused).take();
        register(state, folder).map(Some)
    })
    .await
}

#[derive(Serialize)]
pub struct Security {
    trusted: bool,
    /// Settings of the project that are switched off while it is untrusted.
    blocked: Vec<String>,
}

/// Scripts in `.git/hooks`, other than the samples every new project has.
fn has_hooks(repository: &Path) -> bool {
    std::fs::read_dir(repository.join(".git/hooks")).is_ok_and(|entries| {
        entries
            .flatten()
            .any(|e| e.path().extension().is_none_or(|x| x != "sample"))
    })
}

fn security(state: &AppState, repository: &str) -> Result<Security, CommandError> {
    state.ensure_opened(repository)?;
    let keys = state
        .runner()?
        .local_config_keys(Path::new(&bytes::to_os(repository)))?;
    let mut blocked = harden::blocked_keys(&keys);
    if has_hooks(Path::new(&bytes::to_os(repository))) {
        blocked.push("hooks".to_string());
    }
    Ok(Security {
        trusted: state.trusted(repository)?,
        blocked,
    })
}

#[tauri::command]
pub async fn repo_security(app: AppHandle, repository: String) -> Result<Security, CommandError> {
    blocking(app, move |state| security(state, &repository)).await
}

/// Granting trust is confirmed in a native dialog, so the page cannot do it
/// on its own.
#[tauri::command]
pub async fn repo_trust(
    app: AppHandle,
    repository: String,
    trusted: bool,
) -> Result<Security, CommandError> {
    let dialog = app.clone();
    blocking(app, move |state| {
        let current = security(state, &repository)?;
        let allowed = !trusted
            || dialog
                .dialog()
                .message(messages::trust_question(&repository, &current.blocked))
                .title(messages::TRUST_TITLE)
                .buttons(MessageDialogButtons::OkCancelCustom(
                    messages::TRUST_CONFIRM.into(),
                    messages::TRUST_CANCEL.into(),
                ))
                .blocking_show();
        if allowed {
            store::set_trusted(&state.data_dir, &repository, trusted)?;
        }
        security(state, &repository)
    })
    .await
}

#[derive(Serialize)]
pub struct GitOutput {
    code: i32,
    stdout: String,
    stderr: String,
    truncated: bool,
}

/// Runs git; a download that does not finish leaves no folder behind.
fn run_cleaning_up(
    state: &AppState,
    request: Request,
    cancel: &AtomicBool,
) -> Result<Output, CommandError> {
    let runner = state.runner()?;
    allow::validate(&request.args)?;
    let exists = |path: &Path| CommandError::new("folder-exists", path.display());
    let target =
        clone::Target::claim(&request.repository, &request.args).map_err(|path| exists(&path))?;
    if let Some(target) = &target {
        if !lock(&state.cloning).insert(target.path().to_path_buf()) {
            return Err(exists(target.path()));
        }
    }
    let result = runner.run(request, &state.queue, cancel);
    if let Some(target) = &target {
        if !matches!(&result, Ok(output) if output.code == 0) {
            if let Err(error) = target.discard() {
                state
                    .log
                    .error(&format!("partial clone not removed: {error}"));
            }
        }
        lock(&state.cloning).remove(target.path());
    }
    Ok(result?)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn git_run(
    app: AppHandle,
    state: State<'_, AppState>,
    repository: String,
    args: Vec<String>,
    stdin: Option<String>,
    operation_id: Option<String>,
    timeout_ms: Option<u64>,
    on_progress: Channel<String>,
) -> Result<GitOutput, CommandError> {
    // `init` and `clone` also run in a folder the user picked for them.
    let creating = args.first().is_some_and(|a| a == "init" || a == "clone");
    if !(creating && lock(&state.picked).contains(&repository)) {
        state.ensure_opened(&repository)?;
    }
    // Registered before any waiting so that an early cancel is not lost.
    let cancel = Arc::new(AtomicBool::new(false));
    if let Some(id) = &operation_id {
        lock(&state.operations).insert(id.clone(), cancel.clone());
    }
    let result = blocking(app, move |state| {
        let _running = state.busy.read().unwrap_or_else(|e| e.into_inner());
        let network = matches!(allow::validate(&args), Ok(Kind::Network));
        let request = Request {
            repository: PathBuf::from(bytes::to_os(&repository)),
            trusted: state.trusted(&repository)?,
            token: network.then(|| state.vault.token()).flatten(),
            args,
            stdin,
            timeout: timeout_ms.map(Duration::from_millis),
            progress: Some(Arc::new(move |line| {
                let _ = on_progress.send(line);
            })),
        };
        let Output {
            code,
            stdout,
            stderr,
            truncated,
        } = run_cleaning_up(state, request, &cancel)?;
        Ok(GitOutput {
            code,
            stdout,
            stderr,
            truncated,
        })
    })
    .await;
    if let Some(id) = &operation_id {
        lock(&state.operations).remove(id);
    }
    result
}

#[tauri::command]
pub async fn folder_pick(app: AppHandle) -> Result<Option<String>, CommandError> {
    let dialog = app.clone();
    blocking(app, move |state| {
        let Some(folder) = dialog.dialog().file().blocking_pick_folder() else {
            return Ok(None);
        };
        let folder = folder
            .into_path()
            .map_err(|error| CommandError::new("io", error))?;
        let folder = bytes::from_os(folder.as_os_str());
        lock(&state.picked).insert(folder.clone());
        Ok(Some(folder))
    })
    .await
}

/// Opens a project created in a picked folder, or in the folder `name` in it.
#[tauri::command]
pub async fn repo_adopt(
    app: AppHandle,
    folder: String,
    name: Option<String>,
) -> Result<String, CommandError> {
    blocking(app, move |state| {
        if !lock(&state.picked).contains(&folder) {
            return Err(CommandError::new("not-allowed", folder));
        }
        let mut path = PathBuf::from(bytes::to_os(&folder));
        if let Some(name) = name {
            let mut parts = Path::new(&name).components();
            match (parts.next(), parts.next()) {
                (Some(std::path::Component::Normal(part)), None) => path.push(part),
                _ => return Err(CommandError::new("not-allowed", name)),
            }
        }
        register(state, path)
    })
    .await
}

#[tauri::command]
pub async fn file_read(
    app: AppHandle,
    repository: String,
    path: String,
) -> Result<files::Content, CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        Ok(files::read(Path::new(&bytes::to_os(&repository)), &path)?)
    })
    .await
}

#[tauri::command]
pub async fn file_write(
    app: AppHandle,
    repository: String,
    path: String,
    text: String,
) -> Result<(), CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        Ok(files::write(
            Path::new(&bytes::to_os(&repository)),
            &path,
            &text,
        )?)
    })
    .await
}

#[tauri::command]
pub async fn file_read_base64(
    app: AppHandle,
    repository: String,
    path: String,
) -> Result<Option<String>, CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        let root = PathBuf::from(bytes::to_os(&repository));
        Ok(files::read_base64(&root, &path)?)
    })
    .await
}

/// Opens a project file in an editor, or shows it in the file manager.
#[tauri::command]
pub async fn file_show(
    app: AppHandle,
    repository: String,
    path: String,
    reveal: bool,
) -> Result<(), CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        let root = PathBuf::from(bytes::to_os(&repository));
        let file = files::locate(&root, &path)?;
        let command = if reveal {
            open::reveal(&file)
        } else {
            match chosen_editor(state) {
                Some(program) => open::with_editor(&program, &file),
                None => open::editor(&file, std::env::var_os("PATH").as_deref()),
            }
        };
        launch(state, command)
    })
    .await
}

/// The editor picked in Settings, if it still exists on this computer.
fn chosen_editor(state: &AppState) -> Option<PathBuf> {
    let saved = std::fs::read_to_string(state.data_dir.join(EDITOR_FILE)).ok()?;
    let program = PathBuf::from(bytes::to_os(saved.trim_end_matches('\n')));
    open::is_editor(&program).then_some(program)
}

const EDITOR_FILE: &str = "editor.txt";

#[tauri::command]
pub async fn editor_get(app: AppHandle) -> Result<Option<String>, CommandError> {
    blocking(app, |state| {
        Ok(chosen_editor(state).map(|path| path.to_string_lossy().into_owned()))
    })
    .await
}

/// The program can only be chosen in a native dialog, never by the page.
#[tauri::command]
pub async fn editor_pick(app: AppHandle) -> Result<Option<String>, CommandError> {
    let dialog = app.clone();
    blocking(app, move |state| {
        let Some(file) = dialog.dialog().file().blocking_pick_file() else {
            return Ok(chosen_editor(state).map(|path| path.to_string_lossy().into_owned()));
        };
        let program = file
            .into_path()
            .map_err(|error| CommandError::new("io", error))?;
        if !open::is_editor(&program) {
            return Err(CommandError::new("not-allowed", program.display()));
        }
        std::fs::write(
            state.data_dir.join(EDITOR_FILE),
            bytes::from_os(program.as_os_str()),
        )?;
        Ok(Some(program.to_string_lossy().into_owned()))
    })
    .await
}

#[tauri::command]
pub async fn editor_clear(app: AppHandle) -> Result<(), CommandError> {
    blocking(app, |state| {
        match std::fs::remove_file(state.data_dir.join(EDITOR_FILE)) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    })
    .await
}

#[tauri::command]
pub async fn open_terminal(app: AppHandle, repository: String) -> Result<(), CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        let folder = PathBuf::from(bytes::to_os(&repository));
        launch(state, open::terminal(&folder))
    })
    .await
}

#[tauri::command]
pub async fn open_web(app: AppHandle, url: String) -> Result<(), CommandError> {
    blocking(app, move |state| {
        if !open::is_web_address(&url) {
            return Err(CommandError::new("not-allowed", url));
        }
        launch(state, open::browser(&url))
    })
    .await
}

/// Reports changes in the project until another project is watched.
#[tauri::command]
pub async fn repo_watch(
    app: AppHandle,
    repository: String,
    on_change: Channel<bool>,
) -> Result<(), CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        lock(&state.watcher).take();
        let watcher = watch::watch(Path::new(&bytes::to_os(&repository)), move || {
            let _ = on_change.send(true);
        })
        .map_err(|error| CommandError::new("io", error))?;
        *lock(&state.watcher) = Some(Box::new(watcher));
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn repo_state_exists(
    app: AppHandle,
    repository: String,
    name: String,
) -> Result<bool, CommandError> {
    blocking(app, move |state| {
        state.ensure_opened(&repository)?;
        let root = PathBuf::from(bytes::to_os(&repository));
        let request = Request {
            repository: root.clone(),
            args: vec!["rev-parse".into(), "--git-dir".into()],
            trusted: state.trusted(&repository)?,
            ..Request::default()
        };
        let output = state
            .runner()?
            .run(request, &state.queue, &AtomicBool::new(false))?;
        if output.code != 0 {
            return Err(CommandError::new("not-a-repository", output.stderr));
        }
        let git_dir = bytes::to_os(output.stdout.trim_end_matches(['\n', '\r']));
        Ok(files::state_exists(&root.join(git_dir), &name)?)
    })
    .await
}

#[tauri::command]
pub async fn git_cancel(
    state: State<'_, AppState>,
    operation_id: String,
) -> Result<(), CommandError> {
    if let Some(cancel) = lock(&state.operations).get(&operation_id) {
        cancel.store(true, Ordering::SeqCst);
    }
    Ok(())
}

#[tauri::command]
pub async fn identity_load(app: AppHandle) -> Result<Identity, CommandError> {
    blocking(app, |state| {
        Ok(identity::load(&state.runner()?.git, &state.data_dir))
    })
    .await
}

#[tauri::command]
pub async fn identity_detect(app: AppHandle) -> Result<Identity, CommandError> {
    blocking(app, |state| {
        Ok(identity::detect(&state.runner()?.git, &state.data_dir))
    })
    .await
}

#[tauri::command]
pub async fn identity_save(app: AppHandle, identity: Identity) -> Result<(), CommandError> {
    blocking(app, move |state| {
        identity::save(&state.runner()?.git, &state.data_dir, &identity)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn token_status(app: AppHandle) -> Result<Status, CommandError> {
    blocking(app, |state| Ok(state.vault.status())).await
}

#[tauri::command]
pub async fn token_save(
    app: AppHandle,
    token: String,
    mode: Mode,
    passphrase: String,
) -> Result<Status, CommandError> {
    blocking(app, move |state| {
        state.vault.save(&token, mode, &passphrase)?;
        Ok(state.vault.status())
    })
    .await
}

#[tauri::command]
pub async fn token_unlock(app: AppHandle, passphrase: String) -> Result<Status, CommandError> {
    blocking(app, move |state| {
        state.vault.unlock(&passphrase)?;
        Ok(state.vault.status())
    })
    .await
}

#[tauri::command]
pub async fn token_forget(app: AppHandle) -> Result<Status, CommandError> {
    blocking(app, |state| {
        state.vault.forget()?;
        Ok(state.vault.status())
    })
    .await
}

/// Shows the data folder in the system file manager.
/// Starts a desktop program with the environment Kekenik itself was given.
fn launch(state: &AppState, mut command: std::process::Command) -> Result<(), CommandError> {
    for (name, value) in &state.replaced {
        match value {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
    kekenik_core::appimage::leave(&mut command);
    let mut child = command.spawn()?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

#[tauri::command]
pub async fn open_data_folder(app: AppHandle) -> Result<(), CommandError> {
    blocking(app, |state| {
        let program = if cfg!(windows) {
            "explorer.exe"
        } else if cfg!(target_os = "macos") {
            "open"
        } else {
            "xdg-open"
        };
        let mut command = std::process::Command::new(program);
        command.arg(&state.data_dir);
        launch(state, command)
    })
    .await
}

/// Creates the folder of a new project inside a picked folder.
#[tauri::command]
pub async fn folder_create(
    app: AppHandle,
    folder: String,
    name: String,
) -> Result<String, CommandError> {
    blocking(app, move |state| {
        if !lock(&state.picked).contains(&folder) {
            return Err(CommandError::new("not-allowed", folder));
        }
        let mut parts = Path::new(&name).components();
        let (Some(std::path::Component::Normal(part)), None) = (parts.next(), parts.next()) else {
            return Err(CommandError::new("not-allowed", name));
        };
        let path = PathBuf::from(bytes::to_os(&folder)).join(part);
        let empty = std::fs::read_dir(&path).is_ok_and(|mut entries| entries.next().is_none());
        if !empty {
            std::fs::create_dir(&path).map_err(|error| match error.kind() {
                std::io::ErrorKind::AlreadyExists => {
                    CommandError::new("folder-exists", path.display())
                }
                _ => CommandError::new("io", error),
            })?;
        }
        let path = bytes::from_os(path.as_os_str());
        lock(&state.picked).insert(path.clone());
        Ok(path)
    })
    .await
}

/// Removes a project from the list; its files stay.
#[tauri::command]
pub async fn repo_forget(app: AppHandle, path: String) -> Result<(), CommandError> {
    blocking(app, move |state| {
        store::forget_repository(&state.data_dir, &path)?;
        lock(&state.opened).remove(&path);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn github_api(
    app: AppHandle,
    method: String,
    path: String,
    body: Option<String>,
) -> Result<github::Response, CommandError> {
    blocking(app, move |state| {
        let token = state
            .vault
            .token()
            .ok_or_else(|| CommandError::new("auth", "no token"))?;
        github::request(&token, &method, &path, body.as_deref()).map_err(|error| match error {
            github::Error::NotAllowed(what) => CommandError::new("not-allowed", what),
            github::Error::Network(detail) => CommandError::new("network", detail),
        })
    })
    .await
}

#[tauri::command]
pub async fn drop_listen(
    state: State<'_, AppState>,
    on_drop: Channel<String>,
) -> Result<(), CommandError> {
    *lock(&state.drop) = Some(on_drop);
    Ok(())
}

/// A folder dropped on the window counts as picked by the user. The path comes
/// from the system, not from the page. Anything else is reported as "".
pub fn dropped(state: &AppState, paths: &[PathBuf]) {
    let folder = paths
        .first()
        .filter(|path| path.is_dir())
        .map(|path| bytes::from_os(path.as_os_str()))
        .unwrap_or_default();
    if !folder.is_empty() {
        lock(&state.picked).insert(folder.clone());
    }
    if let Some(channel) = lock(&state.drop).as_ref() {
        let _ = channel.send(folder);
    }
}
