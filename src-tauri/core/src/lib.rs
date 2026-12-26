//! Everything in Kekenik's Rust side that does not need Tauri, so it can be
//! built and tested without a webview.

pub mod appimage;
pub mod bytes;
pub mod files;
pub mod git;
pub mod github;
pub mod net;
pub mod logging;
pub mod open;
pub mod paths;
pub mod redact;
pub mod secrets;
pub mod store;
pub mod update;
pub mod watch;

#[cfg(test)]
pub(crate) mod testing {
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// A scratch folder, removed when dropped.
    pub struct TempDir(PathBuf);

    impl TempDir {
        pub fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let path = std::env::temp_dir().join(format!(
                "kekenik-test-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            let _ = std::fs::remove_dir_all(&path);
            std::fs::create_dir_all(&path).expect("temporary folder");
            // macOS reports /private/var for /var.
            #[cfg(unix)]
            let path = path.canonicalize().expect("temporary folder");
            Self(path)
        }

        pub fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}
