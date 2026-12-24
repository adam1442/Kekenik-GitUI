# Portability

All app data lives in `kekenik-data/` beside the program. There is no fallback to
the user profile: if the folder cannot be written, a native dialog explains the
fix and Kekenik exits.

## Where "beside the program" is
| System | Folder |
| --- | --- |
| Windows | the folder of `kekenik.exe` |
| Linux | the folder of the `$APPIMAGE` file, else of the executable |
| macOS | the folder **containing** `Kekenik.app` |

`$APPIMAGE` is ignored when `$APPDIR` shows it was inherited from another
AppImage. macOS App Translocation (quarantined app run from a random read-only
copy) is detected and explained.

## Contents
| Entry | Purpose |
| --- | --- |
| `settings.json`, `repositories.json`, `window.json` | versioned JSON; `.bak` is the previous copy, `.corrupt` a damaged one |
| `gitconfig` | Git name and email used by Kekenik (`GIT_CONFIG_GLOBAL`) |
| `github-token.json` | encrypted token, only if the user chose to save it |
| `editor.txt` | path of the preferred editor, if one was picked |
| `logs/` | `kekenik.log` plus three rotated files, secrets redacted |
| `updates/` | a downloaded update and the note of what to delete after it |
| `tmp/` | `TMPDIR`/`TEMP`/`TMP` of the app and git; emptied at start |
| `webview/` | WebView2 or WebKitGTK profile |
| `cache/`, `share/` | Linux only: `XDG_CACHE_HOME` and `XDG_DATA_HOME` |

`version 0.1.0` data (`repositories.txt`, unversioned settings) is migrated.
Projects stored on the same drive as Kekenik are also remembered relative to it,
so they are found again after the drive letter changes.

## Git
1. `git/` beside the program (the Windows package ships MinGit:
   `git/cmd/git.exe`), then 2. the system Git. Minimum 2.35.

## What can still be written outside the folder
This list comes from how the platforms work; it has not been audited with a file
monitor on a real machine.
- **macOS:** WKWebView ignores the data directory. Expect files under
  `~/Library/WebKit/dev.kekenik.app`, `~/Library/Caches/dev.kekenik.app`, and
  possibly `~/Library/Preferences/dev.kekenik.app.plist` and
  `~/Library/Saved Application State`. Kekenik stores no app state there.
- **Windows:** the system may record the program and picked folders (registry
  dialog history, Prefetch, recent items); WebView2 is a system component with
  its own crash reporting.
- **Linux:** the file dialog (GTK) may write under `~/.config`.
- **SSH** remotes use your `~/.ssh` keys and `known_hosts`.
- Git's **system** configuration of the installed Git is still read.
- Your projects, naturally.

## Moving to another computer
Copy the whole program folder. Projects on the same drive are found again when
the drive letter or mount point changes. A token saved with Windows encryption (DPAPI)
cannot be opened elsewhere: sign in again, or use passphrase mode.
