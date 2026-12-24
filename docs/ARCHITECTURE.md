# Architecture

```
React UI (src/features, src/components)
   -> Zustand stores (src/stores)
      -> Git workflows (src/git)  -> GitRunner  \
                                  -> Storage     } src/platform
                                  -> System     /
                                       |-- tauri.ts  -> Rust commands
                                       '-- memory.ts -> tests and web preview
```

| Path | Role |
| --- | --- |
| `src/app` | theme, next-step and sync-button logic, action registry, app tests |
| `src/features/changes` | file list, diff viewer, commit box, dialogs, Git actions |
| `src/features/sync` | sync button, fetch/pull/push with progress |
| `src/github` | GitHub REST calls and parsing, over an injected transport |
| `src/features/onboarding` | sign-in, clone, create, publish, dialogs |
| `src/git` | argument builders, porcelain parsers, workflows, redaction |
| `src/platform` | the only boundary to the outside world |
| `src/i18n/en.ts` | every user-facing string |
| `src/styles` | `tokens.css` (CSS variables) and the Tailwind theme |
| `src-tauri/core/` | Tauri-independent crate: paths, storage, logging, secrets |
| `src-tauri/core/src/git/` | allowlist, hardening, discovery, runner, queue, identity |
| `src-tauri/src/` | startup, window helper, commands (thin layer) |

## Adding a Git operation
1. Builder in `src/git/args.ts`, add it to `src/git/tests/args.test.ts`
   (run `npx vitest run args -u` to update `src-tauri/core/git-commands.json`),
   parser and workflow beside it, real-git test in `src/git/tests/`.
   UI code imports from `@/git`; `Repo` is `{ git, files, path }`.
2. Add a rule in `core/src/git/allow.rs` (exact flags, positional validator,
   `Kind`) with accept and reject tests. Read `docs/SECURITY.md` first.
3. A network subcommand is classified by `Kind::Network`; also add it to the
   `network` check in `commands::git_run`, or it gets no token.

`cargo test -p kekenik-core` (in `src-tauri/`) needs no system libraries.
Do **not** type-check the whole Tauri crate in the agent sandbox: it exhausts the
2 GB of memory and freezes it. CI does that.

## Trust and data
See `docs/SECURITY.md` and `docs/PORTABILITY.md`. Every window must be created
with `window::create`.

## Two web builds
- `npm run build` → `dist/`, one self-contained HTML file (web preview, no Git).
- `npm run build:tauri-web` → `dist-tauri/`, used by the desktop app.

## History

`git log` pages → `src/git/graph/layout.ts` (lanes) → `stores/history.ts` →
`features/history/` (one SVG per visible row). Search is `src/git/search.ts`.

## Branches, conflicts and saved work

| Path | Role |
| --- | --- |
| `src/git/overview.ts` | merged branches, protected names, merge preview |
| `src/git/conflicts.ts` | marker blocks, line-ending-safe edits, side names |
| `src/features/branches/` | list, four action cards, diagrams, tags, menus |
| `src/features/conflicts/` | resolver; replaces Changes while conflicts or an operation are pending |
| `src/features/stashes/` | "Saved for later" |
| `src/stores/repo-state.ts` | paused operation, side names and stashes, reread after every snapshot |
| `src/stores/confirm.ts` | the one confirmation dialog |

## Advanced tools and actions

| Path | Role |
| --- | --- |
| `src/app/actions.ts` | action registry: labels, shortcuts, availability, recent |
| `src/git/advanced.ts` | interactive rebase, compare, LFS detection |
| `src/features/tools/` | the Advanced screen, one file per tool |
| `src/stores/tools.ts` | `openTool(id, target)`, used by menus and the palette |

## Release and update
`.github/workflows/release.yml` builds each system, then signs and publishes in
one job (`scripts/release/`). The app's updater is `kekenik-core::update`
(manifest, verification, staging, swap with rollback; tested without a
webview), the commands in `src-tauri/src/update.rs`, the state in
`src/stores/update.ts` and the card `features/settings/AboutCard.tsx`.
