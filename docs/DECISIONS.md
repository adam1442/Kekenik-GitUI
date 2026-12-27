# Decisions

1. **Two Vite configs.** `vite.config.ts` inlines everything for the web preview.
   `vite.tauri.config.ts` emits normal files so the desktop CSP can stay strict.
2. **Window created in Rust** (`create: false`) so the WebView profile can be
   placed in `kekenik-data/webview`. WKWebView on macOS ignores this.
3. **Allowlist per subcommand with exact options**, not a blocklist: Git accepts
   abbreviated long options, which a blocklist misses.
4. **Rust owns the trusted repository list**, separate from settings.
5. **UI components are written by hand** on Radix primitives (no shadcn CLI).
6. **Version pins.** Vite 7.3.7 and Vitest 4.1.12 as required; jsdom 26.1.0
   because newer releases fail on Node 20; Rust 1.100.1 (`rust-toolchain.toml`).
7. **Fetch only** in the sync area until pull and push exist (no dead controls).
8. **Git discovery:** `git/` beside the program first, then the system (2.35+).
9. **CSP:** Tauri's style rewriting is disabled because Radix and Sonner inject
   styles at runtime. Script protection is unchanged.
10. **Last project reopens on start**; a failure is silent because USB drive
    paths change, and the entry stays in the recent list.
11. **Core crate** (`src-tauri/core`) so logic is testable without WebKit.
12. **Data location is not configurable.** The design's "Change location" button
    is not built: a pointer to another place would itself need a place outside
    the folder, or could silently split data. Move the whole folder instead.
13. **Native-dialog strings live in Rust** (`src/messages.rs`): they appear
    before the webview exists, or must not be alterable by it (trust prompt).
14. **Config overrides via `GIT_CONFIG_COUNT`**, not `-c`: keys containing `=`
    stay intact, children inherit them and nothing appears in arguments.
15. **Settings migrations are in TypeScript** (schema owner); Rust migrates its
    own documents.
16. **Token mode "memory" is always offered** and passphrase mode works on all
    systems; there is no OS keychain dependency.
17. **Recovery points are built with plumbing, not `stash push`.** A snapshot is
    a stash-like commit (work tree files, including untracked, with the index as
    parent) under `refs/kekenik/backup/`. `stash push` + `apply` was rejected: it
    rewrites the work tree, and fails with conflicts, before the first commit,
    with intent-to-add entries and on locked files.
18. **Pull is fetch + merge/rebase in TypeScript**, so no `pull` subcommand is
    allowed and every mode shares conflict handling and recovery points.
19. **A small file API** (`RepoFiles`: read, write, operation markers) exists
    because git cannot report conflict-marker content or a paused rebase in a
    machine format.
20. **Submodule status comes from `ls-files` and `status`**, so git never runs
    inside a submodule with uninspected configuration.
21. **GitHub API calls are made by Rust (`ureq`), not the webview.** The token
    can then stay unreadable to the page, and the CSP needs no remote origin.
22. **Drag and drop uses Tauri's native event** (`dragDropEnabled`), the only way
    to get a real path. It disables HTML5 drag and drop inside the webview, so
    later screens (for example rebase ordering) must use pointer events.
23. **`.gitignore` and licence texts are built in** (short licences only), so
    creating a project works offline.
24. **Projects are remembered relative to the program's parent folder, anywhere
    on the same drive.** A relocated project outside that folder keeps trust
    only when nothing but the drive letter changed.
25. **The project switcher is a dialog**, because a menu cannot hold a search box.
26. **The sidebar stays on the Welcome screen** (the design has none), so that
    Settings and the other views remain visible to a first-time user.
27. **The checkboxes are the Git index.** A checked file is staged and a partly
    checked one has staged and unstaged parts, so file, block and line staging
    are one model and other Git tools see the same state.
28. **The sync button replaces the fetch button** and the separate publish
    button; `src/app/sync-state.ts` decides what it does.
29. **Pull defaults to fast-forward only.** When both sides moved, "Sync" stops
    and offers merge or rebase as fixes; the choice can be made permanent.
30. **highlight.js, line by line.** Small, offline and loaded on demand. A
    construct spanning lines (block comment) may be coloured only partly.
31. **The watcher is `notify` in the core crate**; TypeScript debounces. Git
    internals that change nothing visible are filtered out.
32. **Notifications are custom Sonner toasts** to match the design.
33. **Commit drafts live in `settings.json`** (30 projects), keyed by path.

## Commit graph

- **Own lane layout** (`src/git/graph/`), pure and incremental: state plus the
  next page gives rows. Lanes never move sideways (no compaction), so a line can
  be followed by eye and earlier rows never change, except the last one.
- **One SVG per visible row, not a canvas.** Only about 30 rows are mounted; each
  draws the lines from the row above and to the row below, clipped to itself.
  Text, rings and theme tokens need no redraw code. Canvas was not measured;
  reconsider only if scrolling is slow on real hardware.
- **No Web Worker.** Laying out a page of 2,000 commits takes under 35 ms and
  20,000 commits about 0.1–0.2 s in total (Node 20, 2 CPUs; see
  `performance.test.ts`), split over the pages read while scrolling.
