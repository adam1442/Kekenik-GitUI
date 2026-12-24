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

/// A terminal window of the user's own, started in `folder`. Nothing is typed
/// into it.
pub fn terminal(folder: &Path) -> Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt as _;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let system = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let system = PathBuf::from(system).join("System32");
        // `start` gives PowerShell a console of its own. Full paths, so that a
        // program planted in the project folder is never picked up.
        let mut command = Command::new(system.join("cmd.exe"));
        command
            .args(["/d", "/c", "start", ""])
            .arg(system.join("WindowsPowerShell\\v1.0\\powershell.exe"))
            .arg("-NoLogo")
            .creation_flags(CREATE_NO_WINDOW)
            .current_dir(folder);
        command
    }
    #[cfg(not(windows))]
    {
        let mut command = if cfg!(target_os = "macos") {
            let mut command = Command::new("/usr/bin/open");
            command.args(["-a", "Terminal"]).arg(folder);
            command
        } else {
            let known = [
                "/usr/bin/x-terminal-emulator",
                "/usr/bin/gnome-terminal",
                "/usr/bin/konsole",
                "/usr/bin/xfce4-terminal",
                "/usr/bin/xterm",
            ];
            let program = known.iter().find(|path| Path::new(path).is_file());
            Command::new(program.unwrap_or(&known[0]))
        };
        command.current_dir(folder);
        command
    }
}

/// Whether a picked file can be used as an editor. Scripts would need a shell.
pub fn is_editor(program: &Path) -> bool {
    if cfg!(windows) {
        program.is_file()
            && program
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("exe"))
    } else if cfg!(target_os = "macos") {
        program.extension() == Some(OsStr::new("app")) || program.is_file()
    } else {
        program.is_file()
    }
}

/// Opens `file` with the editor the user chose.
pub fn with_editor(program: &Path, file: &Path) -> Command {
    let bundle = cfg!(target_os = "macos") && program.extension() == Some(OsStr::new("app"));
    let mut command = if bundle {
        let mut command = Command::new("/usr/bin/open");
        command.arg("-a").arg(program);
        command
    } else {
        Command::new(program)
    };
    #[cfg(windows)]
    command.arg(native(file));
    #[cfg(not(windows))]
    command.arg(file);
    command
}

/// Only pages on github.com may be handed to the browser.
pub fn is_web_address(url: &str) -> bool {
    url.len() < 2000
        && url.strip_prefix("https://github.com/").is_some_and(|rest| {
            rest.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-._~/#?=&%+".contains(&b))
        })
}

pub fn browser(url: &str) -> Command {
    let program = if cfg!(windows) {
        "explorer.exe"
    } else if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };
    let mut command = Command::new(program);
    command.arg(url);
    command
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn only_github_pages_reach_the_browser() {
        assert!(is_web_address("https://github.com/o/n/pull/1"));
        assert!(!is_web_address("https://github.com.evil.example/"));
        assert!(!is_web_address("file:///etc/passwd"));
        assert!(!is_web_address("https://github.com/a\" b"));
    }

    #[test]
    fn a_terminal_starts_in_the_project() {
        let temp = TempDir::new();
        assert_eq!(terminal(temp.path()).get_current_dir(), Some(temp.path()));
        assert!(!is_editor(&temp.path().join("missing.exe")));
    }

    #[test]
    fn reveals_the_nearest_existing_folder_of_a_deleted_file() {
        let temp = TempDir::new();
        let gone = temp.path().join("gone").join("file.txt");
        assert_eq!(existing(&gone), temp.path());
        assert!(reveal(&gone).get_args().count() > 0);
        assert!(editor(&gone, None).get_args().count() > 0);
    }
}
