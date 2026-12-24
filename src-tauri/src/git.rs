//! Runs the system `git` without a shell, behind a strict allowlist.
//!
//! All Git *logic* lives in TypeScript (`src/git/`). This module only decides
//! whether an argument list is safe and executes it. When TypeScript needs a new
//! subcommand or option, add it to `rules` together with a test.

use std::path::Path;
use std::process::{Command, Stdio};

/// Options Kekenik always sets itself; the frontend can never pass `-c`.
const FIXED_ARGS: &[&str] = &[
    "--no-pager",
    "--no-optional-locks",
    "-c",
    "core.quotepath=false",
    "-c",
    "core.fsmonitor=false",
    "-c",
    "protocol.ext.allow=never",
];

#[derive(Debug, PartialEq, Eq)]
pub struct Output {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum GitError {
    NotAllowed(String),
    NotFound,
    /// The repository folder was moved, deleted or is on a removed drive.
    MissingFolder(String),
    Io(String),
}

struct Rule {
    flags: &'static [&'static str],
    flag_prefixes: &'static [&'static str],
    positional: fn(&str) -> bool,
    max_positionals: usize,
    paths_after_separator: bool,
}

fn rules(subcommand: &str) -> Option<Rule> {
    let base = Rule {
        flags: &[],
        flag_prefixes: &[],
        positional: |_| false,
        max_positionals: 0,
        paths_after_separator: false,
    };
    Some(match subcommand {
        "status" => Rule {
            flags: &["--porcelain=v2", "--branch", "-z", "--untracked-files=all"],
            paths_after_separator: true,
            ..base
        },
        "rev-parse" => Rule {
            flags: &["--show-toplevel", "--abbrev-ref", "--verify", "--quiet"],
            positional: |value| value == "HEAD",
            max_positionals: 1,
            ..base
        },
        "for-each-ref" => Rule {
            flag_prefixes: &["--format="],
            positional: |value| value.starts_with("refs/"),
            max_positionals: 3,
            ..base
        },
        "remote" => base,
        "fetch" => Rule {
            flags: &["--prune", "--quiet"],
            positional: is_remote_name,
            max_positionals: 1,
            ..base
        },
        _ => return None,
    })
}

/// A configured remote name, never a URL, transport helper or filesystem path.
fn is_remote_name(value: &str) -> bool {
    !value.is_empty()
        && !value.starts_with(['-', '.', '/'])
        && !value.contains("..")
        && value
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.' | '/'))
}

pub fn validate(args: &[String]) -> Result<(), GitError> {
    let deny = |what: &str| Err(GitError::NotAllowed(what.to_string()));
    let Some((subcommand, rest)) = args.split_first() else {
        return deny("empty command");
    };
    let Some(rule) = rules(subcommand) else {
        return deny(subcommand);
    };
    let mut positionals = 0;
    for (index, arg) in rest.iter().enumerate() {
        if arg.contains('\0') {
            return deny("NUL byte");
        }
        if arg == "--" {
            // Everything after the separator is a path, never an option.
            if !rule.paths_after_separator {
                return deny("--");
            }
            return match rest[index + 1..].iter().any(|p| p.contains('\0')) {
                true => deny("NUL byte"),
                false => Ok(()),
            };
        }
        if arg.starts_with('-') {
            let known = rule.flags.contains(&arg.as_str())
                || rule.flag_prefixes.iter().any(|p| arg.starts_with(p));
            if !known {
                return deny(arg);
            }
        } else {
            positionals += 1;
            if positionals > rule.max_positionals || !(rule.positional)(arg) {
                return deny(arg);
            }
        }
    }
    Ok(())
}

fn command(cwd: Option<&Path>) -> Command {
    let mut command = Command::new("git");
    command
        .stdin(Stdio::null())
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE");
    if let Some(dir) = cwd {
        command.current_dir(dir);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

fn execute(mut command: Command) -> Result<Output, GitError> {
    let output = command.output().map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => GitError::NotFound,
        _ => GitError::Io(error.to_string()),
    })?;
    Ok(Output {
        code: output.status.code().unwrap_or(-1),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

/// Validates `args` and runs them inside `repository`.
pub fn run(repository: &Path, args: &[String]) -> Result<Output, GitError> {
    validate(args)?;
    // Otherwise a missing folder looks exactly like a missing Git.
    if !repository.is_dir() {
        return Err(GitError::MissingFolder(repository.display().to_string()));
    }
    let mut git = command(Some(repository));
    git.args(FIXED_ARGS).args(args);
    execute(git)
}

/// The installed Git version, or `None` when Git cannot be started.
pub fn version() -> Option<String> {
    let mut git = command(None);
    git.arg("--version");
    let output = execute(git).ok()?;
    (output.code == 0).then(|| output.stdout.trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn accepts_the_commands_the_frontend_builds() {
        for list in [
            &[
                "status",
                "--porcelain=v2",
                "--branch",
                "-z",
                "--untracked-files=all",
            ][..],
            &["for-each-ref", "--format=%(refname:short)", "refs/heads"],
            &["remote"],
            &["fetch", "--prune", "origin"],
            &["rev-parse", "--show-toplevel"],
            &["status", "--", "--upload-pack=x"],
        ] {
            assert_eq!(validate(&args(list)), Ok(()), "{list:?}");
        }
    }

    #[test]
    fn rejects_dangerous_input() {
        for list in [
            &[][..],
            &["-c", "alias.x=!sh", "x"],
            &["config", "core.pager", "sh"],
            &["fetch", "--upload-pack=touch /tmp/x", "origin"],
            &["fetch", "--upload-p=sh"],
            &["fetch", "--receive-pack=sh"],
            &["fetch", "--exec=sh"],
            &["fetch", "ext::sh -c whoami"],
            &["fetch", "https://example.com/repo.git"],
            &["fetch", "../other"],
            &["fetch", "origin", "main:main"],
            &["status", "-c", "core.pager=sh"],
            &["remote", "add", "x", "y"],
            &["fetch", "--", "origin"],
        ] {
            assert!(validate(&args(list)).is_err(), "{list:?}");
        }
    }

    #[test]
    fn tells_a_missing_folder_from_a_missing_git() {
        let folder = Path::new("/kekenik/does/not/exist");
        assert!(matches!(
            run(folder, &args(&["remote"])),
            Err(GitError::MissingFolder(_))
        ));
    }

    #[test]
    fn reports_the_installed_git() {
        assert!(version().is_some_and(|v| v.starts_with("git version")));
    }
}