- **Paging** is `git log --skip`. The first page is 500, later ones 2,000. When
  refs, HEAD or the presence of changes differ, the loaded range is read again
  (at most 10,000).
- **Main branch** (`main`, `master`, `trunk`, local or remote; otherwise HEAD)
  owns the left column. With a branch filter, that branch does.
- **Colors:** twelve `--lane-N` tokens per theme, at least 4.5:1 against the
  list (tested). The light theme uses darker shades than the design so pill text
  stays readable. A branch name always hashes to the same color.
- **Search** runs one `git log` per kind (message, author, file) plus a hash
  lookup, 200 results each, and shows a list instead of a graph with holes.
  Case is ignored; for file names only for ASCII letters.
- The graph table is `dir="ltr"`: lanes and their connectors are directional.
  Messages use `dir="auto"`. Mirroring it for RTL languages is left for later.

## Branches, conflicts and saved work (stage 7)
- **Choices are applied to the work tree file, not to the index stages.** The
  stages hold normalised text (for example LF with `core.autocrlf`). Replacing
  marker blocks in the file Git wrote keeps line endings, byte order mark and
  non-UTF-8 bytes. Stages 1/2/3 decide which sides exist.
- **Editing in the result box keeps line endings.** A textarea only has `\n`;
  `applyEdit` puts the original terminators back on unchanged lines.
- **A file is written only when marked resolved**, and only if it still has the
  content the choices were made on.
- **"Mine" always means the user's own work.** During a rebase that is Git's
  `theirs`. Names come from `MERGE_HEAD`/`ORIG_HEAD`/the reflog, so no new
  native command was needed.
- **Merge preview uses `git merge-tree --write-tree`** (Git 2.38+). On older Git
  the dialog says that overlaps cannot be predicted. The allowlist requires
  `--write-tree`; it only writes loose objects.
- **Drag to merge uses pointer events.** Tauri's file drop handler disables HTML
  drag and drop on Windows.
- **Tags live in a tab of Branches**; there is no design screen for them.

## Advanced tools (stage 8)
- **Interactive rebase replays with `cherry-pick` on a detached HEAD**, not
  `git rebase -i`. Git runs its sequence editor through a shell and Kekenik
  runs none. The branch moves only after every step worked; a conflict aborts
  everything and changes nothing, so there is no half-finished state to manage.
  Needs a clean work tree and a straight range of at most 100 commits. Hooks of
  a trusted project run for every replayed commit.
- **One action registry** (`src/app/actions.ts`) feeds the palette, keyboard
  shortcuts, the Advanced screen and the shortcuts overlay. Commit actions stay
  in `features/history/menu.ts`, which the palette and inspector share.
- **Shortcuts are ignored while typing**, so Ctrl+S in a message box never
  stashes the work. They match `event.code`, like Ctrl+K.
- **Tidy rows are dragged with pointer events** (see drag to merge above).
- **The preferred editor is picked in a native dialog** and stored by Rust in
  `kekenik-data/editor.txt`; the webview can never name a program to run.
- **Terminal:** Windows uses `cmd /c start` with the full path of PowerShell to
  get a new console, so nothing in the project folder is picked up.
- **No "Change location" for the data folder** (design button removed): the data
  must stay beside the program.
- **Submodules and LFS are read-only** with commands to copy: updating them runs
  code paths (other repositories, filters) the allowlist does not cover.

## Release and updater (stage 9)
- **Own portable updater.** The official Tauri updater
  (v2.tauri.app/plugin/updater, checked for this stage) installs NSIS/MSI on
  Windows, which a portable folder cannot use. It is not a dependency; its
  signing tool and minisign format are used.
- **The manifest is signed too**, so version and notes cannot be forged.
- **Signing happens only in the publish job**; build jobs never see the key.
- **The version is written at release time.** The tag points to a commit holding
  it; `main` is not changed, so the repository keeps a development version.
- **Release notes come from the workflow input** (`src/release-notes.json`),
  replacing the list that was in `en.ts`.
- **A `git/` folder is replaced only if it has `KEKENIK-MINGIT.txt`**, so a
  user's own Git is never deleted.
- **Manual update checks only**; nothing is contacted at start.


## Vite 7.3.8 instead of 7.3.7
7.3.7 is affected by GHSA-p4f5-76q4-ffq7 (critical: code execution through a
network-exposed dev server). 7.3.8 is the patch release; nothing else changes.
jsdom moved to 29.1.1 (tests only) to clear a `parse5` advisory.

## Smaller minimum window
1366×768 at 150 % leaves about 911×464 logical pixels, less than the earlier
minimum of 1024×640. The minimum is now 860×460, the window is maximized when
it does not fit the screen, and the `tiny` CSS variant tightens the layout.

## Windows and Linux only, with the system's git
macOS support was removed, and no package ships git any more: Kekenik uses the
installed one (2.35+). Earlier notes about macOS or MinGit are history. A `git/`
folder left by an older release is ignored and can be deleted.

## The graph is ordered by date
`--date-order` keeps children before parents but interleaves branches that
advanced together. Other log readers keep `--topo-order`.
