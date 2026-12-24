# Kekenik — agent guide

Kekenik is a truly portable, beginner-friendly but full-power Git desktop GUI
(TypeScript, React, Vite, Tauri 2). Agents work one after another on this
repository. **The repository is the only handover.**

Report to the user in Persian. Code, comments, commits and docs are in English.
Never write access tokens or secrets into files, commits, remote URLs, logs,
workflows or docs. Check `git diff --cached` for `ghp_` before every commit.

## Start of every session
1. Read this file, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`.
2. Check the latest CI run. Fix a red build before adding features.
3. Compare the task with the code; skip what is done, continue what is not.

## Fixed architecture (changes need a reason in docs/DECISIONS.md)
- Tauri 2 + React + TypeScript `strict` + Vite 7.3.7. Tests: Vitest 4.1.12.
  Verify other versions with `npm view`, pin exact versions, commit
  `package-lock.json` and `src-tauri/Cargo.lock`.
- UI: Tailwind CSS, shadcn-style components on Radix, Sonner, cmdk,
  lucide-react. State: Zustand. Long lists: TanStack Virtual.
- **All Git logic lives in TypeScript** (`src/git/`): argument builders, parsers,
  workflows, all taking an injected `GitRunner`. In the app the runner calls
  Rust; in tests it spawns real `git` on temporary repositories.
- Rust (`src-tauri/`) is a thin, safe layer: run git, files, portable paths,
  secrets, updater. No shell. Arguments are an array. An allowlist of
  subcommands; dangerous options (`--upload-pack`, `--receive-pack`, `--exec`,
  arbitrary `-c`) are rejected; git runs only in repositories the user opened.
  Paths follow `--`.
- **Portability:** all app data lives in `kekenik-data/` beside the program.
  Never use localStorage, sessionStorage, IndexedDB, AppData or `~/.config`.
- Every user-facing string is in `src/i18n/en.ts`. Use logical CSS properties.
- Offline: no CDN or font requests. Inter and JetBrains Mono via `@fontsource`.

## Product rules
Simple on the surface, powerful underneath. A first-time user must succeed
without knowing Git terms.
- Every action: plain label plus a one-line explanation. Always show the
  suggested next step.
- Common actions visible; advanced ones in context menus, the command palette
  and an "Advanced" section.
- Destructive actions: explain what will be lost, confirm, create a recovery
  point where Git allows it.
- Errors: human explanation, "How to fix", expandable raw output (redacted).
- No fake data, dead buttons or TODO stubs presented as working. Hide unbuilt
  controls.

## Design is the source of truth
`design/` holds the Stitch export: `kekenik_design_system.md` and per screen
`code.html` + `screen.png`. Open both before building a screen. Match layout,
spacing, colors and copy. Convert to clean React; no CDN scripts or Material
Symbols. The `components/` folder named in the md does not exist. Use the md
token values (JetBrains Islands blue, despite `violet`/`cyan` key names).

## Done and handover
- `npm run typecheck && npm run lint && npm test && npm run build` pass.
- Small Conventional Commits; push after each milestone; never force-push.
- Wait for CI after pushing and fix failures.
- Do not run a local `tauri build`; Rust is compiled in GitHub Actions.
- Agents cannot see the UI: never claim visual verification; list manual checks.
- Near the end of a session stop adding features, update `docs/HANDOFF.md` and
  `docs/ROADMAP.md`, commit and push.
