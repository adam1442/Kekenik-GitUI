//! Which argument lists may run. When TypeScript needs a new subcommand or
//! option, add it here; `core/git-commands.json` (written by the TypeScript
//! tests) checks that everything the engine builds is accepted.

use super::GitError;

const MAX_ARGS: usize = 512;
const MAX_BYTES: usize = 128 * 1024;

/// Rejected wherever they appear before `--`, even if a rule were too generous.
const DANGEROUS: &[&str] = &[
    "-c",
    "--config-env",
    "--exec-path",
    "--upload-pack",
    "--receive-pack",
    "--exec",
];

const FROM_STDIN: [&str; 2] = ["--pathspec-from-file=-", "--pathspec-file-nul"];
const REMOTE_KEYS: &str = r"^remote\..*\.(url|pushurl)$";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Read,
    /// Changes the repository: one at a time per repository.
    Write,
    /// Talks to a server: queued like a write and may receive the token.
    Network,
}

type Check = fn(&str) -> bool;

fn none(_: &str) -> bool {
    false
}

#[derive(Clone, Copy)]
struct Rule {
    kind: Kind,
    /// Accepted exactly as written.
    flags: &'static [&'static str],
    /// Options with a value, and what the value may be.
    values: &'static [(&'static str, Check)],
    /// Must be present, so that no external diff or filter program runs.
    required: &'static [&'static str],
    positional: Check,
    max_positionals: usize,
    paths_after_separator: bool,
}

const BASE: Rule = Rule {
    kind: Kind::Read,
    flags: &[],
    values: &[],
    required: &[],
    positional: none,
    max_positionals: 0,
    paths_after_separator: false,
};
const WRITE: Rule = Rule {
    kind: Kind::Write,
    ..BASE
};
const NO_PROGRAMS: &[&str] = &["--no-ext-diff", "--no-textconv"];

const SEQUENCE_FLAGS: &[&str] = &["--continue", "--abort", "--skip"];

