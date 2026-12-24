//! These run the real git installed on the machine.

use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use super::allow::{validate, validate_stdin, Kind};
use super::discover::{discover, parse_version, GitInfo};
use super::harden::{blocked_keys, Policy};
use super::identity::{self, Identity};
use super::queue::Queue;
use super::run::{Request, Runner};
use super::GitError;
use crate::testing::TempDir;

fn args(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

fn installed() -> GitInfo {
    let info = discover(
        Path::new("/kekenik/none"),
        std::env::var_os("PATH").as_deref(),
    );
    assert!(info.usable, "tests need git 2.35 or newer: {info:?}");
    info
}

struct Fixture {
    temp: TempDir,
    runner: Runner,
    queue: Queue,
}

impl Fixture {
    fn new() -> Self {
        let temp = TempDir::new();
        let data_dir = temp.path().join("kekenik-data");
        fs::create_dir_all(&data_dir).unwrap();
        fs::create_dir_all(temp.path().join("repo")).unwrap();
        let runner = Runner {
            git: installed().path.unwrap(),
            data_dir,
        };
        let fixture = Self {
            temp,
            runner,
            queue: Queue::default(),
        };
        fixture.git(&["init", "--quiet", "--initial-branch=main"]);
        fixture
    }

    fn repo(&self) -> std::path::PathBuf {
        self.temp.path().join("repo")
    }

    /// Test setup only: plain git without Kekenik's protections.
    fn git(&self, list: &[&str]) {
        let status = Command::new(&self.runner.git)
            .current_dir(self.repo())
            .args(["-c", "user.name=t", "-c", "user.email=t@example.com"])
            .args(list)
            .env("GIT_CONFIG_GLOBAL", self.temp.path().join("none"))
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .status()
            .unwrap();
        assert!(status.success(), "{list:?}");
    }

    fn request(&self, list: &[&str]) -> Request {
        Request {
            repository: self.repo(),
            args: args(list),
            ..Request::default()
        }
    }

    fn run(&self, request: Request) -> Result<super::run::Output, GitError> {
        self.runner
            .run(request, &self.queue, &AtomicBool::new(false))
    }
}

const STATUS: &[&str] = &[
    "status",
    "--porcelain=v2",
    "--branch",
    "-z",
    "--untracked-files=all",
];

#[test]
fn accepts_the_commands_the_frontend_builds() {
    for (list, kind) in [
        (STATUS, Kind::Read),
        (
            &["for-each-ref", "--format=%(refname:short)", "refs/heads"],
            Kind::Read,
        ),
        (&["remote"], Kind::Read),
        (&["rev-parse", "--show-toplevel"], Kind::Read),
        (&["status", "--", "--upload-pack=x"], Kind::Read),
        (
            &["add", "--pathspec-from-file=-", "--pathspec-file-nul"],
            Kind::Write,
        ),
        (&["fetch", "--prune", "--progress", "origin"], Kind::Network),
    ] {
        assert_eq!(validate(&args(list)), Ok(kind), "{list:?}");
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
        &["remote", "add", "x", "ext::y"],
        &["fetch", "--", "origin"],
        &["add", "--pathspec-from-file=/etc/passwd"],
        &["add", "file"],
        &["status", "--", "a\0b"],
    ] {
        assert!(validate(&args(list)).is_err(), "{list:?}");
    }
}

#[test]
fn a_hostile_repository_cannot_run_programs_until_trusted() {
    let fixture = Fixture::new();
    let marker = fixture.temp.path().join("executed");
    let evil = format!(
        "sh -c 'echo x >> \"{}\"'; cat",
        marker.display().to_string().replace('\\', "/")
    );
    fs::write(fixture.repo().join("a.txt"), "one\n").unwrap();
    fixture.git(&["add", "."]);
    fixture.git(&["commit", "--quiet", "-m", "first"]);
    fs::write(fixture.repo().join(".gitattributes"), "*.txt filter=a=b\n").unwrap();
    fixture.git(&["config", "filter.a=b.clean", &evil]);
    fixture.git(&["config", "core.fsmonitor", &evil]);
    // Same size, so git must run the filter to know whether it changed.
    fs::write(fixture.repo().join("a.txt"), "two\n").unwrap();

    let keys = fixture.runner.local_config_keys(&fixture.repo()).unwrap();
    assert_eq!(blocked_keys(&keys), ["core.fsmonitor", "filter.a=b.clean"]);

    let output = fixture.run(fixture.request(STATUS)).unwrap();
    assert_eq!(output.code, 0, "{}", output.stderr);
    assert!(!marker.exists(), "untrusted config ran a program");

    let mut trusted = fixture.request(STATUS);
    trusted.trusted = true;
    fixture.run(trusted).unwrap();
    assert!(
        marker.exists(),
        "trusting should restore the project's tools"
    );
}

#[test]
fn stages_paths_that_are_not_utf8_through_stdin() {
    let fixture = Fixture::new();
    // Only Linux file systems accept arbitrary bytes.
    let name = if cfg!(target_os = "linux") {
        "caf\u{10FFE9}.txt"
    } else {
        "café.txt"
    };
    fs::write(fixture.repo().join(crate::bytes::to_os(name)), "x").unwrap();
    let status = fixture.run(fixture.request(STATUS)).unwrap();
    assert!(
        status.stdout.contains(&format!("? {name}\0")),
        "{:?}",
        status.stdout
    );

    let mut add = fixture.request(&["add", "--pathspec-from-file=-", "--pathspec-file-nul"]);
    add.stdin = Some(format!("{name}\0"));
    let added = fixture.run(add).unwrap();
    assert_eq!(added.code, 0, "{}", added.stderr);
    let status = fixture.run(fixture.request(STATUS)).unwrap();
    assert!(status.stdout.contains("1 A. "), "{:?}", status.stdout);
}

#[test]
fn reports_progress_and_redacts_stderr() {
    let fixture = Fixture::new();
    fixture.git(&[
        "remote",
        "add",
        "origin",
        "https://user:pw@127.0.0.1:1/x.git",
    ]);
    let lines = Arc::new(Mutex::new(Vec::new()));
    let seen = lines.clone();
    let mut fetch = fixture.request(&["fetch", "--progress", "origin"]);
    fetch.progress = Some(Arc::new(move |line| seen.lock().unwrap().push(line)));
    let output = fixture.run(fetch).unwrap();
    assert_ne!(output.code, 0);
    assert!(!lines.lock().unwrap().is_empty());
    assert!(!output.stderr.contains(":pw@"));
}

#[test]
#[cfg(unix)]
fn stops_on_timeout_and_cancel_including_helpers() {
    use std::sync::atomic::Ordering;
    use std::time::Duration;

    let fixture = Fixture::new();
    // A server that accepts the connection and never answers.
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/x.git", listener.local_addr().unwrap());
    fixture.git(&["remote", "add", "origin", &url]);

    let mut fetch = fixture.request(&["fetch", "origin"]);
    fetch.timeout = Some(Duration::from_millis(500));
    assert_eq!(fixture.run(fetch), Err(GitError::TimedOut));

    let cancel = Arc::new(AtomicBool::new(false));
    let flag = cancel.clone();
    let canceller = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(300));
        flag.store(true, Ordering::SeqCst);
    });
    let result = fixture.runner.run(
        fixture.request(&["fetch", "origin"]),
        &fixture.queue,
        &cancel,
    );
    assert_eq!(result, Err(GitError::Cancelled));
    canceller.join().unwrap();
}

