<div dir="rtl">

# انتشار نسخهٔ جدید Kekenik

## ۱) یک بار برای همیشه: کلید امضا
به‌روزرسان داخل برنامه فقط فایلی را نصب می‌کند که با کلید خصوصی شما امضا شده باشد.
کلید عمومی در `src-tauri/updater.pub` داخل مخزن است و در خود برنامه کامپایل می‌شود.

در GitHub به مسیر **Settings → Secrets and variables → Actions → New repository secret** بروید و دو Secret بسازید:

| نام | مقدار |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | متن کامل فایل کلید خصوصی (یک خط طولانی) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | گذرواژهٔ همان کلید |

- کلید و گذرواژه را جای امنی (مثلاً مدیر گذرواژه) هم نگه دارید. هرگز آن‌ها را commit نکنید.
- اگر کلید **گم شود**، نسخه‌های نصب‌شده دیگر به‌روزرسانی را نمی‌پذیرند و کاربران باید دستی دانلود کنند.
- اگر کلید **لو برود** یا بخواهید عوضش کنید:

</div>

```bash
npx tauri signer generate -w ~/kekenik.key      # outside the repository
cp ~/kekenik.key.pub src-tauri/updater.pub      # commit only this file
```

<div dir="rtl">

سپس هر دو Secret را عوض کنید. نسخه‌هایی که کلید قبلی را دارند باید یک بار دستی به‌روز شوند.

## ۲) انتشار
1. **Actions → Release → Run workflow** (شاخهٔ `main`).
2. `version`: شمارهٔ semver مثل `0.2.0` (بدون `v`). تگ تکراری رد می‌شود.
3. `notes`: یادداشت انتشار؛ خط‌ها را با `|` جدا کنید. همین متن در برنامه نمایش داده می‌شود.
4. `prerelease`: نسخهٔ آزمایشی؛ به‌روزرسان آن را پیشنهاد **نمی‌دهد**. نسخه‌ای مثل `1.0.0-beta.1` همیشه پیش‌انتشار حساب می‌شود.
5. `dry_run`: همه‌چیز ساخته و با یک کلید موقت بررسی می‌شود ولی چیزی منتشر نمی‌شود و Secret لازم نیست. فایل‌ها در Artifacts همان اجرا هستند.

ترتیب کار: بررسی نسخه و کلید → آزمون و ساخت روی Windows، Ubuntu 22.04 و macOS → فقط اگر هر سه موفق باشند، امضا، ساخت تگ `v<version>` و انتشار Release.
تگ روی یک commit جدا قرار می‌گیرد که شمارهٔ نسخه در آن نوشته شده؛ شاخهٔ `main` تغییر نمی‌کند.

## ۳) فایل‌های هر انتشار
| فایل | توضیح |
| --- | --- |
| `Kekenik-<v>-windows-x64-portable.zip` | پوشهٔ `Kekenik` شامل `Kekenik.exe`، پوشهٔ `git` (MinGit رسمی) و `licenses`. بدون نصب‌کننده |
| `Kekenik-<v>-linux-x64.AppImage` | ساخته‌شده روی Ubuntu 22.04. به Git نصب‌شدهٔ سیستم (۲٫۳۵ به بالا) نیاز دارد |
| `Kekenik-<v>-macos-universal.zip` | `Kekenik.app` برای Intel و Apple Silicon، امضای ad-hoc. به Git سیستم نیاز دارد |
| `SHA256SUMS` | جمع‌کنترلی همهٔ فایل‌ها |
| `latest.json` و `latest.json.sig` | فهرست امضاشده‌ای که به‌روزرسان می‌خواند |

برای به‌روزکردن MinGit، مقادیر `scripts/release/mingit.json` را از صفحهٔ رسمی Git for Windows (نسخه، نشانی و SHA-256) عوض کنید.

## ۴) بازکردن نسخه‌های امضانشده
بهتر است ابتدا جمع‌کنترلی را بررسی کنید: در PowerShell `Get-FileHash .\<file>` و در Linux/macOS `sha256sum -c SHA256SUMS --ignore-missing` (در macOS: `shasum -a 256 <file>`).

### Windows 10/11
- فایل zip را در پوشه‌ای که اجازهٔ نوشتن دارید باز کنید (نه `Program Files`).
- برای اینکه هشدارها تکرار نشود، پیش از باز کردن zip: راست‌کلیک → Properties → تیک **Unblock**.
- اگر SmartScreen پیام «Windows protected your PC» داد: **More info → Run anyway**.
- اگر برنامه گفت WebView2 نصب نیست، «Evergreen Standalone Installer» را از
  <https://developer.microsoft.com/microsoft-edge/webview2/> نصب کنید.

### macOS
- zip را باز کنید و `Kekenik.app` را با **Finder** به پوشه‌ای از خودتان بکشید (مثلاً `Applications/Kekenik`). داده‌ها کنار app در `kekenik-data` ذخیره می‌شوند.
- بار اول Gatekeeper آن را می‌بندد: **System Settings → Privacy & Security → Open Anyway** (در نسخه‌های قدیمی‌تر: راست‌کلیک → Open).
- یا در Terminal ویژگی قرنطینه را بردارید:

</div>

```bash
xattr -dr com.apple.quarantine /path/to/Kekenik.app
```

<div dir="rtl">

### Linux

</div>

```bash
chmod +x Kekenik-*.AppImage
./Kekenik-*.AppImage
# FUSE 2 is needed: Ubuntu 22.04: sudo apt install libfuse2   (24.04: libfuse2t64)
# Without FUSE:
./Kekenik-*.AppImage --appimage-extract-and-run
```

<div dir="rtl">

## ۵) به‌روزرسانی داخل برنامه
**Settings → About Kekenik → Check for updates → Download update → Restart to update.**

- فقط آخرین Release غیرآزمایشی مخزن `adam1442/Kekenik-GitUI` خوانده می‌شود.
- فایل در `kekenik-data/updates` دانلود و پیش از نصب، اندازه، SHA-256 و امضای minisign آن بررسی می‌شود.
- Windows: فایل‌های قبلی به `.old` تغییر نام می‌یابند، فایل‌های جدید جای آن‌ها می‌نشینند، برنامه دوباره اجرا و `.old`ها پاک می‌شوند. پوشهٔ `git` فقط اگر همان MinGit همراه Kekenik باشد عوض می‌شود.
- Linux: فایل AppImage به‌صورت اتمی جایگزین می‌شود. macOS: کل `Kekenik.app` جایگزین می‌شود.
- اگر جایگزینی شکست بخورد، نسخهٔ قبلی برمی‌گردد. به `kekenik-data` هرگز دست نمی‌خورد.
- اگر نسخهٔ جدید اجرا شود ولی بعداً خراب باشد، بازگشت خودکار وجود ندارد: نسخهٔ قبلی را از صفحهٔ Releases دانلود کنید (داده‌ها می‌مانند).

چرا از به‌روزرسان رسمی Tauri استفاده نشد؟ آن ابزار در Windows نصب‌کنندهٔ NSIS/MSI اجرا می‌کند و برای بستهٔ قابل‌حمل مناسب نیست.

</div>