fn rule(subcommand: &str) -> Option<Rule> {
    Some(match subcommand {
        "status" => Rule {
            flags: &["--porcelain=v2", "--branch", "-z", "--untracked-files=all"],
            paths_after_separator: true,
            ..BASE
        },
        "rev-parse" => Rule {
            flags: &[
                "--show-toplevel",
                "--git-dir",
                "--abbrev-ref",
                "--verify",
                "--quiet",
            ],
            positional: is_revision,
            max_positionals: 1,
            ..BASE
        },
        "for-each-ref" => Rule {
            values: &[
                ("--format=", any_text),
                ("--contains=", is_revision),
                ("--merged=", is_revision),
            ],
            positional: |value| value.starts_with("refs/") && is_revision(value),
            max_positionals: 3,
            ..BASE
        },
        // Paths come from stdin or after `--`, so none can become an option.
        "add" => Rule {
            flags: &[
                "--pathspec-from-file=-",
                "--pathspec-file-nul",
                "--all",
                "--intent-to-add",
            ],
            paths_after_separator: true,
            ..WRITE
        },
        "restore" => Rule {
            flags: &[
                "--staged",
                "--worktree",
                "--pathspec-from-file=-",
                "--pathspec-file-nul",
            ],
            values: &[("--source=", is_revision)],
            required: &FROM_STDIN,
            ..WRITE
        },
        "rm" => Rule {
            flags: &[
                "--cached",
                "-r",
                "-f",
                "-q",
                "--pathspec-from-file=-",
                "--pathspec-file-nul",
            ],
            required: &FROM_STDIN,
            ..WRITE
        },
        "clean" => Rule {
            flags: &["-f", "-q"],
            paths_after_separator: true,
            ..WRITE
        },
        // The patch is read from stdin; git refuses paths outside the project.
        "apply" => Rule {
            flags: &["--cached", "--reverse", "--whitespace=nowarn", "-"],
            ..WRITE
        },
        "commit" => Rule {
            flags: &["--amend", "--no-edit", "--file=-"],
            ..WRITE
        },
        "diff" => Rule {
            flags: &[
                "--no-ext-diff",
                "--no-textconv",
                "--no-color",
                "--find-renames",
                "--cached",
                "--numstat",
                "--name-status",
                "-z",
                "--unified=3",
                "--src-prefix=a/",
                "--dst-prefix=b/",
                "--submodule=short",
            ],
            required: NO_PROGRAMS,
            positional: is_revision,
            max_positionals: 2,
            paths_after_separator: true,
            ..BASE
        },
        "log" => Rule {
            flags: &[
                "--decorate=full",
                "--no-show-signature",
                "--topo-order",
                "--date-order",
                "--follow",
                "--name-status",
                "-z",
                "--no-ext-diff",
                "--no-textconv",
                "--walk-reflogs",
                "--exclude=refs/kekenik/*",
                "--exclude=refs/stash",
                "--exclude=refs/notes/*",
                "--all",
                "--fixed-strings",
                "--regexp-ignore-case",
            ],
            values: &[
                ("--grep=", any_text),
                ("--author=", any_text),
                ("--format=", any_text),
                ("--max-count=", is_number),
                ("--skip=", is_number),
            ],
            positional: is_revision,
            max_positionals: 32,
            paths_after_separator: true,
            ..BASE
        },
        "show" => Rule {
            flags: NO_PROGRAMS,
            required: NO_PROGRAMS,
            positional: is_revision,
            max_positionals: 1,
            ..BASE
        },
        "blame" => Rule {
            flags: &["--porcelain", "--no-textconv"],
            required: &["--no-textconv"],
            positional: is_revision,
            max_positionals: 1,
            paths_after_separator: true,
            ..BASE
        },
        "rev-list" => Rule {
            flags: &["--left-right", "--count"],
            positional: is_revision,
            max_positionals: 1,
            ..BASE
        },
        "ls-files" => Rule {
            flags: &["--unmerged", "--stage", "-z"],
            ..BASE
        },
        "ls-tree" => Rule {
            flags: &["-r", "-z", "--name-only"],
            positional: is_revision,
            max_positionals: 1,
            ..BASE
        },
        "branch" => Rule {
            flags: &["--move", "--delete", "--force", "--unset-upstream"],
            values: &[("--set-upstream-to=", is_revision)],
            positional: is_revision,
            max_positionals: 2,
            ..WRITE
        },
        "switch" => Rule {
            flags: &["--track", "--detach"],
            values: &[("--create=", is_revision)],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        "checkout" => Rule {
            flags: &["--ours", "--theirs"],
            paths_after_separator: true,
            ..WRITE
        },
        "merge" => Rule {
            flags: &[
                "--no-edit",
                "--ff-only",
                "--no-ff",
                "--squash",
                "--continue",
                "--abort",
            ],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        // Only the form that merges in memory and reports the conflicting files.
        "merge-tree" => Rule {
            flags: &["--write-tree", "--name-only", "--no-messages", "-z"],
            required: &["--write-tree"],
            positional: is_revision,
            max_positionals: 2,
            ..WRITE
        },
        // One revision only: a second one would switch branches first.
        "rebase" => Rule {
            flags: SEQUENCE_FLAGS,
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        // `--no-commit` combines commits when tidying up history.
        "cherry-pick" => Rule {
            flags: &["--continue", "--abort", "--skip", "--no-commit"],
            values: &[("--mainline=", is_number)],
            positional: is_revision,
            max_positionals: 400,
            ..WRITE
        },
        "revert" => Rule {
            flags: &["--no-edit", "--continue", "--abort", "--skip"],
            values: &[("--mainline=", is_number)],
            positional: is_revision,
            max_positionals: 400,
            ..WRITE
        },
        "reset" => Rule {
            flags: &["--soft", "--mixed", "--hard", "--quiet"],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        "tag" => Rule {
            flags: &["--annotate", "--file=-", "--delete"],
            positional: is_revision,
            max_positionals: 2,
            ..WRITE
        },
        "mktree" => Rule {
            flags: &["-z"],
            ..WRITE
        },
        "write-tree" => WRITE,
        "init" => Rule {
            values: &[("--initial-branch=", is_revision)],
            ..WRITE
        },
        "fetch" => Rule {
            kind: Kind::Network,
            flags: &["--prune", "--quiet", "--progress"],
            positional: is_remote_name,
            max_positionals: 1,
            ..BASE
        },
        _ => return None,
    })
}

fn any_text(_: &str) -> bool {
    true
}

fn is_number(value: &str) -> bool {
    !value.is_empty() && value.len() <= 9 && value.bytes().all(|b| b.is_ascii_digit())
}

/// Leaves the folder, or could: absolute, drive-qualified or with `..` parts.
fn escapes(path: &str) -> bool {
    let bytes = path.as_bytes();
    path.starts_with(['/', '\\'])
        || (bytes.len() > 1
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            // Windows also resolves `C:file` against another folder.
            && (cfg!(windows) || matches!(bytes.get(2), Some(b'/' | b'\\'))))
        || path.split(['/', '\\']).any(|part| part == "..")
}

/// A branch, tag, commit or range. `git diff` compares two files anywhere on
/// disk when given paths, so nothing that looks like an outside path passes.
fn is_revision(value: &str) -> bool {
    !value.is_empty()
        && !value.starts_with(['-', '.'])
        && !value.chars().any(char::is_control)
        && !escapes(value)
}

/// A pathspec or file name below the project folder.
fn is_inside_path(value: &str) -> bool {
    let path = value
        .strip_prefix(":(literal)")
        .or_else(|| value.strip_prefix(":(exclude,literal)"))
        .unwrap_or(value);
    !path.is_empty() && (path.len() != value.len() || !path.starts_with(':')) && !escapes(path)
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

/// An address or folder. Transport helpers (`name::...`) can run programs.
fn is_url(value: &str) -> bool {
    if value.is_empty() || value.starts_with('-') || value.chars().any(char::is_control) {
        return false;
    }
    let scheme_end = value
        .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '+' | '.' | '-')))
        .unwrap_or(value.len());
    let (scheme, rest) = value.split_at(scheme_end);
    if rest.starts_with("::") {
        return false;
    }
    !rest.starts_with("://")
        || ["https", "http", "ssh", "git", "file"]
            .iter()
            .any(|s| scheme.eq_ignore_ascii_case(s))
}

/// A single new folder name.
fn is_folder_name(value: &str) -> bool {
    !value.is_empty()
        && !matches!(value, "." | "..")
        && !value.starts_with('-')
        && !value.contains(['/', '\\', ':'])
        && !value.chars().any(char::is_control)
}

/// `src:dst`, or one ref. `+` would force and `:dst` would delete.
fn is_refspec(value: &str) -> bool {
    let mut sides = value.split(':');
    let valid = |side: &str| is_revision(side) && !side.starts_with('+') && !side.contains('*');
    let first = sides.next().is_some_and(valid);
    first && sides.next().is_none_or(valid) && sides.next().is_none()
}

fn denied<T>(what: &str) -> Result<T, GitError> {
    Err(GitError::NotAllowed(what.to_string()))
}

fn check(rest: &[&str], rule: Rule) -> Result<Kind, GitError> {
    let mut positionals = 0;
    let mut options: Vec<&str> = Vec::new();
    for (index, &arg) in rest.iter().enumerate() {
        if arg == "--" {
            // Everything after the separator is a path, never an option.
            if !rule.paths_after_separator {
                return denied("--");
            }
            if let Some(path) = rest[index + 1..].iter().find(|p| !is_inside_path(p)) {
                return denied(path);
            }
            break;
        }
        if arg.starts_with('-') {
            let name = arg.split('=').next().unwrap_or(arg);
            let known = rule.flags.contains(&arg)
                || rule
                    .values
                    .iter()
                    .any(|(prefix, valid)| arg.strip_prefix(prefix).is_some_and(valid));
            if DANGEROUS.contains(&name) || !known {
                return denied(arg);
            }
            options.push(arg);
        } else {
            positionals += 1;
            if positionals > rule.max_positionals || !(rule.positional)(arg) {
                return denied(arg);
            }
        }
    }
    match rule.required.iter().find(|flag| !options.contains(flag)) {
        Some(missing) => denied(missing),
        None => Ok(rule.kind),
    }
}

fn is_lease(value: &str) -> bool {
    value.split_once(':').is_some_and(|(name, oid)| {
        name.starts_with("refs/heads/")
            && is_revision(name)
            && oid.len() >= 40
            && oid.bytes().all(|b| b.is_ascii_hexdigit())
    })
}

/// `push <options> <remote> <refspec>...`
fn push(rest: &[&str]) -> Result<Kind, GitError> {
    let split = rest
        .iter()
        .position(|a| !a.starts_with('-'))
        .unwrap_or(rest.len());
    let (options, targets) = rest.split_at(split);
    let known = |a: &&str| {
        matches!(
            *a,
            "--porcelain" | "--progress" | "--set-upstream" | "--delete"
        ) || a.strip_prefix("--force-with-lease=").is_some_and(is_lease)
    };
    if let Some(bad) = options.iter().find(|a| !known(a)) {
        return denied(bad);
    }
    match targets.split_first() {
        // Without a refspec git would follow the repository's configuration.
        Some((remote, specs))
            if is_remote_name(remote)
                && !specs.is_empty()
                && specs.iter().all(|s| is_refspec(s)) =>
        {
            Ok(Kind::Network)
        }
        _ => denied("push"),
    }
}

fn stash(rest: &[&str]) -> Result<Kind, GitError> {
    let Some((&verb, rest)) = rest.split_first() else {
        return denied("stash");
    };
    let rule = match verb {
        "list" => Rule {
            flags: &["--no-show-signature"],
            values: &[("--format=", any_text)],
            ..BASE
        },
        "show" => Rule {
            flags: &[
                "--include-untracked",
                "--patch",
                "--no-ext-diff",
                "--no-textconv",
                "--no-color",
                "--src-prefix=a/",
                "--dst-prefix=b/",
            ],
            required: NO_PROGRAMS,
            positional: is_revision,
            max_positionals: 1,
            ..BASE
        },
        "push" => Rule {
            flags: &["--include-untracked", "--keep-index"],
            values: &[("--message=", any_text)],
            paths_after_separator: true,
            ..WRITE
        },
        "apply" => Rule {
            flags: &["--quiet", "--index"],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        "drop" => Rule {
            flags: &["--quiet"],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        "store" => Rule {
            values: &[("--message=", any_text)],
            positional: is_revision,
            max_positionals: 1,
            ..WRITE
        },
        _ => return denied(verb),
    };
    check(rest, rule)
}

/// Commands whose arguments only make sense in a fixed order.
fn fixed(subcommand: &str, rest: &[&str]) -> Option<Result<Kind, GitError>> {
    let ours = |name: &str| name.starts_with("refs/kekenik/backup/") && is_revision(name);
    let kind = match (subcommand, rest) {
        ("remote", []) => Kind::Read,
        ("remote", ["add" | "set-url", name, url]) if is_remote_name(name) && is_url(url) => {
            Kind::Write
        }
        ("remote", ["remove", name]) if is_remote_name(name) => Kind::Write,
        ("remote", ["rename", from, to]) if is_remote_name(from) && is_remote_name(to) => {
            Kind::Write
        }
        ("config", ["--null", "--get-regexp", REMOTE_KEYS]) => Kind::Read,
        ("hash-object", ["-t", "tree", "--stdin"]) => Kind::Read,
        ("hash-object", ["-w", "--stdin-paths"]) => Kind::Write,
        ("hash-object", ["-w", "--", path]) if is_inside_path(path) => Kind::Write,
        ("cat-file", ["blob", object]) if is_revision(object) => Kind::Read,
        ("commit-tree", [tree, "-m", _]) if is_revision(tree) => Kind::Write,
        ("commit-tree", [tree, "-m", _, "-p", parent])
            if is_revision(tree) && is_revision(parent) =>
        {
            Kind::Write
        }
        ("update-ref", ["-d", name]) if *name == "HEAD" || ours(name) => Kind::Write,
        ("update-ref", [name, oid])
            if (ours(name) || (name.starts_with("refs/tags/") && is_revision(name)))
                && is_revision(oid) =>
        {
            Kind::Write
        }
        ("clone", ["--progress", "--", url, folder]) if is_url(url) && is_folder_name(folder) => {
            Kind::Network
        }
        ("clone", ["--progress", branch, "--", url, folder])
            if branch.strip_prefix("--branch=").is_some_and(is_revision)
                && is_url(url)
                && is_folder_name(folder) =>
        {
            Kind::Network
        }
        (
            "remote" | "config" | "hash-object" | "cat-file" | "commit-tree" | "update-ref"
            | "clone",
            _,
        ) => return Some(denied(subcommand)),
        ("push", _) => return Some(push(rest)),
        ("stash", _) => return Some(stash(rest)),
        _ => return None,
    };
    Some(Ok(kind))
}

pub fn validate(args: &[String]) -> Result<Kind, GitError> {
    if args.len() > MAX_ARGS || args.iter().map(String::len).sum::<usize>() > MAX_BYTES {
        return denied("too many arguments");
    }
    if args.iter().any(|a| a.contains('\0')) {
        return denied("NUL byte");
    }
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let Some((&subcommand, rest)) = args.split_first() else {
        return denied("empty command");
    };
    if let Some(result) = fixed(subcommand, rest) {
        return result;
    }
    let Some(rule) = rule(subcommand) else {
        return denied(subcommand);
    };
    let kind = check(rest, rule)?;
    // Without paths these would act on everything.
    let needs_paths = matches!(subcommand, "clean" | "checkout");
    if needs_paths && !matches!(rest.iter().position(|a| *a == "--"), Some(i) if i + 1 < rest.len())
    {
        return denied(subcommand);
    }
    Ok(kind)
}

/// Some commands take file names on stdin that git does not confine to the
/// project.
pub fn validate_stdin(args: &[String], stdin: Option<&str>) -> Result<(), GitError> {
    if args.iter().any(|a| a == "--stdin-paths") {
        // Git unquotes a line that starts with a quote, which would hide `..`.
        if let Some(path) = stdin
            .unwrap_or("")
            .split_terminator('\n')
            .find(|p| p.starts_with('"') || !is_inside_path(p) || p.starts_with(':'))
        {
            return denied(path);
        }
    }
    Ok(())
}

#[cfg(test)]
mod merge_preview_tests {
    use super::validate;

    fn check(args: &[&str]) -> bool {
        validate(&args.iter().map(|a| a.to_string()).collect::<Vec<_>>()).is_ok()
    }

    #[test]
    fn only_the_in_memory_merge_is_allowed() {
        assert!(check(&[
            "merge-tree",
            "--write-tree",
            "--name-only",
            "-z",
            "HEAD",
            "x"
        ]));
        assert!(!check(&["merge-tree", "HEAD", "x"]));
        assert!(!check(&[
            "merge-tree",
            "--write-tree",
            "--merge-base=x",
            "HEAD",
            "x"
        ]));
        assert!(check(&["for-each-ref", "--merged=HEAD", "refs/heads"]));
        assert!(!check(&["for-each-ref", "--merged=--exec=x", "refs/heads"]));
    }
}

#[cfg(test)]
mod escape_tests {
    use super::escapes;

    #[test]
    fn paths_that_leave_the_project() {
        for path in ["/a", "\\a", "C:/a", "c:\\a", "a/../b", ".."] {
            assert!(escapes(path), "{path}");
        }
        for path in ["a", "src/a..b", "main..feature", "dir/c:d"] {
            assert!(!escapes(path), "{path}");
        }
        assert_eq!(escapes("C:secret"), cfg!(windows));
    }
}
