//! Removing what an unfinished download leaves behind. Only a folder that did
//! not exist before the clone started is ever removed.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

#[derive(Debug)]
pub struct Target(PathBuf);

impl Target {
    /// `None` when `args` is not a clone. `Err` holds a destination that already
    /// exists. Call only with arguments the allowlist accepted.
    pub fn claim(folder: &Path, args: &[String]) -> Result<Option<Self>, PathBuf> {
        match (args.first().map(String::as_str), args.last()) {
            (Some("clone"), Some(name)) => {
                let path = folder.join(name);
                if fs::symlink_metadata(&path).is_ok() {
                    Err(path)
                } else {
                    Ok(Some(Self(path)))
                }
            }
            _ => Ok(None),
        }
    }

    pub fn path(&self) -> &Path {
        &self.0
    }

    pub fn discard(&self) -> io::Result<()> {
        // A stopped git can hold files open for a moment, notably on Windows.
        for attempt in 0.. {
            match fs::remove_dir_all(&self.0) {
                Ok(()) => break,
                Err(error) if error.kind() == io::ErrorKind::NotFound => break,
                Err(error) if attempt == 10 => return Err(error),
                Err(_) => {
                    make_writable(&self.0);
                    thread::sleep(Duration::from_millis(200));
                }
            }
        }
        Ok(())
    }
}

/// Git marks its object files read-only.
fn make_writable(path: &Path) {
    let Ok(metadata) = fs::symlink_metadata(path) else {
        return;
    };
    if metadata.is_dir() {
        for entry in fs::read_dir(path).into_iter().flatten().flatten() {
            make_writable(&entry.path());
        }
    } else if metadata.is_file() && cfg!(windows) {
        let mut permissions = metadata.permissions();
        #[allow(clippy::permissions_set_readonly_false)]
        permissions.set_readonly(false);
        let _ = fs::set_permissions(path, permissions);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn removes_only_what_the_clone_created() {
        let temp = TempDir::new();
        let args: Vec<String> = ["clone", "--progress", "--", "url", "demo"]
            .map(String::from)
            .to_vec();
        let target = Target::claim(temp.path(), &args).unwrap().unwrap();
        fs::create_dir_all(target.path().join(".git")).unwrap();
        fs::write(target.path().join(".git/x"), "x").unwrap();
        assert!(Target::claim(temp.path(), &args).is_err());
        target.discard().unwrap();
        assert!(!target.path().exists() && temp.path().exists());
        target.discard().unwrap();
        assert!(Target::claim(temp.path(), &["status".into()])
            .unwrap()
            .is_none());
    }
}
