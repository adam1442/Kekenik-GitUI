//! Portable locations: all app data lives in `kekenik-data/` beside the program.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const DATA_DIR_NAME: &str = "kekenik-data";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Os {
    Windows,
    Linux,
}

impl Os {
    pub const CURRENT: Os = if cfg!(windows) {
        Os::Windows
    } else {
        Os::Linux
    };
}

/// What the process knows about where it was started from.
#[derive(Debug)]
pub struct Launch<'a> {
    pub executable: &'a Path,
    /// `$APPIMAGE`: the image file the user actually has.
    pub appimage: Option<&'a Path>,
    /// `$APPDIR`: the read-only mount point of that image.
    pub appdir: Option<&'a Path>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RootError {
    /// The program has no parent folder.
    Unknown,
    NotWritable {
        data_dir: PathBuf,
        reason: String,
    },
}

/// The folder that holds the program, as the user sees it.
pub fn program_dir(os: Os, launch: &Launch) -> Result<PathBuf, RootError> {
    let program = match os {
        Os::Linux => match launch.appimage {
            // A terminal started from another AppImage passes its variables on;
            // they are ours only if we run from inside that mount.
            Some(image)
                if !image.as_os_str().is_empty()
                    && launch
                        .appdir
                        .is_none_or(|dir| launch.executable.starts_with(dir)) =>
            {
                image
            }
            _ => launch.executable,
        },
        Os::Windows => launch.executable,
    };
    program
        .parent()
        .filter(|dir| !dir.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .ok_or(RootError::Unknown)
}

/// Creates `dir` if needed and proves that files can be written in it.
pub fn ensure_writable(dir: &Path) -> Result<(), RootError> {
    let probe = dir.join(format!(".write-test-{}", std::process::id()));
    let result = fs::create_dir_all(dir)
        .and_then(|()| fs::File::create(&probe))
        .and_then(|mut file| file.write_all(b"ok"));
    let _ = fs::remove_file(&probe);
    result.map_err(|error| RootError::NotWritable {
        data_dir: dir.to_path_buf(),
        reason: error.to_string(),
    })
}

/// Resolves and prepares the data folder. There is deliberately no fallback to
/// the user profile.
pub fn open_data_dir(os: Os, launch: &Launch) -> Result<PathBuf, RootError> {
    let data_dir = program_dir(os, launch)?.join(DATA_DIR_NAME);
    ensure_writable(&data_dir)?;
    Ok(data_dir)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    fn launch<'a>(exe: &'a str, image: Option<&'a str>, mount: Option<&'a str>) -> Launch<'a> {
        Launch {
            executable: Path::new(exe),
            appimage: image.map(Path::new),
            appdir: mount.map(Path::new),
        }
    }

    #[test]
    fn windows_uses_the_folder_of_the_exe() {
        assert_eq!(
            program_dir(Os::Windows, &launch("/usb/Kekenik/kekenik.exe", None, None)),
            Ok(PathBuf::from("/usb/Kekenik"))
        );
    }

    #[test]
    fn linux_prefers_the_appimage_file_over_the_mount() {
        let l = launch(
            "/tmp/.mount_x/usr/bin/kekenik",
            Some("/home/u/apps/Kekenik.AppImage"),
            Some("/tmp/.mount_x"),
        );
        assert_eq!(
            program_dir(Os::Linux, &l),
            Ok(PathBuf::from("/home/u/apps"))
        );
    }

    #[test]
    fn linux_ignores_variables_inherited_from_another_appimage() {
        let l = launch(
            "/opt/kekenik/kekenik",
            Some("/home/u/Terminal.AppImage"),
            Some("/tmp/.mount_term"),
        );
        assert_eq!(
            program_dir(Os::Linux, &l),
            Ok(PathBuf::from("/opt/kekenik"))
        );
    }

    #[test]
    fn creates_the_data_folder_beside_the_program() {
        let temp = TempDir::new();
        let exe = temp.path().join("kekenik");
        let l = Launch {
            executable: &exe,
            appimage: None,
            appdir: None,
        };
        let data = open_data_dir(Os::Linux, &l).unwrap();
        assert_eq!(data, temp.path().join(DATA_DIR_NAME));
        assert!(data.is_dir());
        assert_eq!(fs::read_dir(data).unwrap().count(), 0);
    }

    #[test]
    fn reports_a_location_that_cannot_be_written() {
        let temp = TempDir::new();
        // A file where the folder should be fails for every user, root included.
        let blocker = temp.path().join(DATA_DIR_NAME);
        fs::write(&blocker, "").unwrap();
        assert!(matches!(
            ensure_writable(&blocker),
            Err(RootError::NotWritable { .. })
        ));
    }
}
