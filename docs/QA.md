# Manual test list (Windows 10)

Agents cannot operate the UI. CI takes pictures of the Windows build (artifact
`windows-screenshot`), but everything below needs a person.

## Screen and scaling
Set 1366×768, then repeat at 100 %, 125 % and 150 %.
- [ ] The window fits the screen and can be moved, maximized and restored.
- [ ] Title bar: nothing overlaps; window buttons are reachable.
- [ ] Changes: file list, diff and **Commit** button are reachable.
- [ ] History, Branches, Stashes, Conflicts, Settings, Advanced: no cut-off
      buttons; long areas scroll.
- [ ] Dialogs (discard, publish, clone, trust) fit and scroll.

## Both themes
- [ ] Islands Dark, Islands Light and Match OS on every screen above; compare
      with `design/`.

## Keyboard only (unplug the mouse)
- [ ] Tab and Shift+Tab reach every control and the focus ring is visible.
- [ ] Open a project, include a file, write a summary, Ctrl+Enter.
- [ ] Ctrl+K palette, F1 shortcuts, Ctrl+1..5 views; Esc closes dialogs.
- [ ] Menu key or Shift+F10 opens the menu of a branch and a commit.
- [ ] Settings: arrow keys change the theme.
- [ ] Narrator reads file status, the selected view and dialog titles.

## Main flows with a real GitHub account
- [ ] Sign in, clone a private repository, edit, commit, push, pull.
- [ ] Create a branch, make a conflict, resolve it, complete the merge.
- [ ] Discard a change, then undo it from the toast and from Time machine.
- [ ] Open a pull request and see its checks.
- [ ] "Open a terminal", "Choose program…", "Open in editor", "Open in browser".

## Portability
- [ ] Copy the folder to a USB stick and another PC: projects and settings stay
      (an encrypted token must be entered again).
- [ ] No `kekenik` folder appears under `%APPDATA%` or `%LOCALAPPDATA%`.
- [ ] Close the app: no `kekenik`, `git` or WebView2 process of it remains.

## Weak laptop
- [ ] Time from double click to a usable window; memory in Task Manager.
- [ ] Open a repository with 20,000+ commits and a diff of thousands of lines;
      scrolling stays smooth.

## Updater
- [ ] Publish two releases (`docs/RELEASING.md`) and update from the first.
