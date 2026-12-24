# Kekenik

A portable, beginner-friendly Git desktop client (Tauri 2, React, TypeScript).

Open, commit, sync, browse history, manage branches, resolve conflicts and use
advanced tools without knowing Git terms. See `docs/ROADMAP.md`.

```bash
npm ci
npm test
npm run tauri dev   # needs Rust and the Tauri 2 system packages
```

Portable packages for Windows, Linux and macOS are published by the **Release**
workflow and update themselves from inside the app; see `docs/RELEASING.md`
(Persian). Everything the app saves lives in `kekenik-data/` beside it. Also see
`docs/PORTABILITY.md` and `docs/SECURITY.md`.

MIT licence.
