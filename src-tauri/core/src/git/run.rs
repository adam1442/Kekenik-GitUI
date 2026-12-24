//! Starts git and watches it: streaming, cancellation, timeouts, bounded output.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::allow::{self, Kind};
use super::harden::{self, Policy};
use super::queue::Queue;
use super::GitError;
use crate::{bytes, redact::redact};

pub const MAX_STDOUT: usize = 16 * 1024 * 1024;
pub const MAX_STDERR: usize = 1024 * 1024;
const MAX_TIMEOUT: Duration = Duration::from_secs(60 * 60);

pub type Progress = Arc<dyn Fn(String) + Send + Sync>;

#[derive(Default)]
pub struct Request {
    pub repository: PathBuf,
    pub args: Vec<String>,
    /// Encoded with `bytes`, so paths that are not UTF-8 survive.
    pub stdin: Option<String>,
    pub trusted: bool,
    pub token: Option<String>,
    pub timeout: Option<Duration>,
    /// Receives stderr lines as git writes them.
    pub progress: Option<Progress>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Output {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
    /// Output beyond the limit was dropped.
    pub truncated: bool,
}

pub struct Runner {
    pub git: PathBuf,
    pub data_dir: PathBuf,
}

pub fn hide_console(command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    let _ = command;
}

/// Git starts helpers (ssh, git-remote-https); stopping it must stop them too.
fn own_process_group(command: &mut Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // SAFETY: `setsid` is async-signal-safe. A new session also means ssh
        // has no terminal to wait for input on.
        unsafe {
            command.pre_exec(|| {
                libc::setsid();
                Ok(())
            });
        }
    }
    #[cfg(not(unix))]
    let _ = command;
}

fn kill_tree(child: &mut Child) {
    #[cfg(unix)]
    // SAFETY: the child leads its own process group and has not been reaped, so
    // the group id cannot belong to anyone else.
    unsafe {
        libc::kill(-(child.id() as libc::pid_t), libc::SIGKILL);
    }
    #[cfg(windows)]
    {
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let mut taskkill = Command::new(Path::new(&root).join("System32\\taskkill.exe"));
        taskkill.args(["/T", "/F", "/PID", &child.id().to_string()]);
        hide_console(&mut taskkill);
        let _ = taskkill.output();
    }
    let _ = child.kill();
}

#[derive(Default)]
struct Captured {
    data: Vec<u8>,
    truncated: bool,
}

/// Drains `source` to the end so git never blocks, keeping at most `limit`.
fn capture(
    mut source: impl Read + Send + 'static,
    limit: usize,
    mut on_data: impl FnMut(&[u8]) + Send + 'static,
) -> (Arc<Mutex<Captured>>, mpsc::Receiver<()>) {
    let captured = Arc::new(Mutex::new(Captured::default()));
    let shared = captured.clone();
    let (done, finished) = mpsc::channel();
    std::thread::spawn(move || {
        let mut buffer = [0; 16 * 1024];
        while let Ok(length @ 1..) = source.read(&mut buffer) {
            let chunk = &buffer[..length];
            on_data(chunk);
            let mut captured = shared.lock().unwrap_or_else(|e| e.into_inner());
            let room = limit - captured.data.len();
            captured.data.extend_from_slice(&chunk[..length.min(room)]);
            captured.truncated |= length > room;
        }
        let _ = done.send(());
    });
    (captured, finished)
}

/// Splits on `\n` and `\r`, which git uses to redraw progress.
fn line_reporter(progress: Option<Progress>, secrets: Vec<String>) -> impl FnMut(&[u8]) {
    let mut pending = Vec::new();
    move |chunk| {
        let Some(progress) = &progress else { return };
        for &byte in chunk {
            if byte != b'\n' && byte != b'\r' {
                if pending.len() < 4096 {
                    pending.push(byte);
                }
            } else if !pending.is_empty() {
                let secrets: Vec<&str> = secrets.iter().map(String::as_str).collect();
                progress(redact(&String::from_utf8_lossy(&pending), &secrets));
                pending.clear();
            }
        }
    }
}

fn default_timeout(kind: Kind) -> Duration {
    Duration::from_secs(match kind {
        Kind::Read => 120,
        Kind::Write => 600,
        Kind::Network => 1800,
    })
}

impl Runner {
    fn command(&self, repository: &Path) -> Command {
        let mut command = Command::new(&self.git);
        command.current_dir(repository).args(["--no-pager"]);
        crate::appimage::leave(&mut command);
        hide_console(&mut command);
        own_process_group(&mut command);
        command
    }

