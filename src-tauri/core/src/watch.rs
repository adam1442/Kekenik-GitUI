//! Tells the window that something in the open project changed.

use std::path::Path;

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};

/// Files in `.git` whose change alters what the window shows.
fn matters(relative: &Path) -> bool {
    let mut parts = relative.components().map(|c| c.as_os_str());
    if parts.next().is_none_or(|first| first != ".git") {
        return true;
    }
    let Some(entry) = parts.next().and_then(|p| p.to_str()) else {
        return false;
    };
    if relative.extension().is_some_and(|e| e == "lock") {
        return false;
    }
    matches!(
        entry,
        "HEAD"
            | "index"
            | "refs"
            | "packed-refs"
            | "config"
            | "MERGE_HEAD"
            | "CHERRY_PICK_HEAD"
            | "REVERT_HEAD"
            | "rebase-merge"
            | "rebase-apply"
    )
}

fn relevant(root: &Path, event: &Event) -> bool {
    !matches!(event.kind, EventKind::Access(_))
        && (event.paths.is_empty()
            || event
                .paths
                .iter()
                .any(|p| p.strip_prefix(root).map_or(true, matters)))
}

/// Watches until the returned value is dropped. `on_change` is called for every
/// relevant event; the caller debounces.
pub fn watch(
    root: &Path,
    on_change: impl Fn() + Send + 'static,
) -> notify::Result<RecommendedWatcher> {
    let base = root.to_path_buf();
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<Event>| {
        if event.map_or(true, |e| relevant(&base, &e)) {
            on_change();
        }
    })?;
    watcher.watch(root, RecursiveMode::Recursive)?;
    Ok(watcher)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;
    use std::sync::mpsc;
    use std::time::Duration;

    #[test]
    fn ignores_git_internals_that_change_nothing_visible() {
        assert!(matters(Path::new("src/main.rs")));
        assert!(matters(Path::new(".git/HEAD")));
        assert!(matters(Path::new(".git/refs/heads/main")));
        assert!(!matters(Path::new(".git/objects/ab/cdef")));
        assert!(!matters(Path::new(".git/index.lock")));
        assert!(!matters(Path::new(".git")));
    }

    #[test]
    fn reports_a_new_file() {
        let temp = TempDir::new();
        let root = temp.path().canonicalize().unwrap();
        let (send, receive) = mpsc::channel();
        let _watcher = watch(&root, move || {
            let _ = send.send(());
        })
        .unwrap();
        std::fs::write(root.join("new.txt"), "x").unwrap();
        assert!(receive.recv_timeout(Duration::from_secs(10)).is_ok());
    }
}
