//! Versioned JSON documents inside `kekenik-data/`: atomic writes, a backup of
//! the previous version, recovery from damaged files and migrations.
//!
//! `settings.json` belongs to the frontend. `repositories.json` is written only
//! by Rust, so the webview cannot grant itself access or trust.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::Value;

const SETTINGS: &str = "settings.json";
const REPOSITORIES: &str = "repositories.json";
/// Plain list used by version 0.1.0 before documents were versioned.
const LEGACY_REPOSITORIES: &str = "repositories.txt";
const WINDOW: &str = "window.json";
const MAX_BYTES: usize = 256 * 1024;
const MAX_REPOSITORIES: usize = 50;

fn invalid(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, message.to_string())
}

/// Readers see either the old or the new file, never a partial one.
pub fn write_atomic(path: &Path, contents: &[u8]) -> io::Result<()> {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let mut name = path.as_os_str().to_owned();
    name.push(format!(
        ".{}-{}.tmp",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let temporary = PathBuf::from(name);
    let result = (|| {
        let mut file = fs::File::create(&temporary)?;
        file.write_all(contents)?;
        file.sync_all()?;
        drop(file);
        // Antivirus on Windows can hold the target open for a moment.
        let mut attempts = 0;
        loop {
            match fs::rename(&temporary, path) {
                Err(_) if attempts < 5 => {
                    attempts += 1;
                    std::thread::sleep(Duration::from_millis(20 * attempts));
                }
                other => return other,
            }
        }
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

pub struct Loaded<T> {
    pub value: Option<T>,
    /// The file was damaged and has been moved aside.
    pub recovered: bool,
}

fn parse_file<T: DeserializeOwned>(path: &Path) -> io::Result<Option<Result<T, ()>>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(serde_json::from_slice(&bytes).map_err(|_| ()))),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Falls back to the backup when the file is damaged; the damaged copy is kept
/// as `<name>.corrupt` for the user.
pub fn load<T: DeserializeOwned>(path: &Path) -> io::Result<Loaded<T>> {
    match parse_file(path)? {
        Some(Ok(value)) => Ok(Loaded {
            value: Some(value),
            recovered: false,
        }),
        other => {
            let recovered = other.is_some();
            if recovered {
                fs::rename(path, sibling(path, ".corrupt"))?;
            }
            Ok(Loaded {
                value: parse_file(&sibling(path, ".bak"))?.and_then(Result::ok),
                recovered,
            })
        }
    }
}

/// Writes `value`, keeping the previous good content as `<name>.bak`.
pub fn save<T: Serialize>(path: &Path, value: &T) -> io::Result<()> {
    let contents = serde_json::to_vec_pretty(value)?;
    if contents.len() > MAX_BYTES {
        return Err(invalid("document too large"));
    }
    if let Ok(previous) = fs::read(path) {
        if serde_json::from_slice::<Value>(&previous).is_ok() {
            write_atomic(&sibling(path, ".bak"), &previous)?;
        }
    }
    write_atomic(path, &contents)
}

/// The frontend owns the schema (and its migrations); Rust only guarantees a
/// JSON object.
pub fn load_settings(data_dir: &Path) -> io::Result<Loaded<String>> {
    let loaded = load::<serde_json::Map<String, Value>>(&data_dir.join(SETTINGS))?;
    Ok(Loaded {
        value: loaded.value.map(|v| Value::Object(v).to_string()),
        recovered: loaded.recovered,
    })
}

pub fn save_settings(data_dir: &Path, contents: &str) -> io::Result<()> {
    let value: serde_json::Map<String, Value> =
        serde_json::from_str(contents).map_err(|_| invalid("settings must be a JSON object"))?;
    save(&data_dir.join(SETTINGS), &value)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Repository {
    pub path: String,
    /// Location relative to the program folder, so projects kept on the same
    /// USB drive survive a changed drive letter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub relative: Option<String>,
    /// The user allowed this project's own configuration to run programs.
    #[serde(default)]
    pub trusted: bool,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct Repositories {
    version: u32,
    repositories: Vec<Repository>,
}

/// Whether both are on one drive, so their relative position survives a move.
#[cfg(unix)]
fn same_drive(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (fs::metadata(a), fs::metadata(b)) {
        (Ok(a), Ok(b)) => a.dev() == b.dev(),
        _ => false,
    }
}

#[cfg(not(unix))]
fn same_drive(a: &Path, b: &Path) -> bool {
    a.components().next() == b.components().next()
}

/// `path` as seen from the folder that contains the program folder.
fn portable_relative(program_dir: &Path, path: &str) -> Option<String> {
    let base = program_dir.parent()?;
    let path = Path::new(path);
    if !path.starts_with(base) && !same_drive(base, path) {
        return None;
    }
    let from: Vec<_> = base.components().collect();
    let to: Vec<_> = path.components().collect();
    let common = from.iter().zip(&to).take_while(|(a, b)| a == b).count();
    if common == 0 {
        return None;
    }
    let mut parts = vec![".."; from.len() - common];
    for component in &to[common..] {
        parts.push(component.as_os_str().to_str()?);
    }
    Some(parts.join("/"))
}

/// `base.join(relative)` with the `..` steps applied.
fn resolve_relative(base: &Path, relative: &str) -> PathBuf {
    let mut path = base.to_path_buf();
    for part in relative.split('/') {
        if part == ".." {
            path.pop();
        } else {
            path.push(part);
        }
    }
    path
}

fn without_drive(path: &str) -> &str {
    match path.as_bytes() {
        [letter, b':', ..] if letter.is_ascii_alphabetic() => &path[2..],
        _ => path,
    }
}

pub fn repositories(data_dir: &Path) -> io::Result<Vec<Repository>> {
    let path = data_dir.join(REPOSITORIES);
    let mut list = match load::<Repositories>(&path)?.value {
        Some(document) => document.repositories,
        // Migration from version 0: one path per line.
        None => match fs::read_to_string(data_dir.join(LEGACY_REPOSITORIES)) {
            Ok(text) => text
                .lines()
                .filter(|line| !line.is_empty())
                .map(|line| Repository {
                    path: line.to_string(),
                    relative: None,
                    trusted: false,
                })
                .collect(),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Vec::new(),
            Err(error) => return Err(error),
        },
    };
    if let Some(base) = data_dir.parent().and_then(Path::parent) {
        for repository in &mut list {
            if let Some(relative) = &repository.relative {
                let moved = resolve_relative(base, relative);
                if !Path::new(&repository.path).is_dir() && moved.is_dir() {
                    // Git reports forward slashes on every system.
                    let moved = moved.to_string_lossy().replace('\\', "/");
                    // Far from the program only a new drive letter keeps trust:
                    // anything else may be a different project.
                    if relative.starts_with("..")
                        && without_drive(&moved) != without_drive(&repository.path)
                    {
                        repository.trusted = false;
                    }
                    repository.path = moved;
                }
            }
        }
    }
    Ok(list)
}

fn save_repositories(data_dir: &Path, repositories: Vec<Repository>) -> io::Result<()> {
    save(
        &data_dir.join(REPOSITORIES),
        &Repositories {
            version: 1,
            repositories,
        },
    )
}

/// Moves `path` to the front of the recent list, keeping its trust setting.
pub fn remember_repository(data_dir: &Path, path: &str) -> io::Result<Repository> {
    let mut list = repositories(data_dir)?;
    let trusted = list.iter().any(|r| r.path == path && r.trusted);
    list.retain(|r| r.path != path);
    let repository = Repository {
        path: path.to_string(),
        relative: data_dir
            .parent()
            .and_then(|program| portable_relative(program, path)),
        trusted,
    };
    list.insert(0, repository.clone());
    list.truncate(MAX_REPOSITORIES);
    save_repositories(data_dir, list)?;
    Ok(repository)
}

/// Removes a project from the list. Its files are not touched.
pub fn forget_repository(data_dir: &Path, path: &str) -> io::Result<()> {
    let mut list = repositories(data_dir)?;
    list.retain(|r| r.path != path);
    // The old one-path-per-line file must not bring the entry back.
    save_repositories(data_dir, list)
}

pub fn set_trusted(data_dir: &Path, path: &str, trusted: bool) -> io::Result<()> {
    let mut list = repositories(data_dir)?;
    let found = list
        .iter_mut()
        .find(|r| r.path == path)
        .ok_or_else(|| invalid("unknown repository"))?;
    found.trusted = trusted;
    save_repositories(data_dir, list)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct WindowState {
    pub version: u32,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
}

pub fn load_window(data_dir: &Path) -> Option<WindowState> {
    load::<WindowState>(&data_dir.join(WINDOW))
        .ok()?
        .value
        .filter(|w| w.version == 1 && w.width >= 200 && w.height >= 200)
}

pub fn save_window(data_dir: &Path, state: &WindowState) -> io::Result<()> {
    save(&data_dir.join(WINDOW), state)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn recovers_settings_from_damage() {
        let temp = TempDir::new();
        let dir = temp.path();
        assert!(load_settings(dir).unwrap().value.is_none());
        save_settings(dir, r#"{"theme":"dark"}"#).unwrap();
        save_settings(dir, r#"{"theme":"light"}"#).unwrap();
        assert!(save_settings(dir, "[1]").is_err());

        fs::write(dir.join(SETTINGS), "{\"theme\":").unwrap();
        let loaded = load_settings(dir).unwrap();
        assert!(loaded.recovered);
        assert_eq!(loaded.value.as_deref(), Some(r#"{"theme":"dark"}"#));
        assert!(dir.join("settings.json.corrupt").exists());
        assert!(!fs::read_dir(dir)
            .unwrap()
            .any(|f| f.unwrap().path().extension() == Some("tmp".as_ref())));
    }

    #[test]
    fn keeps_recent_repositories_unique_ordered_and_trusted() {
        let temp = TempDir::new();
        let dir = temp.path().join("kekenik-data");
        remember_repository(&dir, "/a").unwrap();
        set_trusted(&dir, "/a", true).unwrap();
        remember_repository(&dir, "/b").unwrap();
        assert!(remember_repository(&dir, "/a").unwrap().trusted);
        let paths: Vec<_> = repositories(&dir)
            .unwrap()
            .into_iter()
            .map(|r| r.path)
            .collect();
        assert_eq!(paths, ["/a", "/b"]);
        assert!(set_trusted(&dir, "/unknown", true).is_err());
    }

    #[test]
    fn migrates_the_old_plain_list() {
        let temp = TempDir::new();
        fs::write(temp.path().join(LEGACY_REPOSITORIES), "/x\n/y").unwrap();
        let list = repositories(temp.path()).unwrap();
        assert_eq!(list.len(), 2);
        assert!(!list[0].trusted);
    }

    #[test]
    fn follows_projects_on_a_drive_that_moved() {
        let temp = TempDir::new();
        let old = temp.path().join("E");
        fs::create_dir_all(old.join("apps")).unwrap();
        fs::create_dir_all(old.join("apps/project")).unwrap();
        let data = old.join("apps/kekenik-data");
        let project = old.join("apps/project");
        remember_repository(&data, project.to_str().unwrap()).unwrap();
        let new = temp.path().join("F");
        fs::rename(&old, &new).unwrap();
        let list = repositories(&new.join("apps/kekenik-data")).unwrap();
        assert!(Path::new(&list[0].path).is_dir(), "{list:?}");
    }

    #[test]
    fn keeps_projects_beside_the_program_findable_after_a_move() {
        let temp = TempDir::new();
        let old = temp.path().join("old");
        let data = old.join("tools/kekenik/kekenik-data");
        let project = old.join("projects/demo");
        fs::create_dir_all(&data).unwrap();
        fs::create_dir_all(&project).unwrap();
        let path = project.to_str().unwrap().replace('\\', "/");
        let saved = remember_repository(&data, &path).unwrap();
        assert_eq!(saved.relative.as_deref(), Some("../projects/demo"));
        set_trusted(&data, &path, true).unwrap();
        let new = temp.path().join("new");
        fs::rename(&old, &new).unwrap();
        let list = repositories(&new.join("tools/kekenik/kekenik-data")).unwrap();
        assert!(list[0].path.ends_with("new/projects/demo"));
        assert!(!list[0].trusted);
        forget_repository(&new.join("tools/kekenik/kekenik-data"), &list[0].path).unwrap();
        assert!(repositories(&new.join("tools/kekenik/kekenik-data"))
            .unwrap()
            .is_empty());
        assert!(new.join("projects/demo").is_dir());
    }
}
