# Handoff

## State: stage 1 (foundation) complete
Next: **stage 2, portable core** (see ROADMAP).

## Done
- Scaffold, design export, docs, design tokens (dark, light, Match OS).
- App shell: custom title bar, repository switcher, branch button (opens the
  Branches view), Fetch button, command palette, resizable sidebar, next-step
  card, error notice with redacted details.
- Working features: open a folder through the native dialog, reopen the last one,
  list changed files and local branches, fetch, theme setting.
- `platform/` interfaces with Tauri and in-memory implementations.
- Rust: allowlisted git runner, portable `kekenik-data/`, recent repositories.
- CI on three systems, Windows executable artifact, Windows smoke test.

## Checking the UI without a browser
The Windows job starts the real executable with a demo repository and uploads
the `windows-screenshot` artifact. Download it through the GitHub API and open
the PNG. It covers only the Changes view in the dark theme at 1280x720.
If `read_file` shows a stale picture, copy the file to a new name.

## Local tools
`rustup` minimal profile installs `cargo` and `rustfmt` for the lockfile and
formatting without compiling Tauri. Std-only modules test with
`rustc --edition 2021 --test src-tauri/src/<git|paths|store>.rs`.

## Known limitations
- If the program folder is read-only, startup fails without a message window.
- Git comes from `PATH`. Its global config and Git Credential Manager (Windows
  Credential Manager) are outside `kekenik-data/`: not fully portable yet.
- WKWebView on macOS keeps its own data outside `kekenik-data/`.
- No timeout or cancel for git commands; a fetch waiting for SSH input may hang.
- Branch switching, commit, pull, push, history, stashes, clone and create are
  not built; their controls are hidden or show an explanatory empty state.
- The history of `design/` had one sample token in a mockup; it was replaced by
  `ghp_EXAMPLE` before the first commit.
- Command palette shortcut hints from the design are not shown (only Ctrl/Cmd+K
  exists).
- `npm audit` reports advisories that were not reviewed.

## Next step
Stage 2: graceful read-only handling, data location, portable Git and
credential storage inside the data folder.
