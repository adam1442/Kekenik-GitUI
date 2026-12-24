# Handoff

## State: stage 4 (onboarding) built, not yet tried by a person
Next: **stage 5, changes and sync UI**. See ROADMAP.

## Done in stage 4
- Welcome (three cards, recent projects, Commit/Push/Pull), first-run name and
  email, folder drop, open with "set up Git here".
- Sign in/out with a token, repository list (All/Yours/Starred, search, paging,
  virtualised), clone by list or address with progress, cancel and cleanup.
- Create repository (README, .gitignore, licence), Publish to GitHub, project
  switcher (search, remove from list), trust prompt, relative paths.
- Code: `src/features/onboarding/`, `src/github/`, `src/app/projects.ts`,
  `src/stores/{github,clone}.ts`, `useApp.screen` / `useApp.dialog`.
- Tests: `src/app/onboarding.test.tsx` (real git, fake GitHub).
- From stage 3: the Git engine (`@/git`). Changes, history, branches beyond a
  list, conflicts and stashes have no UI yet.

## Not done
- Apache/GPL licences (long texts) are not offered.
- "How to fix" buttons for Git errors (`gitFixes`) are still not rendered.
- Publishing is only offered for projects without any remote. A project with a
  remote but an unpublished branch waits for the push UI.
- Interactive rebase; recovery points have no UI and are never pruned.

## Not verified
- Only two screens were looked at: the CI artifact `windows-screenshot` shows
  the first-run Welcome and the signed-out Clone screen on Windows. Dialogs,
  signed-in states, the light theme and narrow sizes were not seen.
- Most new Tauri commands have never run inside the app.
- Real GitHub: sign-in, listing, creating, cloning a private repository and
  pushing with a fine-grained token. Tests fake the API.
- The wording of the token help against GitHub's current pages.
- Cancel and cleanup of a large clone on Windows; folder drop on any system.
- The token over a corporate proxy (`HTTPS_PROXY` only; no system proxy).

## Behaviour to know
- The CI smoke test opens the Clone screen by clicking fixed screen coordinates;
  if the Welcome layout changes, `clone.png` shows Welcome (the job still passes).
- The user's global Git config and Git Credential Manager are not used.
- Rebase swaps "ours" and "theirs"; the conflict UI must label sides for it.
- `init`/`clone` run in a picked, dropped or `folder_create`d folder, then
  `adoptRepository`. New projects are untrusted.
- A failed "Create repository" can leave the new folder behind; the next try
  with the same name reports that it exists.
- Publish removes `origin` again when the upload fails. Retrying reuses the
  GitHub repository if it is still empty and has the chosen visibility.
- Restoring a `files` recovery point rewrites work tree copies; what was staged
  is kept in the point's parent commit but not restored to the index.
- Recovery points of kind `files` need a Git identity.
- Submodule contents are not part of recovery points.
- A multi-commit revert whose current step was committed by hand may be reported
  as a cherry-pick.
- Staging part of an untracked file creates it as a non-executable file.
- Conflict resolution by editing needs the file to be at most 2 MB.

## Working here
- `cargo test -p kekenik-core` and clippy work locally (rustup minimal).
- **Never `cargo check` the Tauri crate in the sandbox**: it freezes it.
- `KEKENIK_RECORD=/tmp/cmds.jsonl npm test` records every git command line the
  tests run.

## Known limitations
- MinGit is not bundled yet (release stage).
- `npm audit` advisories were not reviewed.
