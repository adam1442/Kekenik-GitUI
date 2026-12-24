# Roadmap

## 1. Foundation
- [x] Scaffold, design export, docs
- [x] Design tokens: dark, light, Match OS, reduced motion, lane colors
- [x] App shell: title bar, switchers, palette, resizable sidebar, empty states
- [x] Platform interfaces (Tauri and in-memory)
- [x] ESLint, Prettier, Vitest
- [ ] CI green on Windows, Linux and macOS
## 2. Portable core
- [ ] Read-only data folder handling, data location display and change
- [ ] Portable Git (bundled or located), Git config and credentials in the data folder
- [ ] Portability of WebView data on macOS; secrets storage
## 3. Git engine
- [ ] Log, diff, show, stash, branch builders and parsers; allowlist extensions
- [ ] Cancellation, timeouts, progress, one-operation-per-repository queue
## 4. Onboarding
- [ ] Sign in, clone, create repository, Git identity, full welcome screen
## 5. Changes and sync
- [ ] Stage, diff viewer, commit, discard with recovery, pull, push, sync menu
## 6. Commit graph
- [ ] History view, graph lanes, commit inspector
## 7. Branches, conflicts, stashes
- [ ] Create, switch, merge, delete; conflict resolver; stashes
## 8. Advanced tools
- [ ] Reset, revert, cherry-pick, rebase, tags, reflog recovery
## 9. Release and updater
- [ ] Portable packages, signing, in-app updater
## 10. QA
- [ ] Manual test passes on all systems, accessibility, performance, RTL check