    /// Names of the keys set by the repository itself. Reading config runs
    /// nothing.
    pub fn local_config_keys(&self, repository: &Path) -> Result<Vec<String>, GitError> {
        let mut command = self.command(repository);
        command.args([
            "config",
            "--list",
            "--show-scope",
            "--includes",
            "--name-only",
            "-z",
        ]);
        harden::base_environment(&mut command, &self.data_dir);
        let output = execute(
            command,
            None,
            default_timeout(Kind::Read),
            None,
            &AtomicBool::new(false),
            Vec::new(),
        )?;
        // A partial list would silently leave keys active.
        if output.code != 0 || output.truncated {
            return Err(GitError::Io(format!(
                "cannot read the project's Git config: {}",
                output.stderr
            )));
        }
        Ok(harden::local_keys(&output.stdout))
    }

    /// Validates and runs one command inside `request.repository`.
    pub fn run(
        &self,
        request: Request,
        queue: &Queue,
        cancel: &AtomicBool,
    ) -> Result<Output, GitError> {
        let kind = allow::validate(&request.args)?;
        allow::validate_stdin(&request.args, request.stdin.as_deref())?;
        // Otherwise a missing folder looks exactly like a missing Git.
        if !request.repository.is_dir() {
            return Err(GitError::MissingFolder(
                request.repository.display().to_string(),
            ));
        }
        let _turn = match kind {
            Kind::Read => None,
            _ => Some(queue.enter(&request.repository.to_string_lossy(), cancel)?),
        };
        let local_keys = self.local_config_keys(&request.repository)?;
        let policy = Policy {
            data_dir: &self.data_dir,
            trusted: request.trusted,
            local_keys: &local_keys,
            token: request.token.as_deref().filter(|_| kind == Kind::Network),
        };
        let mut command = self.command(&request.repository);
        harden::apply(&mut command, &policy);
        if kind == Kind::Read {
            command.env("GIT_OPTIONAL_LOCKS", "0");
        }
        let (subcommand, rest) = request.args.split_first().expect("validated");
        command.arg(subcommand);
        if !request.trusted {
            // Submodules have their own config, which was not inspected.
            match subcommand.as_str() {
                "status" => command.arg("--ignore-submodules=dirty"),
                "fetch" | "push" => command.arg("--no-recurse-submodules"),
                _ => &mut command,
            };
        }
        command.args(rest.iter().map(|a| bytes::to_os(a)));
        execute(
            command,
            request.stdin.map(|text| bytes::encode(&text)),
            request
                .timeout
                .unwrap_or_else(|| default_timeout(kind))
                .min(MAX_TIMEOUT),
            request.progress,
            cancel,
            policy.secrets(),
        )
    }
}

fn execute(
    mut command: Command,
    stdin: Option<Vec<u8>>,
    timeout: Duration,
    progress: Option<Progress>,
    cancel: &AtomicBool,
    secrets: Vec<String>,
) -> Result<Output, GitError> {
    if cancel.load(Ordering::SeqCst) {
        return Err(GitError::Cancelled);
    }
    command
        .stdin(if stdin.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => GitError::NotFound,
        _ => GitError::Io(error.to_string()),
    })?;
    if let (Some(input), Some(mut pipe)) = (stdin, child.stdin.take()) {
        // In a thread: git may write output before it has read all input.
        std::thread::spawn(move || {
            let _ = pipe.write_all(&input);
        });
    }
    let (stdout, stdout_done) = capture(child.stdout.take().expect("piped"), MAX_STDOUT, |_| {});
    let (stderr, stderr_done) = capture(
        child.stderr.take().expect("piped"),
        MAX_STDERR,
        line_reporter(progress, secrets.clone()),
    );
    let started = Instant::now();
    let mut pause = Duration::from_millis(1);
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|e| GitError::Io(e.to_string()))? {
            break status;
        }
        let stop = if cancel.load(Ordering::SeqCst) {
            Some(GitError::Cancelled)
        } else {
            (started.elapsed() >= timeout).then_some(GitError::TimedOut)
        };
        if let Some(reason) = stop {
            kill_tree(&mut child);
            let _ = child.wait();
            return Err(reason);
        }
        std::thread::sleep(pause);
        pause = (pause * 2).min(Duration::from_millis(25));
    };
    // A helper left running can hold the pipes open; do not wait for it forever.
    let _ = stdout_done.recv_timeout(Duration::from_secs(5));
    let _ = stderr_done.recv_timeout(Duration::from_secs(1));
    let stdout = stdout.lock().unwrap_or_else(|e| e.into_inner());
    let stderr = stderr.lock().unwrap_or_else(|e| e.into_inner());
    let secrets: Vec<&str> = secrets.iter().map(String::as_str).collect();
    Ok(Output {
        code: status.code().unwrap_or(-1),
        stdout: bytes::decode(&stdout.data),
        stderr: redact(&String::from_utf8_lossy(&stderr.data), &secrets),
        truncated: stdout.truncated,
    })
}
