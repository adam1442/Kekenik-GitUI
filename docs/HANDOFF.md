# Handoff

## State: stage 3 (Git engine) complete
Next: **stage 4, onboarding**, then stage 5 (changes and sync UI). See ROADMAP.

## Done
- `src/git/` (import from `@/git`): init, clone with progress, open, status,
  stage/unstage/discard (file, hunk, line), commit, amend, undo, diffs, paged
  log, blame, file history, reflog, branches, fetch/pull/push, remotes, tags,
  merge and conflicts, continue/abort/skip, rebase, cherry-pick, revert, reset,
  stash, submodule status, error classifier, recovery points.
- Real-git tests in `src/git/tests/`, run by CI on Linux, Windows and macOS.
- Rust: allowlist for all engine commands (checked against
  `core/git-commands.json`), path confinement, `core/src/files.rs`, commands
  `folder_pick`, `repo_adopt`, `file_read`, `file_write`, `repo_state_exists`.
- Error copy for every code in `en.ts` (`errors`, `gitFixes`).

## Not done
- No new screens. The UI still only shows status and fetch; the engine is not
  wired to it. Fix-action buttons are not rendered yet.
- Interactive rebase (reorder, squash, edit).
- Recovery points have no UI and are never pruned.

## Not verified
- The new Tauri commands compile in CI but no UI calls them, so they have never
  run inside the app. Exercise them when wiring stage 4 and 5.
- No push or clone against a real GitHub repository with a saved token, or over
  SSH. Tests use local bare repositories.
- Visuals and the items from stage 2 (dialogs, portability on real machines).

## Behaviour to know
- The user's global Git config and Git Credential Manager are not used.
- Rebase swaps "ours" and "theirs"; the conflict UI must label sides for it.
- After `clone`/`init`: `system.pickFolder()` -> engine call with that folder as
  the runner path -> `system.adoptRepository(folder, name | null)`. New projects
  are untrusted.
- Restoring a `files` recovery point rewrites the work tree copies; what was
  staged is kept in the point's parent commit but not restored to the index.
- Recovery points of kind `files` need a Git identity (`commit-tree`). Without
  one, discard fails with `identity` and changes nothing.
- Submodule contents are not part of recovery points.
- A multi-commit revert whose current step was committed by hand may be reported
  as a cherry-pick.
- Staging part of an untracked file creates it as a non-executable file.
- Conflict resolution by editing needs the file to be at most 2 MB.

## Working here
- `cargo test -p kekenik-core` and clippy work locally (rustup minimal).
- **Never `cargo check` the Tauri crate in the sandbox**: it freezes it.
- `KEKENIK_RECORD=/tmp/cmds.jsonl npm test` records every git command line the
  tests run.

## Known limitations
- MinGit is not bundled yet (release stage).
- Token mode and identity UI have no component tests.
- `npm audit` advisories were not reviewed.
