# Roadmap

## 1. Foundation
- [x] Scaffold, design export, docs
- [x] Design tokens: dark, light, Match OS, reduced motion, lane colors
- [x] App shell: title bar, switchers, palette, resizable sidebar, empty states
- [x] Platform interfaces (Tauri and in-memory)
- [x] ESLint, Prettier, Vitest
- [x] CI green on Windows, Linux and macOS
## 2. Portable core
- [x] Data folder per system, blocking screen when read-only, no profile fallback
- [x] Versioned JSON with atomic writes, recovery, migrations; rotating logs; tmp
- [x] Git discovery (`git/` beside the program, then system; 2.35+) and setup screen
- [x] Git identity and config in the data folder; encrypted or in-memory token
- [x] Hardened runner: allowlist, untrusted config, cancel, timeout, queue, progress
- [x] Restrictive capabilities and CSP; portability and security docs
- [ ] Portability and translocation checked by hand on real machines
## 3. Git engine
- [x] Log, diff, show, stash, branch builders and parsers; allowlist extensions
- [x] All workflows, error classifier, recovery points
- [x] Real-git tests on Windows, Linux and macOS
- [x] Cancellation, timeouts, progress, one-operation-per-repository queue
## 4. Onboarding
- [x] Sign in, clone, open, create, publish, Git identity, full welcome screen
- [x] Folder drop, project switcher with search and remove, trust prompt
- [ ] Onboarding checked by hand on Windows with a real GitHub account
## 5. Changes and sync
- [x] Stage files, blocks and lines; unified and split diff; image preview
- [x] Commit (amend, co-authors, saved draft), discard and stash with undo
- [x] Publish branch, fetch, pull, push, force-with-lease, sync menu
- [x] Next-step hints, toasts, file watcher
- [ ] Changes screen checked by hand on Windows 10
## 6. Commit graph
- [x] History view, graph lanes, commit inspector
- [x] Search, branch filter, keyboard, paging; 20,000-commit performance test
- [ ] History checked by hand on Windows 10
## 7. Branches, conflicts, stashes
- [x] Create, switch, merge, delete; conflict resolver; stashes; tags
- [ ] Branches, conflicts and stashes checked by hand on Windows 10
## 8. Palette, settings and advanced tools
- [x] Action registry, command palette, shortcuts overlay
- [x] Settings: editor, pull behaviour, guides, release notes
- [x] Reset, cherry-pick, interactive rebase, Time machine, blame, file history
- [x] Compare, remotes, ignore rules, submodules and LFS guidance, terminal
- [x] GitHub pull requests with checks
- [ ] Stage 8 checked by hand on Windows 10 with a real GitHub account
## 9. Release and updater
- [x] Add MinGit as `git/` to the Windows package
- [x] Portable packages, signing, in-app updater (release dry run green)
- [ ] First real release and an update between two releases checked by hand
## 10. QA
- [x] Security review, audit in CI, portability and leak checks
- [x] Scaled small screens, bundle budget, recorded startup and memory
- [x] README, engine journey test, manual test list (`docs/QA.md`)
- [ ] Manual test passes on all systems (`docs/QA.md`), screen reader, RTL check