#[test]
fn queues_writes_per_repository() {
    let queue = Queue::default();
    let cancel = AtomicBool::new(false);
    let first = queue.enter("a", &cancel).unwrap();
    drop(queue.enter("b", &cancel).unwrap());
    let cancelled = AtomicBool::new(true);
    assert!(matches!(
        queue.enter("a", &cancelled),
        Err(GitError::Cancelled)
    ));
    drop(first);
    drop(queue.enter("a", &cancel).unwrap());
}

#[test]
fn tells_a_missing_folder_from_a_missing_git() {
    let fixture = Fixture::new();
    let mut request = fixture.request(&["remote"]);
    request.repository = "/kekenik/does/not/exist".into();
    assert!(matches!(
        fixture.run(request),
        Err(GitError::MissingFolder(_))
    ));
}

#[test]
fn sends_the_token_only_to_github_and_only_when_safe() {
    let token = "ghp_exampleExampleExample0000";
    let keys = args(&["http.proxy"]);
    let mut policy = Policy {
        data_dir: Path::new("/data"),
        trusted: false,
        local_keys: &[],
        token: Some(token),
    };
    let header = |p: &Policy| {
        p.overrides()
            .into_iter()
            .filter(|(k, v)| k.ends_with("extraheader") && !v.is_empty())
            .collect::<Vec<_>>()
    };
    assert_eq!(header(&policy)[0].0, "http.https://github.com/.extraheader");
    assert!(!header(&policy)[0].1.contains(token));
    // A project that reroutes traffic does not get the token.
    policy.local_keys = &keys;
    assert!(header(&policy).is_empty());
    policy.trusted = true;
    assert_eq!(header(&policy).len(), 1);
}

#[test]
fn ignores_credential_helpers() {
    let fixture = Fixture::new();
    fixture.git(&["config", "credential.helper", "!touch ../helper-ran; true"]);
    fixture.git(&["remote", "add", "origin", "http://127.0.0.1:1/x.git"]);
    let mut fetch = fixture.request(&["fetch", "origin"]);
    fetch.trusted = true;
    fixture.run(fetch).unwrap();
    assert!(!fixture.temp.path().join("helper-ran").exists());
}

