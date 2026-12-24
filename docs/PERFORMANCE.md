# Performance

Target: a weak laptop (10 GB DDR3).

## Bounds in the code
- Git output is capped (16 MiB stdout, 1 MiB stderr); every command has a timeout.
- File lists, diffs, history and blame are virtualized; history is paged; lines
  longer than 2,000 characters are cut for display.
- One file watcher, replaced when another project is shown.
- Secondary screens and syntax highlighters load on first use.
- CI fails if the startup script exceeds 260 KiB gzipped
  (`scripts/ci/bundle-size.mjs`).

## Numbers
Measured by CI (notices on each run). Hosted runners are not a weak laptop, so
compare runs with each other and measure real hardware by hand (`docs/QA.md`).

Stage 10, `windows-latest`, small demo repository, 2026-12:

| Measure | Value |
|---|---|
| First start (new WebView2 profile), until drawn | 5.8–9.7 s |
| Later start, until drawn | 0.66 s (one sample) |
| Idle memory, app + 6 WebView2 processes | ~121 MB private, ~345 MB working set |
| `kekenik.exe` | 13.5 MB |
| Startup JavaScript | 726 KiB (233 KiB gzip), was 829 KiB (260) |
| All JavaScript | 313 KiB gzip in 28 files |

Not measured: large repositories in the running app (the engine has a
20,000-commit test), memory after long use.
