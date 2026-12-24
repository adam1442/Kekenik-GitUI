//! Finds git: the `git/` folder beside the program first, then the system.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;

pub const MINIMUM: (u32, u32) = (2, 35);

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitInfo {
    /// `None` when no git could be started.
    pub path: Option<PathBuf>,
    pub version: Option<String>,
    pub bundled: bool,
    /// Found and new enough.
    pub usable: bool,
    pub minimum: String,
}

pub fn parse_version(text: &str) -> Option<(u32, u32)> {
    let mut parts = text.trim().strip_prefix("git version ")?.split('.');
    Some((parts.next()?.parse().ok()?, parts.next()?.parse().ok()?))
}

fn bundled_candidates(program_dir: &Path) -> Vec<PathBuf> {
    let git = program_dir.join("git");
    if cfg!(windows) {
        vec![git.join("cmd/git.exe"), git.join("bin/git.exe")]
    } else {
        vec![git.join("bin/git")]
    }
}

fn system_candidates(path_variable: Option<&OsStr>) -> Vec<PathBuf> {
    let name = if cfg!(windows) { "git.exe" } else { "git" };
    let mut folders: Vec<PathBuf> = path_variable
        .map(|p| std::env::split_paths(p).collect())
        .unwrap_or_default();
    // Apps started from the desktop often have a shorter PATH than a terminal.
    if cfg!(windows) {
        for variable in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Some(root) = std::env::var_os(variable) {
                folders.push(PathBuf::from(root).join("Git/cmd"));
            }
        }
    } else {
        folders.extend(["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"].map(PathBuf::from));
    }
    folders
        .into_iter()
        // A relative entry would let a project folder supply its own "git".
        .filter(|folder| folder.is_absolute())
        .map(|folder| folder.join(name))
        .collect()
}

fn probe(path: &Path) -> Option<String> {
    if !path.is_file() {
        return None;
    }
    let mut command = Command::new(path);
    command.arg("--version");
    crate::appimage::leave(&mut command);
    super::run::hide_console(&mut command);
    let output = command.output().ok()?;
    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    (output.status.success() && parse_version(&text).is_some()).then_some(text)
}

pub fn discover(program_dir: &Path, path_variable: Option<&OsStr>) -> GitInfo {
    let bundled = bundled_candidates(program_dir)
        .into_iter()
        .map(|p| (p, true));
    let system = system_candidates(path_variable)
        .into_iter()
        .map(|p| (p, false));
    let mut outdated = None;
    for (path, bundled) in bundled.chain(system) {
        let Some(version) = probe(&path) else {
            continue;
        };
        let usable = parse_version(&version).is_some_and(|v| v >= MINIMUM);
        let info = GitInfo {
            path: Some(path),
            version: Some(version),
            bundled,
            usable,
            minimum: format!("{}.{}", MINIMUM.0, MINIMUM.1),
        };
        if usable {
            return info;
        }
        outdated.get_or_insert(info);
    }
    outdated.unwrap_or(GitInfo {
        path: None,
        version: None,
        bundled: false,
        usable: false,
        minimum: format!("{}.{}", MINIMUM.0, MINIMUM.1),
    })
}
