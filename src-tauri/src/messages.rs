//! Text of the native dialogs, which appear where the web UI (and its
//! `src/i18n/en.ts`) cannot: before the window exists, or where the page must
//! not be able to change the wording.

pub const ERROR_TITLE: &str = "Kekenik cannot start";

pub fn not_writable(data_dir: &str, reason: &str) -> String {
    format!(
        "Kekenik keeps all of its data beside the program, but it cannot write to:\n{data_dir}\n\n\
         How to fix: move Kekenik to a folder you can write to, such as a folder in your \
         Documents or on a USB drive (not Program Files and not a read-only disk), then start \
         it again.\n\nDetails: {reason}"
    )
}

pub const TRANSLOCATED: &str = "macOS is running Kekenik from a temporary read-only copy, so it \
     cannot keep its data beside the app.\n\nHow to fix: in Finder, move Kekenik.app to another \
     folder (for example Applications/Kekenik) using drag and drop, then open it again.";

pub const NO_PROGRAM_FOLDER: &str = "Kekenik could not find the folder it was started from.\n\n\
     How to fix: copy Kekenik to a normal folder and start it from there.";

pub fn window_failed(reason: &str) -> String {
    format!(
        "The window could not be created.\n\nHow to fix: on Windows, install the Microsoft Edge \
         WebView2 Runtime; on Linux, install WebKitGTK 4.1.\n\nDetails: {reason}"
    )
}

pub const WEBVIEW_MISSING: &str = "Kekenik needs the Microsoft Edge WebView2 Runtime, which is \
     not installed on this computer.\n\nHow to fix: download the \"Evergreen Standalone Installer\" \
     (x64) from\nhttps://developer.microsoft.com/microsoft-edge/webview2/\ninstall it, then start \
     Kekenik again.";

pub const TRUST_TITLE: &str = "Trust this project?";
pub const TRUST_CONFIRM: &str = "Trust project";
pub const TRUST_CANCEL: &str = "Keep protection";

pub fn trust_question(path: &str, keys: &[String]) -> String {
    let list = keys.iter().take(12).cloned().collect::<Vec<_>>().join("\n");
    format!(
        "{path}\n\nThis project's own settings can start programs on your computer. Trust it only \
         if you know where it came from.\n\nSettings it would turn on:\n{list}"
    )
}

pub const FOLDER_TITLE: &str = "Trust this folder?";
pub const FOLDER_CONFIRM: &str = "Trust folder";
pub const FOLDER_CANCEL: &str = "Cancel";

pub fn folder_question(path: &str) -> String {
    format!(
        "{path}\n\nThis folder belongs to another user account, so Git refuses to open it. \
         Trust it only if you know who made it."
    )
}
