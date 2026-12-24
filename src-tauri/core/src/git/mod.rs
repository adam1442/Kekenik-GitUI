//! Runs `git` without a shell, behind a strict allowlist.
//!
//! All Git *logic* lives in TypeScript (`src/git/`). Rust only decides whether
//! an argument list is safe and executes it in a controlled environment.

pub mod allow;
pub mod clone;
pub mod discover;
pub mod harden;
pub mod identity;
pub mod queue;
pub mod run;

#[derive(Debug, PartialEq, Eq)]
pub enum GitError {
    NotAllowed(String),
    NotFound,
    /// The repository folder was moved, deleted or is on a removed drive.
    MissingFolder(String),
    Cancelled,
    TimedOut,
    Io(String),
}

#[cfg(test)]
mod tests;
