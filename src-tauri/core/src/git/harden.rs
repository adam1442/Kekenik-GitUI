//! The environment and configuration overrides for every git process.
//!
//! A repository's own `.git/config` can name programs that git runs during
//! harmless-looking commands. Until the user trusts the repository, those keys
//! are overridden. Overrides travel in `GIT_CONFIG_COUNT`, which also reaches
//! git's child processes.

use std::path::Path;
use std::process::Command;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;

/// Keys that can make git run a program, and the harmless value to use instead.
fn neutral_value(key: &str) -> Option<&'static str> {
    let section = key.split('.').next().unwrap_or("");
    let name = key.rsplit('.').next().unwrap_or("");
    Some(match (section, name) {
        ("filter", "clean" | "smudge" | "process") => "",
        ("filter", "required") => "false",
        ("remote", "uploadpack") => "git-upload-pack",
        ("remote", "receivepack") => "git-receive-pack",
        ("remote", "vcs" | "proxy") => "",
        ("diff", "textconv" | "command" | "external") => "",
        ("merge", "driver") => "false",
        ("hook", "command") => "true",
        ("gpg", "program") => "false",
        ("gpg", "defaultkeycommand") => "",
        ("core", "alternaterefscommand") => "true",
        ("core", "gitproxy" | "sshcommand" | "askpass") => "",
        _ => return None,
    })
}

/// Also run programs, but are always handled by fixed overrides or variables.
const ALWAYS_HANDLED: &[&str] = &[
    "core.fsmonitor",
    "core.hookspath",
    "core.editor",
    "core.pager",
    "sequence.editor",
];

fn is_program_key(key: &str) -> bool {
    match key {
        // Handled by GIT_SSH_COMMAND and GIT_ASKPASS, not by an override.
        "core.sshcommand" | "core.askpass" => true,
        _ => ALWAYS_HANDLED.contains(&key) || neutral_value(key).is_some(),
    }
}

/// Settings that could send the token somewhere else or weaken TLS.
fn redirects_traffic(key: &str) -> bool {
    key.starts_with("http.")
        || key.starts_with("url.")
        || key == "core.gitproxy"
        || (key.starts_with("remote.") && (key.ends_with(".proxy") || key.ends_with(".pushurl")))
}

/// The keys an untrusted repository would like to use that Kekenik switches off.
pub fn blocked_keys(local_keys: &[String]) -> Vec<String> {
    let mut blocked: Vec<String> = local_keys
        .iter()
        // `core.fsmonitor=false` and friends are common; only report programs.
        .filter(|key| is_program_key(key))
        .cloned()
        .collect();
    blocked.sort();
    blocked.dedup();
    blocked
}

/// Parses `git config --list --show-scope --name-only -z`.
pub fn local_keys(listing: &str) -> Vec<String> {
    let mut fields = listing.split('\0');
    let mut keys = Vec::new();
    while let (Some(scope), Some(key)) = (fields.next(), fields.next()) {
        if scope == "local" || scope == "worktree" {
            keys.push(key.to_string());
        }
    }
    keys
}

pub struct Policy<'a> {
    pub data_dir: &'a Path,
    pub trusted: bool,
    pub local_keys: &'a [String],
    /// Only given for network commands.
    pub token: Option<&'a str>,
}

impl Policy<'_> {
    /// Whether the token may accompany this repository's requests.
    pub fn sends_token(&self) -> bool {
        self.token.is_some()
            && (self.trusted || !self.local_keys.iter().any(|k| redirects_traffic(k)))
    }

    pub fn overrides(&self) -> Vec<(String, String)> {
        let mut list: Vec<(String, String)> = Vec::new();
        let mut set = |key: &str, value: &str| list.push((key.into(), value.into()));
        set("core.quotepath", "false");
        set("protocol.ext.allow", "never");
        // An empty value clears every helper from system and repository config.
        set("credential.helper", "");
        if !self.trusted {
            set("core.fsmonitor", "false");
            set(
                "core.hooksPath",
                &self.data_dir.join("no-hooks").to_string_lossy(),
            );
            set("core.gitProxy", "");
            set("fetch.recurseSubmodules", "false");
            set("diff.ignoreSubmodules", "dirty");
            set("submodule.recurse", "false");
            set("push.recurseSubmodules", "no");
            set("log.showSignature", "false");
            for key in self.local_keys {
                if let Some(value) = neutral_value(key) {
                    set(key, value);
                }
            }
        }
        if let (true, Some(token)) = (self.sends_token(), self.token) {
            let basic = BASE64.encode(format!("x-access-token:{token}"));
            set("http.https://github.com/.sslVerify", "true");
            set("http.https://github.com/.extraheader", "");
            set(
                "http.https://github.com/.extraheader",
                &format!("Authorization: Basic {basic}"),
            );
        }
        list
    }

    /// Text that must never reach the UI or the log.
    pub fn secrets(&self) -> Vec<String> {
        self.token
            .map(|t| vec![t.to_string(), BASE64.encode(format!("x-access-token:{t}"))])
            .unwrap_or_default()
    }
}

/// Variables shared by every git process Kekenik starts.
pub fn base_environment(command: &mut Command, data_dir: &Path) {
    // Anything that redirects git, leaks the token into traces or injects config.
    for (name, _) in std::env::vars_os() {
        let name = name.to_string_lossy().to_ascii_uppercase();
        let dropped = name.starts_with("GIT_TRACE")
            || name.starts_with("GIT_CONFIG")
            || matches!(
                name.as_str(),
                "GIT_DIR"
                    | "GIT_WORK_TREE"
                    | "GIT_COMMON_DIR"
                    | "GIT_INDEX_FILE"
                    | "GIT_OBJECT_DIRECTORY"
                    | "GIT_NAMESPACE"
                    | "GIT_EXEC_PATH"
                    | "GIT_CURL_VERBOSE"
                    | "GIT_SSL_NO_VERIFY"
                    | "GIT_EXTERNAL_DIFF"
                    | "GIT_PROXY_COMMAND"
            );
        if dropped {
            command.env_remove(name);
        }
    }
    command
        .env("LC_ALL", "C")
        .env("GIT_TERMINAL_PROMPT", "0")
        // Empty disables `core.askPass` and `SSH_ASKPASS` prompts too.
        .env("GIT_ASKPASS", "")
        .env("SSH_ASKPASS_REQUIRE", "never")
        .env("GCM_INTERACTIVE", "never")
        .env("GIT_CONFIG_GLOBAL", data_dir.join("gitconfig"))
        .env("GIT_PAGER", "cat")
        .env("GIT_EDITOR", ":")
        .env("GIT_SEQUENCE_EDITOR", ":");
}

pub fn apply(command: &mut Command, policy: &Policy) {
    base_environment(command, policy.data_dir);
    if !policy.trusted {
        command.env("GIT_SSH_COMMAND", "ssh -o BatchMode=yes");
    }
    let overrides = policy.overrides();
    command.env("GIT_CONFIG_COUNT", overrides.len().to_string());
    for (index, (key, value)) in overrides.iter().enumerate() {
        command
            .env(format!("GIT_CONFIG_KEY_{index}"), key)
            .env(format!("GIT_CONFIG_VALUE_{index}"), value);
    }
}
