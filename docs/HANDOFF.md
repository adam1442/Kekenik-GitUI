# Handoff

## State: stage 5 (changes and sync) built, not yet tried by a person
Next: **stage 6, commit graph** (History view). See ROADMAP.

## Done in stage 5
- Changes screen: virtualised file list (checkbox = staged, filter, counts, row
  menu and right-click menu: discard, save for later, ignore, editor, file
  manager, copy path, file history).
- Diff: unified/split, lazy highlighting, word diff, block and line
  include/remove/discard, image before/after, too-large and binary notices.
- Commit box: length hint, description, co-authors, amend, Ctrl/Cmd+Enter,
  draft per project.
- Sync button and menu, pull strategy, force-with-lease with confirmation,
  publish branch. Next-step card (`src/app/next-step.ts`).
- Toasts with "How to fix", fix buttons, progress with cancel, undo. Discard
  dialog with safety copy. File watcher and refresh on focus.
- Code: `src/features/{changes,sync}/`, `src/stores/changes.ts`,
  `src/components/toasts.tsx`; Rust `core/src/{watch,open}.rs`.
- Tests: `src/app/changes.test.tsx` (real git), `changes-logic.test.ts`.

## Not done
- Conflict resolver (stage 7). Conflicted files can only be edited outside,
  marked as fixed, or the merge aborted from the toast. No "continue" button for
  a rebase that stopped on a conflict: there is no UI for it yet.
- Restart shows no "operation in progress" banner.
- History, branch actions and the stash list have no UI ("Save for later" can
  be undone from its toast only).
- Recovery points have no list and are never pruned.
- Choosing a preferred editor. Interactive rebase. Apache/GPL licence texts.

## Seen on Windows (CI artifact `windows-screenshot`, 1280×720 window)
Changes screen in dark and light, unified diff with colouring and word marks,
discard dialog, the watcher picking up a new file, and staging plus Ctrl+Enter
commit (`commit.png`). Looking at these found two bugs the tests could not:
missing command permissions (now covered by `src/platform/commands.test.ts`)
and a squashed file list in short windows. **Always look at the pictures after
changing the UI or adding a command.**

## Not verified
- By hand: row and right-click menus, sync menu, split view, line selection,
  image preview, history dialog, narrow window, keyboard use, Persian and other
  right-to-left file content.
- "Open in editor" and "Show in file manager" have never run.
- Real GitHub: sign-in, clone, push and pull with a fine-grained token.
- macOS and Linux windows have not been looked at.

## Behaviour to know
- The CI smoke test drives the app by fixed screen coordinates; a layout change
  can break it (the commit step fails the job, the other pictures only look
  wrong). Synthetic keys have no `event.code`, so it cannot press Ctrl+K.
- Syntax colouring is per line.
- The watcher holds a handle on the project folder; on Windows this may block
  renaming it or ejecting its drive while Kekenik shows it.
- The user's global Git config and Git Credential Manager are not used.
- Rebase swaps "ours" and "theirs"; the conflict UI must label sides for it.
- New projects are untrusted. `init`/`clone` run only in picked folders.
- A failed "Create repository" can leave the new folder behind.
- Publish removes `origin` again when the upload fails.
- Restoring a `files` recovery point does not restore the index. They need a Git
  identity, and do not cover submodule contents.
- Undoing a discard does not delete again files whose deletion was staged.
- Staging part of an untracked file creates it as a non-executable file.

## Working here
- Without Rust: install `rustup --profile minimal` (about a minute), then
  `cargo test -p kekenik-core` and clippy work. `cargo metadata` updates
  `Cargo.lock`.
- **Never `cargo check` the Tauri crate in the sandbox**: it freezes it.
- `KEKENIK_RECORD=/tmp/cmds.jsonl npm test` records every git command line.

## Known limitations
- MinGit is not bundled yet (release stage).
- `npm audit` advisories were not reviewed.
