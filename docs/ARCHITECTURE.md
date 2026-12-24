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
| `src/app` | theme, next-step logic, palette actions, app tests |
| `src/git` | argument builders, porcelain parsers, workflows, redaction |
| `src/platform` | the only boundary to the outside world |
| `src/i18n/en.ts` | every user-facing string |
| `src/styles` | `tokens.css` (CSS variables) and the Tailwind theme |
| `src-tauri/src/git.rs` | allowlisted git execution |
| `src-tauri/src/paths.rs` | location of `kekenik-data/` |
| `src-tauri/src/store.rs` | settings and recent repositories |
| `src-tauri/src/commands.rs` | everything the webview can call |

## Adding a Git operation
1. Builder in `src/git/args.ts`, parser and workflow beside it, real-git test.
2. Extend `rules` in `src-tauri/src/git.rs` with exact flags and a positional
   validator, plus accept and reject tests.

`git.rs`, `paths.rs` and `store.rs` depend only on `std`, so they can be tested
without the Tauri libraries: `rustc --edition 2021 --test src-tauri/src/git.rs`.

## Trust model
A repository is opened only through the native folder dialog (run from Rust) or
from `repositories.txt`, which only Rust writes. The webview cannot add paths.
Repository-local Git configuration is still honoured by Git (for example a
custom `sshCommand` runs during fetch), so opening a hostile repository carries
the same risk as using it in a terminal.

## Data folder
`kekenik-data/` beside the executable (beside the `.app` or AppImage):
`settings.json`, `repositories.txt`, `webview/`.

## Two web builds
- `npm run build` → `dist/`, one self-contained HTML file (web preview, no Git).
- `npm run build:tauri-web` → `dist-tauri/`, used by the desktop app.
