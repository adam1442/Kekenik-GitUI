# Handoff

## State: stage 2 (portable core) complete
Next: **stage 3, Git engine** (see ROADMAP).

## Done
- `src-tauri/core` (tested with real git): data root, versioned storage, logs,
  redaction, token vault, git discovery, allowlist, hardening, runner, queue,
  identity, non-UTF-8 escaping.
- Tauri layer: startup dialogs, `window::create`, window state, commands,
  per-command permissions, strict CSP.
- UI: Git setup screen, project protection banner and trust, cancellable fetch
  with progress, Settings cards (GitHub token, identity, data folder).
- CI: all of the above on three systems; Windows smoke test also checks that an
  untrusted project's program does not run and that data files are written.

## Not verified
- By a person: everything visual except the CI screenshot of the Changes view.
- The read-only, translocation and Git-missing dialogs on real machines.
- DPAPI is covered only by the Windows unit test; no fetch from a private GitHub
  repository with a saved token has been tried.
- Which files the OS writes outside the data folder (no file-monitor audit).

## Behaviour to know
- The user's global Git config and Git Credential Manager are not used. Users
  who relied on them must enter a token; proxy, `url.insteadOf` and
  `safe.directory` entries belong in `kekenik-data/gitconfig`.
- Untrusted projects use `ssh -o BatchMode=yes`, ignoring a custom `GIT_SSH`.
  SSH keys that need a passphrase must be loaded in an SSH agent.
- A lost trust flag after moving drives is possible only if the path changed
  outside the relative-path case; the user can trust again.

## Working here
- `cargo test -p kekenik-core` and `cargo clippy -p kekenik-core --target
  x86_64-pc-windows-gnu` work locally (install rustup, minimal profile).
- **Never `cargo check` the Tauri crate in the sandbox**: it froze it for about
  15 minutes. Push early and let CI compile.
- The `windows-screenshot` CI artifact shows the running app. Copy it to a new
  file name before opening it with `read_file`.

## Known limitations
- MinGit is not bundled yet (release stage).
- `add` is allowlisted but has no UI. Commit, pull, push, clone, branch
  switching, history and stashes are not built.
- When allowlisting `diff`, `log`, `show`, read `docs/SECURITY.md` first.
- Token mode and identity UI have no component tests.
- `npm audit` advisories were not reviewed.
