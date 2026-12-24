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
