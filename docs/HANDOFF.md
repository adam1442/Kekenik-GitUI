# Handoff

## Latest change (0.0.25)
History: graph labels show only the last part of a branch name; the graph is
never dimmed on hover or selection; the details panel folds to a strip and
back. Wider Quick actions button; Settings sits below Advanced in the sidebar.
Manual check needed (agents cannot see the UI): fold/unfold the details panel,
then resize the window.

## Earlier change (0.0.23)
Graph ordered by date; macOS support removed; system git only (no MinGit).
Sections below are history and may still mention macOS or MinGit.

## State: stage 10 (QA) done as far as CI can check; no release published yet
Next: **a person runs `docs/QA.md` on Windows 10**, adds the signing secrets and
tries two releases. The Release run started on `c8e016e` failed only because
the secrets are not set.

## Done in stage 10
- Small screens: minimum window 860×460, maximized when it does not fit, `tiny`
  variant (height ≤ 620). CI pictures the viewports of 1366×768 at 125 % and
  150 % (`scale-*.png`).
- Accessibility: arrow keys in the theme picker, stronger borders under
  `prefers-contrast`. Token contrast was computed: see "Known limits".
- Security: direction overrides shown in names/diffs/subjects, drive-relative
  paths refused, Vite 7.3.8, `npm audit` + `cargo audit` job.
- Performance: secondary screens load on first use, bundle budget, startup,
  memory and leftover-process checks in CI (`docs/PERFORMANCE.md`).
- `scripts/ci/portability.ps1` fails on anything written outside `kekenik-data/`.
- Settings puts Theme and Account side by side on wide windows.
- Engine journey test, README (English, Persian), manual test list.

### Not done / not verified
- Nothing was operated by hand: keyboard-only use, screen reader, real GitHub
  account, updater, real 125 %/150 % Windows scaling (CI emulates the viewport).
- At small sizes only the Changes screen is pictured.
- No RTL language exists yet; logical properties are used but RTL is untested.

### Known limits
- Contrast below 4.5:1 in a few token pairs from the design: `primary` and
  `error` text on `surface-high`/`highest` (dark, 3.6–4.2).
- At 150 % the commit fields scroll (the Commit button stays visible) and the
  file filter is hidden.

## Done in stage 9
- `.github/workflows/release.yml` (version, notes, prerelease, dry_run) and
  `scripts/release/` (version writer, MinGit fetch with pinned SHA-256,
  licences, packaging, manifest and signing). Guide: `docs/RELEASING.md`.
- Updater: `core/src/update.rs` (+ tests, `examples/verify_release.rs`),
  `src-tauri/src/update.rs`, `src/stores/update.ts`, `AboutCard.tsx`.
- WebView2 check with a native message before any window.
- External programs no longer inherit AppImage library paths
  (`core/src/appimage.rs`).
- A release dry run passed on GitHub: all three packages built, started on the
  runner (data beside the program; Windows used the bundled git), signed with a
  throwaway key and verified.

### Secrets needed
`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (the private
half of `src-tauri/updater.pub`; given to the owner once, never in the repo).

### Not tested (needs a person and published releases)
- A real release run with the real secrets, including tag and publishing.
- Update from one published version to the next on Windows, Linux and macOS
  (download progress, swap, restart, `.old` cleanup). The swap is unit-tested,
  including a running `.exe` and a locked file on Windows.
- The About card's looks in both themes; the WebView2 message; SmartScreen and
  Gatekeeper steps; MinGit for everyday work (clone, push over HTTPS and SSH).
- The AppImage on a newer distribution with its system git.

### Known limits
- No automatic rollback if a new version installs but then fails to start.
- A download cannot resume; updates are checked only on request.
- Linux and macOS packages do not include git.
- GitHub's macOS runners can be slow to start; use "Re-run failed jobs".
- `branches.test.tsx` was timing-flaky on Windows runners (timeouts raised).

## Done in stage 8
- Action registry `src/app/actions.ts`; palette with groups, fuzzy search,
  recently used, key caps and "Destructive" tags; shortcuts (Ctrl+1..5, Ctrl+,,
  Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+S, Ctrl+`, F1) and the overlay.
- Settings: theme, account, identity, preferred editor, pull behaviour, beginner
  guides, trust, data folder (open only), About with release notes.
- Advanced screen `src/features/tools/`: tidy commits (interactive rebase),
  reset, cherry-pick several, Time machine (safety copies and reflog), file
  history and blame, compare, remotes, `.gitignore`, submodules (read-only),
  LFS detection, pull request with checks. Terminal button.
- Engine `src/git/advanced.ts`; GitHub pulls/checks in `src/github/api.ts`;
  Rust commands `open_terminal`, `editor_get/pick/clear`, `open_web`.
- Tests: `git/tests/advanced.test.ts`, `app/tools.test.tsx`.

### Seen on Windows (CI `palette`, `settings`, `advanced`, `tidy`, `time-machine`, `inspect` PNGs)
Dark theme, 1280x720: palette, top of Settings, tool cards, the empty start of
Tidy and Inspect a file, Time machine with reflog rows.

### Not seen or not verified
- Every tool with data chosen (rebase rows and pointer dragging, reset preview,
  blame, compare, remotes, ignore, submodules, LFS, pull request), shortcuts
  overlay, the lower half of Settings, light theme of the new screens.
- "Open a terminal", "Choose program…", opening the chosen editor and "Open in
  browser" have never run.
