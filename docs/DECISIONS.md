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
8. **System Git** from `PATH` for now; bundling a portable Git is decided in the
   portable core stage.
9. **CSP:** Tauri's style rewriting is disabled because Radix and Sonner inject
   styles at runtime. Script protection is unchanged.
10. **Last project reopens on start**; a failure is silent because USB drive
    paths change, and the entry stays in the recent list.
