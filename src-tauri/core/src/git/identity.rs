//! Name and email, kept in `kekenik-data/gitconfig`.

use std::path::Path;
use std::process::Command;

use serde::{Deserialize, Serialize};

use super::{harden, run::hide_console, GitError};

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Identity {
    pub name: String,
    pub email: String,
}

fn get(mut command: impl FnMut() -> Command) -> Identity {
    let mut read = |key: &str| {
        let mut git = command();
        git.args(["--get", key]);
        hide_console(&mut git);
        git.output()
            .ok()
            .filter(|o| o.status.success())
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .unwrap_or_default()
    };
    Identity {
        name: read("user.name"),
        email: read("user.email"),
    }
}

fn portable(git: &Path, data_dir: &Path) -> Command {
    let mut command = Command::new(git);
    command.current_dir(data_dir);
    crate::appimage::leave(&mut command);
    harden::base_environment(&mut command, data_dir);
    command
        .args(["config", "--file"])
        .arg(data_dir.join("gitconfig"));
    command
}

/// The identity Kekenik uses.
pub fn load(git: &Path, data_dir: &Path) -> Identity {
    get(|| portable(git, data_dir))
}

/// The identity configured on this computer, offered for a one-time copy.
pub fn detect(git: &Path, data_dir: &Path) -> Identity {
    get(|| {
        let mut command = Command::new(git);
        crate::appimage::leave(&mut command);
        command
            .current_dir(data_dir)
            .args(["config", "--global", "--includes"]);
        command
    })
}

pub fn save(git: &Path, data_dir: &Path, identity: &Identity) -> Result<(), GitError> {
    for (key, value) in [
        ("user.name", &identity.name),
        ("user.email", &identity.email),
    ] {
        let value = value.trim();
        if value.is_empty() || value.len() > 256 || value.chars().any(char::is_control) {
            return Err(GitError::NotAllowed(key.to_string()));
        }
        let mut command = portable(git, data_dir);
        // `--replace-all` keeps one value; the value cannot be read as an option.
        command.args(["--replace-all", key, value]);
        hide_console(&mut command);
        let output = command.output().map_err(|e| GitError::Io(e.to_string()))?;
        if !output.status.success() {
            return Err(GitError::Io(
                String::from_utf8_lossy(&output.stderr).into_owned(),
            ));
        }
    }
    Ok(())
}

/// The value Git asks to add when it refuses a folder of another account. It
/// can differ from the folder itself (network shares get a `%(prefix)`).
pub fn safe_directory(stderr: &str) -> Option<String> {
    let line = stderr
        .lines()
        .find_map(|l| l.split_once("--add safe.directory "))?
        .1
        .trim();
    let value = match line.strip_prefix('\'').and_then(|l| l.strip_suffix('\'')) {
        Some(quoted) => quoted.replace("'\\''", "'"),
        None => line.to_string(),
    };
    // `*` would switch the check off for every folder.
    (!value.is_empty() && value != "*").then_some(value)
}

/// Remembers a folder in Kekenik's own config, not the computer's.
pub fn add_safe_directory(git: &Path, data_dir: &Path, value: &str) -> Result<(), GitError> {
    let mut command = portable(git, data_dir);
    command.args(["--add", "safe.directory", value]);
    hide_console(&mut command);
    let output = command.output().map_err(|e| GitError::Io(e.to_string()))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(GitError::Io(
            String::from_utf8_lossy(&output.stderr).into_owned(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::safe_directory;

    #[test]
    fn reads_the_folder_git_asks_to_trust() {
        let message = |value: &str| {
            format!("fatal: detected dubious ownership\n\tgit config --global --add safe.directory {value}\n")
        };
        assert_eq!(
            safe_directory(&message("E:/work")).as_deref(),
            Some("E:/work")
        );
        assert_eq!(
            safe_directory(&message("'E:/my work'")).as_deref(),
            Some("E:/my work")
        );
        assert_eq!(safe_directory(&message("'*'")), None);
        assert_eq!(safe_directory("fatal: not a git repository"), None);
    }
}
