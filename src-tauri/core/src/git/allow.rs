//! Which argument lists may run. When TypeScript needs a new subcommand or
//! option, add it here together with a test.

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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Read,
    /// Changes the repository: one at a time per repository.
    Write,
    /// Talks to a server: queued like a write and may receive the token.
    Network,
}

struct Rule {
    kind: Kind,
    flags: &'static [&'static str],
    flag_prefixes: &'static [&'static str],
    positional: fn(&str) -> bool,
    max_positionals: usize,
    paths_after_separator: bool,
}

fn rule(subcommand: &str) -> Option<Rule> {
    let base = Rule {
        kind: Kind::Read,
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
        // Paths come from stdin or after `--`, so none can become an option.
        "add" => Rule {
            kind: Kind::Write,
            flags: &["--pathspec-from-file=-", "--pathspec-file-nul"],
            paths_after_separator: true,
            ..base
        },
        "fetch" => Rule {
            kind: Kind::Network,
            flags: &["--prune", "--quiet", "--progress"],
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

pub fn validate(args: &[String]) -> Result<Kind, GitError> {
    let deny = |what: &str| Err(GitError::NotAllowed(what.to_string()));
    if args.len() > MAX_ARGS || args.iter().map(String::len).sum::<usize>() > MAX_BYTES {
        return deny("too many arguments");
    }
    if args.iter().any(|a| a.contains('\0')) {
        return deny("NUL byte");
    }
    let Some((subcommand, rest)) = args.split_first() else {
        return deny("empty command");
    };
    let Some(rule) = rule(subcommand) else {
        return deny(subcommand);
    };
    let mut positionals = 0;
    for arg in rest {
        if arg == "--" {
            // Everything after the separator is a path, never an option.
            if !rule.paths_after_separator {
                return deny("--");
            }
            break;
        }
        if arg.starts_with('-') {
            let name = arg.split('=').next().unwrap_or(arg);
            let known = rule.flags.contains(&arg.as_str())
                || rule.flag_prefixes.iter().any(|p| arg.starts_with(p));
            if DANGEROUS.contains(&name) || !known {
                return deny(arg);
            }
        } else {
            positionals += 1;
            if positionals > rule.max_positionals || !(rule.positional)(arg) {
                return deny(arg);
            }
        }
    }
    Ok(rule.kind)
}
