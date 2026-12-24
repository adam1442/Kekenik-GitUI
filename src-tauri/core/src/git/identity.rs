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
