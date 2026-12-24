//! Small files inside `kekenik-data/`.
//!
//! `settings.json` is written for the frontend. `repositories.txt` is written
//! only by Rust: it records folders the user picked in the native dialog, so the
//! webview cannot grant itself access to other paths.

use std::fs;
use std::io;
use std::path::Path;

const SETTINGS: &str = "settings.json";
const REPOSITORIES: &str = "repositories.txt";
const MAX_SETTINGS_BYTES: usize = 256 * 1024;
const MAX_REPOSITORIES: usize = 10;

fn write_atomic(dir: &Path, name: &str, contents: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let temporary = dir.join(format!("{name}.tmp"));
    fs::write(&temporary, contents)?;
    fs::rename(temporary, dir.join(name))
}

fn read_optional(path: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(path) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

pub fn load_settings(dir: &Path) -> io::Result<Option<String>> {
    read_optional(&dir.join(SETTINGS))
}

pub fn save_settings(dir: &Path, contents: &str) -> io::Result<()> {
    if contents.len() > MAX_SETTINGS_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "settings too large",
        ));
    }
    write_atomic(dir, SETTINGS, contents)
}

pub fn recent_repositories(dir: &Path) -> io::Result<Vec<String>> {
    let contents = read_optional(&dir.join(REPOSITORIES))?.unwrap_or_default();
    Ok(contents
        .lines()
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect())
}

/// Moves `repository` to the front of the recent list.
pub fn remember_repository(dir: &Path, repository: &str) -> io::Result<()> {
    if repository.contains(['\n', '\r']) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "unsupported path",
        ));
    }
    let mut list = recent_repositories(dir)?;
    list.retain(|item| item != repository);
    list.insert(0, repository.to_string());
    list.truncate(MAX_REPOSITORIES);
    write_atomic(dir, REPOSITORIES, &list.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("kekenik-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn round_trips_settings() {
        let dir = temp("settings");
        assert_eq!(load_settings(&dir).unwrap(), None);
        save_settings(&dir, "{}").unwrap();
        save_settings(&dir, "{\"theme\":\"light\"}").unwrap();
        assert_eq!(
            load_settings(&dir).unwrap().as_deref(),
            Some("{\"theme\":\"light\"}")
        );
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn keeps_recent_repositories_unique_and_ordered() {
        let dir = temp("recent");
        for path in ["/a", "/b", "/a"] {
            remember_repository(&dir, path).unwrap();
        }
        assert_eq!(recent_repositories(&dir).unwrap(), ["/a", "/b"]);
        assert!(remember_repository(&dir, "/c\n/etc").is_err());
        fs::remove_dir_all(dir).unwrap();
    }
}
