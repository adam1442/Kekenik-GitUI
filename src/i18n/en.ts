/**
 * Every user-facing string. To add a language, provide an object of type
 * `Messages` and select it here.
 */
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

export const en = {
  appName: "Kekenik",
  views: {
    changes: { label: "Changes", hint: "Your edited files" },
    history: { label: "History", hint: "Past snapshots" },
    branches: { label: "Branches", hint: "Parallel workspaces" },
    stashes: { label: "Stashes", hint: "Shelved for later" },
    settings: { label: "Settings", hint: "Preferences" },
  },
  titleBar: {
    repository: "Switch project folder",
    noRepository: "No project open",
    openFolder: "Open a folder…",
    openFolderHint: "Load a project that Git already tracks",
    recent: "Recent projects",
    branch: "See your branches",
    detached: "No branch (detached)",
    fetch: (remote: string) => `Fetch ${remote}`,
    fetchHint: "Check for updates without changing your files",
    fetching: "Checking…",
    cancel: "Stop checking",
    quickActions: "Quick actions…",
    minimize: "Minimize window",
    maximize: "Maximize window",
    close: "Close window",
    ahead: (n: number) => `${plural(n, "commit")} not yet uploaded`,
    behind: (n: number) => `${plural(n, "commit")} not yet downloaded`,
  },
  sidebar: {
    navigation: "Workspace views",
    guidesTitle: "Beginner guides",
    guidesBody: "Plain-language labels and next-step hints are turned on.",
    resize: "Resize sidebar",
  },
  nextStep: {
    badge: "Suggested next step",
    dismiss: "Hide this suggestion",
    gitMissing: {
      title: "Install Git to get started",
      body: "Kekenik uses the Git program on your computer. Follow the steps below.",
    },
    open: {
      title: "Open your first project",
      body: "Choose a folder that Git already tracks to see its files and branches.",
      action: "Open a folder",
    },
    conflicts: {
      title: (n: number) => `${plural(n, "file")} with conflicting edits`,
      body: "Two sets of edits overlap. Kekenik cannot resolve conflicts yet, so use your editor or Git for now.",
      action: "Show files",
    },
    changes: {
      title: (n: number) => `Review your ${plural(n, "changed file")}`,
      body: "Check which files you edited. Saving a snapshot (commit) is not available in this version yet.",
      action: "Show files",
    },
    behind: {
      title: (n: number) => `${plural(n, "new commit")} on the server`,
      body: "Others uploaded work you do not have. Downloading (pull) is not available in this version yet.",
    },
    ahead: {
      title: (n: number) => `${plural(n, "commit")} only on this computer`,
      body: "Uploading (push) is not available in this version yet.",
    },
    clean: {
      title: "Everything is saved",
      body: "There are no edits waiting. Check the server for new work from others.",
      action: "Check for updates",
    },
    idle: {
      title: "Everything is saved",
      body: "There are no edits waiting. Change a file in your editor and it will show up here.",
    },
  },
  welcome: {
    title: "Welcome to Kekenik",
    subtitle:
      "A calm, visual Git workspace built so you never have to memorize terminal commands.",
    openTitle: "Open a local folder",
    openBody:
      "Pick a project folder already saved on your computer that is tracked by Git to review its files and branches.",
    openHint: "Open: load an existing repository from disk.",
    openAction: "Browse folder",
    desktopOnly:
      "Opening folders works in the Kekenik desktop app, not in a web preview.",
    nextStep: "Next step: open a project folder to get started.",
    stepsTitle: "How Git works in 3 simple steps",
    stepsSubtitle: "Most day-to-day work follows this safe, repeatable loop.",
    steps: [
      {
        name: "Commit",
        where: "On your computer",
        body: "Save a named snapshot of your selected file edits. You can return to any snapshot later.",
      },
      {
        name: "Push",
        where: "To the server",
        body: "Send your snapshots to a server such as GitHub so your work is backed up and shared.",
      },
      {
        name: "Pull",
        where: "From the server",
        body: "Download snapshots from others so your folder is up to date before you start editing.",
      },
    ],
  },
  changes: {
    title: (n: number) => `Changed files (${n})`,
    subtitle: "Files that differ from your last snapshot",
    emptyTitle: "No changes",
    emptyBody: "Your files match the last snapshot.",
    status: {
      added: "Added",
      modified: "Modified",
      deleted: "Deleted",
      renamed: "Renamed",
      untracked: "New",
      conflicted: "Conflict",
    },
    renamedFrom: (path: string) => `Renamed from ${path}`,
    refresh: "Refresh",
    refreshHint: "Read the folder again",
  },
  branches: {
    title: "Branches",
    subtitle: "A branch is a separate line of work. The current one is marked.",
    current: "Current",
    emptyTitle: "No branches yet",
    emptyBody: "A branch appears after the first commit in this project.",
  },
  history: {
    emptyTitle: "History is not available yet",
    emptyBody: "A visual timeline of your snapshots will appear in a later version.",
  },
  stashes: {
    emptyTitle: "Stashes are not available yet",
    emptyBody: "Setting unfinished edits aside will arrive in a later version.",
  },
  gitSetup: {
    missingTitle: "Git is needed",
    missingBody:
      "Kekenik uses a free program called Git to keep track of your files. It was not found.",
    oldTitle: "Your Git is too old",
    oldBody: (found: string, minimum: string) =>
      `Kekenik found ${found}, but needs version ${minimum} or newer.`,
    howTitle: "How to fix",
    windows: [
      "Download Git for Windows from https://git-scm.com/download/win and install it.",
      "No install rights? Unpack MinGit into a folder named git next to Kekenik.",
    ],
    mac: [
      "Open Terminal and run: xcode-select --install",
      "Or, with Homebrew, run: brew install git",
    ],
    linux: ["Install the git package with your system's software manager."],
    retry: "Check again",
    retryHint: "Look for Git again after installing it",
  },
  protection: {
    title: "Some project automation is switched off",
    body: "This project has settings that can run programs on your computer. Kekenik ignores them until you trust it. Trust it only if you know where it came from.",
    show: "Show the settings",
    trust: "Trust this project…",
    trusted: "You trust this project, so its own tools may run.",
    revoke: "Stop trusting",
    title2: "Project protection",
  },
  identity: {
    title: "Git identity",
    body: "Attached to every commit you create so teammates know who wrote the change.",
    name: "Author name",
    email: "Commit email",
    import: (name: string, email: string) => `Use ${name} <${email}> from this computer`,
    saved: "Identity saved",
  },
  account: {
    title: "GitHub access",
    body: "Paste a personal access token so Kekenik can reach your private projects on github.com. It is never stored as plain text.",
    token: "Personal access token",
    storage: "How should Kekenik remember it?",
    modes: {
      dpapi: {
        label: "Encrypted for this Windows account",
        hint: "Kept in Kekenik's data folder. On another PC you need to sign in again.",
      },
      passphrase: {
        label: "Protected by a passphrase",
        hint: "Kept encrypted in Kekenik's data folder. You type the passphrase after each start.",
      },
      memory: {
        label: "Do not save",
        hint: "Kept in memory only and forgotten when Kekenik closes.",
      },
    },
    passphrase: "Passphrase (at least 8 characters)",
    save: "Save token",
    unlock: "Unlock",
    locked: "A saved token is locked. Enter your passphrase to use it.",
    unreadable:
      "The saved sign-in cannot be opened on this computer. Remove it, then paste your token again.",
    active: "A token is ready. It is checked the first time you fetch.",
    remove: "Remove token",
  },
  needsRepository: {
    title: "No project open",
    body: "Open a project folder first.",
  },
  settings: {
    title: "Settings",
    subtitle: "Appearance and information about this copy of Kekenik.",
    autosave: "Changes save automatically",
    themeTitle: "Theme",
    themeBody: "Choose the appearance that feels easiest on your eyes.",
    themes: { dark: "Islands Dark", light: "Islands Light", system: "Match OS" },
    dataTitle: "Data folder location",
    dataBody: "Kekenik keeps all of its data in this folder beside the program.",
    dataPreview: "Nothing is saved in a web preview.",
    dataMove: "To move your data, close Kekenik and move its whole folder.",
    openData: "Open folder",
    bundledGit: "included with Kekenik",
    recovered:
      "Your settings file was damaged. Kekenik kept a copy and restored what it could.",
    aboutTitle: "About Kekenik",
    version: (v: string) => `Version ${v}`,
    gitMissing: "Git was not found on this computer",
  },
  palette: {
    title: "Quick actions",
    placeholder: "Type a command or search actions…",
    empty: "No matching action",
    navigate: "Navigate",
    run: "Run action",
    count: (n: number) => `${plural(n, "action")} available`,
    groups: { project: "Project", view: "Go to", appearance: "Appearance" },
    goTo: (view: string) => `Show ${view}`,
    useTheme: (theme: string) => `Use ${theme} theme`,
    themeHint: "Change how Kekenik looks",
  },
  /** Labels for the "How to fix" actions of `src/git/errors.ts`. */
  gitFixes: {
    "sign-in": "Sign in",
    "set-identity": "Set name and email",
    "get-changes": "Get the latest changes",
    "merge-remote": "Merge the server's changes",
    "rebase-on-remote": "Move my commits on top",
    "resolve-conflicts": "Resolve conflicts",
    "abort-operation": "Abort and go back",
    "save-changes": "Save changes for later",
    "commit-changes": "Commit changes",
    retry: "Try again",
    "force-delete": "Delete anyway",
    "publish-branch": "Publish branch",
    "choose-folder": "Choose another folder",
    "skip-commit": "Skip this commit",
  },
  errors: {
    howToFix: "How to fix",
    details: "Show technical details",
    dismiss: "Dismiss",
    fetched: (remote: string) => `Checked ${remote} for updates`,
    "git-not-found": {
      title: "Git was not found",
      fix: "Install Git from git-scm.com, then restart Kekenik.",
    },
    "not-a-repository": {
      title: "This folder is not a Git project",
      fix: "Choose the folder that contains your project's hidden .git folder.",
    },
    "folder-missing": {
      title: "The project folder is missing",
      fix: "It may have been moved or renamed, or its drive removed. Open it again from its new location.",
    },
    "unsafe-directory": {
      title: "Git does not trust this folder",
      fix: "The folder belongs to another user account, which is common on USB drives. If you trust it, run in a terminal: git config --file <Kekenik data folder>/gitconfig --add safe.directory <project folder>. Settings shows the data folder. (The --global command in the details does not affect Kekenik.)",
    },
    "not-allowed": {
      title: "Kekenik blocked this action",
      fix: "Open the project again. If it keeps happening, please report it.",
    },
    storage: {
      title: "Kekenik could not use its data folder",
      fix: "Move Kekenik to a folder you can write to, then restart it.",
    },
    "timed-out": {
      title: "Git took too long and was stopped",
      fix: "Check your network connection and try again.",
    },
    cancelled: { title: "Stopped", fix: "Start the action again when you are ready." },
    "output-too-large": {
      title: "This result is too large to show",
      fix: "Ignore generated folders in your project (for example in .gitignore), then refresh.",
    },
    "token-invalid": {
      title: "That does not look like a token",
      fix: "Copy the whole token from GitHub: letters, numbers and underscores only.",
    },
    "passphrase-weak": {
      title: "The passphrase is too short",
      fix: "Use at least 8 characters.",
    },
    "passphrase-wrong": {
      title: "Wrong passphrase",
      fix: "Try again, or remove the token and paste it once more.",
    },
    "token-unreadable": {
      title: "The saved sign-in cannot be opened",
      fix: "Remove it and paste your token again.",
    },
    "token-unsupported": {
      title: "This way of saving is not available here",
      fix: "Choose a passphrase, or do not save the token.",
    },
    identity: {
      title: "Git does not know who you are yet",
      fix: "Open Settings and add your name and email, then try again.",
    },
    lock: {
      title: "Another Git action did not finish",
      fix: "Wait a moment and try again. If no other Git program is running, delete the .lock file named in the details.",
    },
    "large-file": {
      title: "A file is too large for the server",
      fix: "Remove the large file from the commit (GitHub allows 100 MB per file), then push again.",
    },
    "stale-lease": {
      title: "The server changed since you last looked",
      fix: "Get the latest changes, check them, then try again. Nothing was overwritten.",
    },
    auth: {
      title: "The server did not accept your sign-in",
      fix: "Check your GitHub token or SSH key, and that your account may access this project.",
    },
    "remote-not-found": {
      title: "The server address does not lead to a project",
      fix: "Check the address of the remote.",
    },
    offline: {
      title: "The server could not be reached",
      fix: "Check your internet connection and the address, then try again.",
    },
    diverged: {
      title: "You and the server both have new commits",
      fix: "Combine them: merge the server's changes, or move your commits on top of them (rebase).",
    },
    "remote-rejected": {
      title: "The server refused the change",
      fix: "The branch may be protected. Push a new branch instead, or ask the project owner.",
    },
    "push-rejected": {
      title: "The server has commits you do not have",
      fix: "Get the latest changes first, then push again.",
    },
    "dirty-tree": {
      title: "Unsaved changes are in the way",
      fix: "Commit your changes or save them for later, then try again.",
    },
    conflicts: {
      title: "Some files have conflicting changes",
      fix: "Resolve each conflicted file and continue, or abort to go back.",
    },
    "empty-commit": {
      title: "There is nothing left to apply",
      fix: "This change is already here. Skip it or abort.",
    },
    "merge-commit": {
      title: "This is a merge commit",
      fix: "Choose which side of the merge to use as the starting point.",
    },
    "not-merged": {
      title: "This branch has work that exists nowhere else",
      fix: "Merge it first, or delete it anyway. Kekenik keeps a recovery point.",
    },
    "unrelated-histories": {
      title: "These two histories share nothing",
      fix: "Check that you picked the right project and branch.",
    },
    "already-exists": {
      title: "That name is already in use",
      fix: "Choose a different name.",
    },
    "nothing-to-commit": {
      title: "There is nothing to commit",
      fix: "Change a file and stage it first.",
    },
    "no-upstream": {
      title: "This branch is not on the server yet",
      fix: "Publish the branch.",
    },
    "invalid-name": {
      title: "That name is not allowed",
      fix: "Avoid spaces and the characters ~ ^ : ? * [ and do not start with a dash or dot.",
    },
    "invalid-url": {
      title: "That address cannot be used",
      fix: "Use an https, ssh or folder address.",
    },
    "not-found": {
      title: "That item no longer exists",
      fix: "Refresh and try again.",
    },
    "empty-message": {
      title: "The commit needs a message",
      fix: "Describe what you changed in a few words.",
    },
    "no-commits": {
      title: "There is no commit yet",
      fix: "Make your first commit, then try again.",
    },
    "no-operation": {
      title: "There is nothing to continue or abort",
      fix: "Refresh to see the current state.",
    },
    "markers-remain": {
      title: "The file still contains conflict markers",
      fix: "Remove the lines starting with <<<<<<<, ======= and >>>>>>>, keeping the text you want.",
    },
    "upstream-gone": {
      title: "The branch no longer exists on the server",
      fix: "Publish your branch again, or switch to another one.",
    },
    detached: {
      title: "You are not on a branch",
      fix: "Switch to a branch, or create one here, then try again.",
    },
    "no-remote": {
      title: "This project is not connected to a server",
      fix: "Add a remote address first.",
    },
    "git-failed": {
      title: "Git could not finish the action",
      fix: "Read the technical details. For server errors, check your connection and that you have access.",
    },
    io: {
      title: "Something went wrong",
      fix: "Try again. If it keeps happening, restart Kekenik.",
    },
  },
};

export type Messages = typeof en;
export const t: Messages = en;
