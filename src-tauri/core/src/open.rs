//! Showing a project file in another program. Nothing is ever "opened" with its
//! default handler on Windows or macOS, because that would run scripts and
//! executables that came with a project.

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::Command;

/// Visual Studio Code when its `bin` folder is on `PATH`, else Notepad.
/// `code.cmd` needs a shell, so the program beside that folder is used.
#[cfg(windows)]
fn windows_editor(path_env: Option<&OsStr>) -> PathBuf {
    path_env
        .into_iter()
        .flat_map(std::env::split_paths)
        .filter(|dir| dir.is_absolute() && dir.join("code.cmd").is_file())
        .filter_map(|dir| Some(dir.parent()?.join("Code.exe")))
        .find(|program| program.is_file())
        .unwrap_or_else(|| {
            let system = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
            PathBuf::from(system).join("System32\\notepad.exe")
        })
}

#[cfg(windows)]
pub fn editor(file: &Path, path_env: Option<&OsStr>) -> Command {
    let mut command = Command::new(windows_editor(path_env));
    command.arg(native(file));
    command
}

#[cfg(windows)]
fn native(path: &Path) -> OsString {
    path.to_string_lossy().replace('/', "\\").into()
}

#[cfg(not(windows))]
pub fn editor(file: &Path, _path_env: Option<&OsStr>) -> Command {
    if cfg!(target_os = "macos") {
        // `-t` is the default text editor, whatever the file type.
        let mut command = Command::new("open");
        command.arg("-t").arg(file);
        command
    } else {
        let mut command = Command::new("xdg-open");
        // A desktop entry could be launched, so its folder is shown instead.
        match (file.extension(), file.parent()) {
            (Some(extension), Some(parent)) if extension == OsStr::new("desktop") => {
                command.arg(parent)
            }
            _ => command.arg(file),
        };
        command
    }
}

/// The nearest folder that still exists, for files that were deleted.
fn existing(mut path: &Path) -> PathBuf {
    while !path.exists() {
        match path.parent() {
            Some(parent) => path = parent,
            None => break,
        }
    }
    path.to_path_buf()
}

/// Shows the file selected in the system's file manager.
pub fn reveal(file: &Path) -> Command {
    let target = existing(file);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt as _;
        let mut command = Command::new("explorer.exe");
        // Explorer parses its command line itself; the quotes must follow the
        // comma. Windows file names cannot contain quotes.
        let mut argument = OsString::from(if target.is_file() { "/select,\"" } else { "\"" });
        argument.push(native(&target));
        argument.push("\"");
        command.raw_arg(argument);
        command
    }
    #[cfg(not(windows))]
    {
        if cfg!(target_os = "macos") {
            let mut command = Command::new("open");
            command.arg("-R").arg(target);
            command
        } else {
            let folder: OsString = match target.parent() {
                Some(parent) if target.is_file() => parent.into(),
                _ => target.into(),
            };
            let mut command = Command::new("xdg-open");
            command.arg(folder);
            command
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn reveals_the_nearest_existing_folder_of_a_deleted_file() {
        let temp = TempDir::new();
        let gone = temp.path().join("gone").join("file.txt");
        assert_eq!(existing(&gone), temp.path());
        assert!(reveal(&gone).get_args().count() > 0);
        assert!(editor(&gone, None).get_args().count() > 0);
    }
}
