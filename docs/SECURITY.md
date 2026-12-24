# Security model

## What the webview may do
Only the commands listed in `src-tauri/build.rs` and granted in
`capabilities/default.json` (no `core:default`), under a CSP without remote
origins. It cannot choose folders (native dialog), edit the repository list, or
grant trust without a native confirmation.

## Running git
- No shell. Exact allowlist per subcommand (`core/src/git/allow.rs`); `-c`,
  `--exec`, `--upload-pack`, `--receive-pack` are rejected.
- Only repositories opened in this session.
- `GIT_TERMINAL_PROMPT=0`, empty `GIT_ASKPASS`, `LC_ALL=C`, no credential
  helpers, `protocol.ext.allow=never`, `GIT_OPTIONAL_LOCKS=0` for reads.
- One changing or network operation per repository; timeout; cancel kills the
  process tree; output is bounded.

## Untrusted repositories (`core/src/git/harden.rs`)
Every project starts untrusted. Before each command the local and worktree
config is listed, and keys that can start programs (filters, fsmonitor, merge
drivers, hooks, remote helpers, ssh command and others) are overridden through
`GIT_CONFIG_COUNT`. Submodule working trees are not inspected.

Paths after `--` and on `--stdin-paths` must stay inside the project (`git diff`
and `hash-object` would otherwise read any file). `diff`, `show` and
`stash show` are refused without `--no-ext-diff --no-textconv`. `push` accepts
only a remote name and refspecs without `+`; force is `--force-with-lease` with
an expected commit. `init`/`clone` run only in a folder chosen in a native
dialog. `file_read`/`file_write` stay in the work tree, never `.git`, never
through links (`core/src/files.rs`).

Limits: this is a list of known keys, so a new Git feature needs a new entry.
Git's global and system config are trusted.

## Files shown to other programs and the page
- `file_read_base64` follows the rules of `file_read` (5 MB limit) for image
  previews; `cat-file blob` reads the committed or staged version.
- `file_show` never opens a file with its default handler on Windows or macOS,
  because that would run scripts that came with a project: Windows uses VS Code
  (`Code.exe` beside an absolute `PATH` entry holding `code.cmd`) or Notepad,
  macOS `open -t`, Linux `xdg-open` (a `.desktop` file shows its folder).
- `repo_watch` only reports that something changed, for an opened project.

## GitHub API (`core/src/github.rs`)
The webview has no network access (the CSP is unchanged). `github_api` sends a
fixed list of requests to `https://api.github.com` only: the user, their own and
starred repositories, one repository, and creating one. Redirects are not
followed. Certificates are checked against the system store.

## Programs started for the user
`open_terminal` starts the system terminal in an opened project and types
nothing into it. `editor_pick` stores only a program chosen in a native dialog
(`.exe` on Windows). `open_web` accepts only `https://github.com/` addresses.
Pull requests add three GET routes and one POST (`/repos/{o}/{n}/pulls`, body
limited to title, head, base, body and draft).

## Creating, downloading and dropping folders
A dropped folder comes from the system's drop event, not from the page, and
counts as picked. `folder_create` makes one folder inside a picked one. A clone
needs a destination that does not exist yet; if it fails or is cancelled, Rust
removes exactly that destination (`core/src/git/clone.rs`).

## Updates (`core/src/update.rs`, `src-tauri/src/update.rs`)
- The page can only ask to check, download, cancel and install; it supplies no
  address, path or key. Addresses are fixed to this repository's releases over
  HTTPS, without any token.
- `latest.json` is verified (minisign, key compiled from `src-tauri/updater.pub`)
  before it is parsed, and must name a newer version, so an old signed manifest
  cannot downgrade. Each package is checked for size, SHA-256 and its own
  signature after the download and again before installing.
- Only direct children of the program folder are replaced, never
  `kekenik-data`; zip entries that leave the staging folder are refused. No git
  runs while files are swapped.
- Not protected: someone who holds the private key, or who can already write to
  the program folder.

## GitHub token
Never returned to the webview, never in arguments or URLs. Stored only as DPAPI
data (Windows) or Argon2id (64 MiB, 3 passes) + AES-256-GCM; otherwise memory.
It is sent as an `extraheader` limited to `https://github.com/`, through the
environment, only for network commands. An untrusted repository that sets
`http.*`, `url.*`, a proxy or a push URL does not receive it. Other programs
running as the same user can read a process environment or DPAPI data.

The design text "Stored securely in your system keychain" is replaced by the
wording in Settings: Kekenik does not use an OS keychain.

## Review (stage 10)
Checked: the command allowlist, file path resolution, CSP and capabilities,
rendering of repository text, redaction, the GitHub route list and the updater.
- Repository text is only rendered through React (no HTML injection sinks).
  Bidirectional override and isolate characters are shown as `[U+202E]` in file
  names, diffs, conflict panes and commit subjects.
- Windows drive-relative paths (`C:file`) are refused like absolute paths.
- CI runs `npm audit` and `cargo audit`, checks that nothing is written outside
  `kekenik-data/` and that no process is left after closing.

Accepted limits: `style-src 'unsafe-inline'` (needed by Radix and Sonner);
file access checks and use are not atomic against another program racing the
app; branch and author names are not scanned for hidden direction characters.
