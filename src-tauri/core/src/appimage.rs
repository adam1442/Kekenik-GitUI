//! An AppImage puts its own libraries and tools first in the search paths. The
//! system's git, editor or terminal must not load them.

use std::ffi::{OsStr, OsString};
use std::path::Path;
use std::process::Command;

/// `value` without the entries inside the mounted image.
fn outside(value: &OsStr, appdir: &Path) -> Option<OsString> {
    let kept: Vec<_> = std::env::split_paths(value)
        .filter(|path| !path.as_os_str().is_empty() && !path.starts_with(appdir))
        .collect();
    if kept.is_empty() {
        return None;
    }
    std::env::join_paths(kept).ok()
}

/// No effect unless Kekenik itself runs from an AppImage.
pub fn leave(command: &mut Command) {
    let (Some(appdir), Some(_)) = (std::env::var_os("APPDIR"), std::env::var_os("APPIMAGE")) else {
        return;
    };
    for name in ["LD_LIBRARY_PATH", "PATH", "XDG_DATA_DIRS"] {
        let Some(value) = std::env::var_os(name) else {
            continue;
        };
        match outside(&value, Path::new(&appdir)) {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn drops_only_the_images_own_entries() {
        let appdir = Path::new("/tmp/.mount_K");
        let value = OsStr::new("/tmp/.mount_K/usr/lib:/opt/lib:/tmp/.mount_Kx/lib:");
        assert_eq!(
            outside(value, appdir),
            Some("/opt/lib:/tmp/.mount_Kx/lib".into())
        );
        assert_eq!(outside(OsStr::new("/tmp/.mount_K/lib"), appdir), None);
    }
}
