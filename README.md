# Kekenik

A truly portable Git desktop client that a first-time user can succeed with,
with the advanced tools still there when needed. Tauri 2, React, TypeScript.

[English](#english) · [فارسی](#فارسی)

## Screenshots

> **These are design mockups, not screenshots of the running app.** They come
> from the design export in `design/`; names and data in them are invented, and
> the app differs in details.

| | |
|---|---|
| **Changes (dark)** (design mockup)<br>![Design mockup: Changes (dark)](design/kekenik_changes_workspace/screen.png) | **Changes (light)** (design mockup)<br>![Design mockup: Changes (light)](design/kekenik_changes_workspace_light/screen.png) |
| **History** (design mockup)<br>![Design mockup: History](design/kekenik_history_commit_graph/screen.png) | **Branches** (design mockup)<br>![Design mockup: Branches](design/kekenik_branches/screen.png) |
| **Conflict resolver** (design mockup)<br>![Design mockup: Conflict resolver](design/kekenik_merge_conflict_resolver/screen.png) | **Command palette** (design mockup)<br>![Design mockup: Command palette](design/kekenik_command_palette_cmdk/screen.png) |

## English

### What it does
- Clone, open, create and publish projects; sign in with a GitHub token.
- Stage files, blocks or lines, commit, push, pull and fetch.
- Commit graph with search; branches and tags; guided merge conflict resolver.
- Save work for later (stashes), undo through safety copies and the reflog.
- Advanced: tidy commits, reset, cherry-pick, blame, compare, remotes, ignore
  rules, pull requests with checks.
- Command palette (`Ctrl+K`), shortcuts overlay (`F1`), dark and light themes.

### Download and run
Packages are made by the **Release** workflow and appear under
[Releases](https://github.com/adam1442/Kekenik-GitUI/releases) once published
(none has been published yet). Unpack into a folder you can write to and start
Kekenik. Nothing is installed.

| System | Needs | Git |
|---|---|---|
| Windows 10/11 x64 | WebView2 (usually present) | included |
| Linux x64 | AppImage support | install Git 2.35+ |
| macOS | | install Git 2.35+ |

Builds are not code-signed, so SmartScreen or Gatekeeper may warn.

### Your data
Everything the app saves is in `kekenik-data/` beside the program. Move the
folder to move the app; delete it to remove every trace. On macOS the web view
keeps a little data elsewhere; see [docs/PORTABILITY.md](docs/PORTABILITY.md).

### Development
```bash
npm ci
npm run typecheck && npm run lint && npm test && npm run build
npm run tauri dev   # needs Rust and the Tauri 2 system packages
```
Documentation: [architecture](docs/ARCHITECTURE.md), [security](docs/SECURITY.md),
[manual test list](docs/QA.md), [releasing](docs/RELEASING.md) (Persian),
[roadmap](docs/ROADMAP.md).

## فارسی

<div dir="rtl">

کِکِنیک یک برنامهٔ دسکتاپ Git است که کاملاً قابل‌حمل (portable) است. کاربر تازه‌کار
بدون دانستن اصطلاحات Git با آن کار می‌کند و ابزارهای پیشرفته هم در دسترس‌اند.
رابط برنامه فعلاً فقط انگلیسی است.

### امکانات
- دریافت (clone)، باز کردن، ساختن و منتشر کردن پروژه؛ ورود با توکن GitHub.
- انتخاب فایل، بخش یا خط برای commit؛ ارسال و دریافت تغییرات.
- نمودار تاریخچه با جست‌وجو؛ شاخه‌ها و برچسب‌ها؛ حل مرحله‌به‌مرحلهٔ تعارض‌ها.
- کنار گذاشتن کار برای بعد (stash) و بازگرداندن از نسخه‌های ایمنی.
- ابزارهای پیشرفته: مرتب‌سازی commitها، reset، cherry-pick، blame، مقایسه و pull request.
- پالت فرمان (`Ctrl+K`)، فهرست میان‌برها (`F1`)، پوستهٔ تیره و روشن.

### اجرا
بسته‌ها پس از انتشار در بخش Releases قرار می‌گیرند (هنوز نسخه‌ای منتشر نشده است).
بسته را در پوشه‌ای که اجازهٔ نوشتن دارید باز کنید و برنامه را اجرا کنید؛ نصب لازم نیست.
بستهٔ ویندوز Git را همراه خود دارد. در Linux و macOS باید Git نسخهٔ 2.35 یا بالاتر نصب باشد.
چون برنامه امضای دیجیتال ندارد، ممکن است SmartScreen یا Gatekeeper هشدار بدهد.

### داده‌های شما
همهٔ داده‌ها در پوشهٔ `kekenik-data/` کنار برنامه ذخیره می‌شوند.

</div>

MIT licence.