#[test]
fn keeps_the_identity_in_the_data_folder() {
    let fixture = Fixture::new();
    let (git, data) = (&fixture.runner.git, &fixture.runner.data_dir);
    assert_eq!(identity::load(git, data), Identity::default());
    let identity = Identity {
        name: "-Dash سارا".into(),
        email: "sara@example.com".into(),
    };
    identity::save(git, data, &identity).unwrap();
    identity::save(git, data, &identity).unwrap();
    assert_eq!(identity::load(git, data), identity);
    assert!(data.join("gitconfig").is_file());
    let bad = Identity {
        name: "a\nb".into(),
        email: "x@y".into(),
    };
    assert!(identity::save(git, data, &bad).is_err());
}

#[test]
fn reads_versions() {
    assert_eq!(parse_version("git version 2.45.1.windows.1"), Some((2, 45)));
    assert_eq!(
        parse_version("git version 2.39.5 (Apple Git-154)"),
        Some((2, 39))
    );
    assert_eq!(parse_version("nonsense"), None);
}

#[test]
#[cfg(unix)]
fn prefers_the_bundled_git_and_reports_old_ones() {
    use std::os::unix::fs::PermissionsExt;
    let temp = TempDir::new();
    let fake = |folder: &Path, version: &str| {
        fs::create_dir_all(folder).unwrap();
        let path = folder.join("git");
        fs::write(&path, format!("#!/bin/sh\necho git version {version}\n")).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
    };
    fake(&temp.path().join("git/bin"), "2.50.0");
    let info = discover(temp.path(), std::env::var_os("PATH").as_deref());
    assert!(info.bundled && info.usable);

    // An old bundled copy loses to a current system git.
    fake(&temp.path().join("git/bin"), "2.20.0");
    let info = discover(temp.path(), std::env::var_os("PATH").as_deref());
    assert!(!info.bundled && info.usable);
}

/// Written by `src/git/tests/args.test.ts`: one of every command the engine builds.
#[test]
fn accepts_everything_the_engine_builds() {
    let samples: Vec<Vec<String>> =
        serde_json::from_str(include_str!("../../git-commands.json")).unwrap();
    assert!(samples.len() > 60);
    for list in samples {
        assert!(validate(&list).is_ok(), "{list:?}: {:?}", validate(&list));
    }
}

#[test]
fn rejects_ways_out_of_the_project() {
    for list in [
        &[
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "/etc/passwd",
            "/etc/hosts",
        ][..],
        &["diff", "--no-ext-diff", "--no-textconv", "--", "../x", "y"],
        &[
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--no-index",
            "a",
            "b",
        ],
        &["diff", "--numstat"],
        &["show", "HEAD"],
        &["hash-object", "-w", "--", "/etc/passwd"],
        &["hash-object", "-w", "/etc/passwd"],
        &["push", "origin"],
        &["push", "origin", "+main"],
        &["push", "origin", ":main"],
        &["push", "--force", "origin", "main"],
        &["push", "--mirror", "origin", "main"],
        &["push", "https://example.invalid/x", "main"],
        &["clone", "--progress", "--", "ext::sh -c id", "x"],
        &[
            "clone",
            "--progress",
            "--",
            "https://example.invalid/x",
            "../x",
        ],
        &["clone", "--upload-pack=x", "--", "a", "b"],
        &["remote", "add", "o", "ext::sh -c id"],
        &["config", "core.pager", "x"],
        &["config", "--null", "--get-regexp", ".*"],
        &["update-ref", "refs/heads/main", "HEAD"],
        &["update-ref", "-d", "refs/heads/main"],
        &["rebase", "--exec=id", "main"],
        &["rebase", "--interactive", "main"],
        &["rebase", "main", "other"],
        &["clean", "-f", "-q"],
        &["clean", "-f", "-q", "--"],
        &["clean", "-f", "-q", "--", ":/"],
        &["checkout", "--theirs"],
        &["checkout", "main"],
        &["restore", "--worktree"],
        &["stash"],
        &["stash", "clear"],
        &["submodule", "update"],
    ] {
        assert!(validate(&args(list)).is_err(), "{list:?}");
    }
    let hash = args(&["hash-object", "-w", "--stdin-paths"]);
    assert!(validate_stdin(&hash, Some("a b.txt\nدو/سه\n")).is_ok());
    for input in ["/etc/passwd\n", "a/../../x\n", "\"..\\057x\"\n"] {
        assert!(validate_stdin(&hash, Some(input)).is_err(), "{input}");
    }
}

#[test]
fn creates_and_downloads_into_a_folder_that_is_not_a_project() {
    let fixture = Fixture::new();
    fixture.git(&["commit", "--quiet", "--allow-empty", "-m", "first"]);
    let plain = fixture.temp.path().join("plain");
    fs::create_dir_all(&plain).unwrap();
    let source = fixture.repo().to_string_lossy().replace('\\', "/");
    for list in [
        &["clone", "--progress", "--", &source, "copy"][..],
        &["init", "--initial-branch=main"],
    ] {
        let output = fixture
            .run(Request {
                repository: plain.clone(),
                args: args(list),
                ..Request::default()
            })
            .unwrap();
        assert_eq!(output.code, 0, "{list:?}: {}", output.stderr);
    }
    assert!(plain.join("copy/.git").is_dir() && plain.join(".git").is_dir());
}