- Pull requests and checks against real GitHub (tests use a fake transport).
- SSH remotes against a real server and agent. macOS window.

### Known limits
- Tidy: straight ranges of at most 100 commits, clean work tree; a conflicting
  order is refused as a whole. A background refresh during a failing run may
  reset the plan in the list.
- Pull requests are opened in the `origin` repository (no fork-to-upstream).
- Time machine shows commit dates, not the time of each reflog move.
- Safety copies are never pruned.
- Submodules and LFS only explain; commands are run in the terminal.
- A custom editor gets only the file path as its argument.

## Done in stage 7
- Branches screen `src/features/branches/`: local/server list with ahead/behind,
  merged and protected marks, filter, four action cards with diagrams from real
  counts, merge preview (incoming commits, files, predicted conflicts),
  drag-to-merge with confirmation, right-click menu, rename and detach.
- Tags tab: create (with note), upload, delete locally (undo) and on the server.
- Conflict resolver `src/features/conflicts/`: merge, rebase, cherry-pick,
  revert and stash conflicts; per block mine/theirs/both, editable result,
  progress, complete/cancel/skip; delete/modify, binary, large and submodule.
- Saved for later `src/features/stashes/`: name, list, per-file diff, apply and
  keep or remove, delete with undo.
- Engine: `overview.ts`, `conflicts.ts`; `merge-tree` and `--merged=` allowlisted.
- Tests: `git/tests/conflicts.test.ts`, `app/branches.test.tsx` (real git).

### Seen on Windows (CI `branches.png`, `stashes.png`, `conflicts.png`)
Dark theme, 1280x720 window: branch list with cards for the current branch,
saved work with diff, resolver for a one-file merge conflict.

### Not seen or not verified
- Merge, switch and delete cards for another branch, merge and delete dialogs,
  Tags tab, branch menu, drag and drop (tested in jsdom only), rebase resolver,
  delete/modify and binary views, light theme of the new screens.
- Tag upload and server deletion against real GitHub.

### Known limits
- Resolved files of an operation are forgotten by the progress bar after a
  restart. A resolved file cannot be reopened (cancel and merge again).
- Unsaved choices in the resolver are lost when the app closes.
- Submodule conflicts can only be marked as resolved. Large files offer a whole
  side or an external editor.
- On Git older than 2.38 the merge dialog cannot predict conflicts.
- Rebasing onto another branch is only possible through pull with rebase.
- Upstream of a branch cannot be changed from the UI.

## Done in stage 6
- Lane layout `src/git/graph/` (pure, incremental; exact-picture tests including
  octopus, several roots, shallow clone). Choices are in DECISIONS.md.
- History screen `src/features/history/`: branch/tag pills joined to nodes,
  virtualised SVG graph, working-changes row, legend, search (message, author,
  hash, file), branch filter, paging, keyboard (arrows, Page, Home/End, Enter,
  Ctrl+F), right-click menu, palette actions, resizable and scrollable columns.
- Inspector with message, parents, files, diff; branch, revert, cherry-pick,
  tag, reset (explained, recovery point, undo toast), copy hash.
- Measured with 20,000 real commits (5 lanes): first page read and parsed in
  about 130 ms (Linux) / 210 ms (Windows CI), layout 5 ms; later pages of 2,000
  at most 0.26 s / 0.48 s to read and 31 ms / 47 ms to lay out; all layout
  0.16 s. `performance.test.ts` prints these.

### Seen on Windows (CI pictures `history*.png`, `light.png`)
Graph with five lanes, two merges, tag and HEAD ring in dark (1280×720 window
and maximised) and light (window), inspector with diff, right-click menu, lane
dimming.

### Not seen or not verified
- Dialogs (branch, tag, revert, cherry-pick, reset), search results, branch
  filter, column resizing, sideways graph scroll, many lanes, keyboard use,
  smooth scrolling in a large history, Persian commit messages.

### Known limits
- No lane compaction. No octopus picture seen (layout is tested).
- Only the branch and graph columns resize; the inspector width is not saved.
- Scroll position is lost when leaving History.
- Search shows a list; "Show in graph" loads older pages until it finds the commit.
- A stopped revert or cherry-pick can be aborted, not continued (stage 7).
- The graph table is left-to-right even for right-to-left languages.
- Initials appear in the node (design) and in the author column (task).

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
- Apache/GPL licence texts.

## Seen on Windows in stage 5 (CI artifact `windows-screenshot`, 1280×720 window)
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
- Look at CI pictures: get the run's artifact `windows-screenshot` from the API
  with the token. Coordinates in the workflow are real pixels at 1920×1080.
  Typing into the palette picks the first match, so use exact labels.
- The macOS job sometimes stays queued or is "not acquired"; a new push cancels
  the previous run.
- Without Rust: install `rustup --profile minimal` (about a minute), then
  `cargo test -p kekenik-core` and clippy work. `cargo metadata` updates
  `Cargo.lock`.
- **Never `cargo check` the Tauri crate in the sandbox**: it freezes it.
- `KEKENIK_RECORD=/tmp/cmds.jsonl npm test` records every git command line.

## Known limitations
- MinGit is not bundled yet (release stage).
- `npm audit` advisories were not reviewed.

## Title bar branch drop-down
`features/branches/BranchSwitcher.tsx`: filter, local branches, server branches
without a local copy, and "Manage branches". Switching is disabled while a merge
or rebase is paused. Not visually verified; check keyboard use and a long list.
