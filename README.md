# Kekenik

A portable, beginner-friendly Git desktop client (Tauri 2, React, TypeScript).

Early development: you can open a repository, see changed files and branches,
and fetch. See `docs/ROADMAP.md`.

```bash
npm ci
npm test
npm run tauri dev   # needs Rust and the Tauri 2 system packages
```

CI builds a Windows executable (`kekenik-windows-x64` artifact). It needs Git
2.35+ (installed, or MinGit unpacked into `git/` beside it) and the WebView2
runtime, and keeps everything in `kekenik-data/` beside itself. See
`docs/PORTABILITY.md` and `docs/SECURITY.md`.
