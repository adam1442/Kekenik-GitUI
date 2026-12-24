//! Portable locations: all app data lives in `kekenik-data/` beside the program.

use std::path::{Path, PathBuf};

pub const DATA_DIR_NAME: &str = "kekenik-data";

/// `appimage` is the `APPIMAGE` variable: inside an AppImage the executable is
/// in a read-only mount, so data belongs beside the image file itself.
pub fn data_dir(executable: &Path, appimage: Option<&Path>) -> Option<PathBuf> {
    let program = appimage.unwrap_or(executable);
    // On macOS "beside the program" means beside the `.app` bundle.
    let bundle = program
        .ancestors()
        .find(|p| p.extension().is_some_and(|e| e == "app"));
    bundle
        .unwrap_or(program)
        .parent()
        .map(|dir| dir.join(DATA_DIR_NAME))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sits_beside_the_executable() {
        assert_eq!(
            data_dir(Path::new("/usb/apps/kekenik"), None),
            Some(PathBuf::from("/usb/apps/kekenik-data"))
        );
    }

    #[test]
    fn sits_beside_the_mac_bundle_and_the_appimage() {
        assert_eq!(
            data_dir(Path::new("/x/Kekenik.app/Contents/MacOS/kekenik"), None),
            Some(PathBuf::from("/x/kekenik-data"))
        );
        assert_eq!(
            data_dir(
                Path::new("/tmp/.mount/usr/bin/kekenik"),
                Some(Path::new("/home/u/Kekenik.AppImage"))
            ),
            Some(PathBuf::from("/home/u/kekenik-data"))
        );
    }
}
