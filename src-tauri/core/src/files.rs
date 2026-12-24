//! The only direct file access the webview has: work tree files of an opened
//! project, and whether git's "operation in progress" markers exist.

use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;

use crate::bytes;

pub const MAX_TEXT: u64 = 2 * 1024 * 1024;

const STATE_FILES: &[&str] = &[
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-merge",
    "rebase-apply",
    "sequencer",
];

#[derive(Debug, serde::Serialize)]
pub struct Content {
    /// `None` for binary or oversized files.
    pub text: Option<String>,
    pub binary: bool,
    pub size: u64,
}

fn refused(path: &str) -> io::Error {
    io::Error::new(
        io::ErrorKind::PermissionDenied,
        format!("not a project file: {path}"),
    )
}

/// Joins `relative` to `root`, refusing anything that could leave the work tree
/// or reach git's own files, including through links.
fn resolve(root: &Path, relative: &str) -> io::Result<PathBuf> {
    let os = bytes::to_os(relative);
    let mut path = root.to_path_buf();
    let mut parts = 0;
    for component in Path::new(&os).components() {
        let Component::Normal(name) = component else {
            return Err(refused(relative));
        };
        // Windows ignores case, trailing dots and spaces, and short names.
        let lower = name.to_string_lossy().to_lowercase();
        let lower = lower.trim_end_matches(['.', ' ']);
        if lower == ".git" || lower.starts_with("git~") || lower.starts_with(".git:") {
            return Err(refused(relative));
        }
        path.push(name);
        parts += 1;
        if fs::symlink_metadata(&path).is_ok_and(|m| m.file_type().is_symlink()) {
            return Err(refused(relative));
        }
    }
    if parts == 0 {
        return Err(refused(relative));
    }
    Ok(path)
}

pub fn read(root: &Path, relative: &str) -> io::Result<Content> {
    let path = resolve(root, relative)?;
    let metadata = fs::metadata(&path)?;
    if !metadata.is_file() {
        return Err(refused(relative));
    }
    let size = metadata.len();
    if size > MAX_TEXT {
        return Ok(Content {
            text: None,
            binary: false,
            size,
        });
    }
    let data = fs::read(&path)?;
    let binary = data.iter().take(8000).any(|b| *b == 0);
    Ok(Content {
        text: (!binary).then(|| bytes::decode(&data)),
        binary,
        size,
    })
}

pub const MAX_IMAGE: u64 = 5 * 1024 * 1024;

/// The bytes of a work tree file for an image preview, `None` when too big.
pub fn read_base64(root: &Path, relative: &str) -> io::Result<Option<String>> {
    let path = resolve(root, relative)?;
    let metadata = fs::metadata(&path)?;
    if !metadata.is_file() {
        return Err(refused(relative));
    }
    if metadata.len() > MAX_IMAGE {
        return Ok(None);
    }
    Ok(Some(STANDARD.encode(fs::read(&path)?)))
}

/// The absolute path of a work tree entry, to hand to another program.
pub fn locate(root: &Path, relative: &str) -> io::Result<PathBuf> {
    resolve(root, relative)
}

pub fn write(root: &Path, relative: &str, text: &str) -> io::Result<()> {
    let path = resolve(root, relative)?;
    fs::write(path, bytes::encode(text))
}

/// `git_dir` is what `git rev-parse --git-dir` reports.
pub fn state_exists(git_dir: &Path, name: &str) -> io::Result<bool> {
    if !STATE_FILES.contains(&name) {
        return Err(refused(name));
    }
    Ok(git_dir.join(name).exists())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn reads_and_writes_only_inside_the_work_tree() {
        let temp = TempDir::new();
        let root = temp.path();
        fs::create_dir_all(root.join(".git")).unwrap();
        fs::create_dir_all(root.join("پوشه")).unwrap();
        write(root, "پوشه/a b.txt", "سلام\n").unwrap();
        assert_eq!(
            read(root, "پوشه/a b.txt").unwrap().text.as_deref(),
            Some("سلام\n")
        );
        fs::write(root.join("bin"), [0, 1]).unwrap();
        assert!(read(root, "bin").unwrap().binary);
        for path in [
            "",
            "../x",
            "/etc/passwd",
            ".git/config",
            ".GIT/config",
            "a/.git./x",
            "GIT~1/x",
        ] {
            assert!(write(root, path, "x").is_err(), "{path}");
        }
        assert!(state_exists(&root.join(".git"), "config").is_err());
        assert!(!state_exists(&root.join(".git"), "MERGE_HEAD").unwrap());
    }

    #[cfg(unix)]
    #[test]
    fn does_not_follow_links() {
        let temp = TempDir::new();
        let outside = TempDir::new();
        std::os::unix::fs::symlink(outside.path(), temp.path().join("link")).unwrap();
        assert!(write(temp.path(), "link/x", "x").is_err());
    }
}
