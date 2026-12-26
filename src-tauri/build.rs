/// Listing the commands makes each one require a permission in `capabilities/`.
const COMMANDS: &[&str] = &[
    "app_info",
    "git_detect",
    "settings_load",
    "settings_save",
    "repo_recent",
    "repo_open",
    "repo_security",
    "repo_trust",
    "folder_trust",
    "folder_pick",
    "repo_adopt",
    "file_read",
    "file_write",
    "repo_state_exists",
    "git_run",
    "git_cancel",
    "identity_load",
    "identity_detect",
    "identity_save",
    "token_status",
    "token_save",
    "token_unlock",
    "token_forget",
    "open_data_folder",
    "folder_create",
    "repo_forget",
    "github_api",
    "drop_listen",
    "file_read_base64",
    "file_show",
    "repo_watch",
    "editor_get",
    "editor_pick",
    "editor_clear",
    "open_terminal",
    "open_web",
    "update_check",
    "update_download",
    "update_cancel",
    "update_install",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("failed to prepare the Tauri build");
}
