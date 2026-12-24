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
    switch: "Switch project…",
    switchHint: "Search your recent projects",
    clone: "Clone a repository…",
    cloneHint: "Download a project from GitHub or another server",
    create: "Create a new repository…",
    createHint: "Start a new project with history",
    signIn: "Sign in to GitHub",
    openFolderHint: "Load a project that Git already tracks",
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
      body: "There are no edits waiting. This project is only on this computer; publish it to back it up.",
      action: "Publish to GitHub",
    },
  },
  welcome: {
    title: "Welcome to Kekenik",
    subtitle:
      "A calm, visual Git workspace built so you never have to memorize terminal commands. Choose how you want to start.",
    badge: "Beginner explanations are enabled",
    common: "Most common",
    cloneTitle: "Clone from GitHub",
    cloneBody:
      "Download an existing project from GitHub or another server onto this computer so you can edit and sync it.",
    cloneHint: "Clone: copy a remote repository to your drive.",
    cloneAction: "Sign in & clone",
    openTitle: "Open a local folder",
    openBody:
      "Pick a project folder already saved on your computer that is tracked by Git to review changes and history.",
    openHint:
      "Open: load an existing repository from disk. You can also drop a folder here.",
    openAction: "Browse folder",
    createTitle: "Create a new repository",
    createBody:
      "Start a brand-new project folder with version history enabled from day one so every edit is safe.",
    createHint: "Initialize: turn a folder into a Git project.",
    createAction: "Create repository",
    desktopOnly: "This works in the Kekenik desktop app, not in a web preview.",
    nextStep:
      "Next step: pick one of the three options above to open your first project.",
    noAccount: "No account required for local folders",
    recentTitle: "Recent projects",
    stepsTitle: "How Git works in 3 simple steps",
    stepsSubtitle: "Everything you do in Kekenik follows this safe, repeatable loop.",
    loop: "Commit → Push → Pull",
    steps: [
      {
        name: "Commit",
        where: "On your computer",
        from: "edits",
        to: "snapshot",
        body: "Save a named snapshot of your selected file edits locally. You can always return to any snapshot later.",
      },
      {
        name: "Push",
        where: "To GitHub",
        from: "local",
        to: "GitHub",
        body: "Send your local commits up to GitHub so your work is backed up and your teammates can review it.",
      },
      {
        name: "Pull",
        where: "From GitHub",
        from: "GitHub",
        to: "local",
        body: "Download new commits pushed by others so your local folder stays up to date before you start editing.",
      },
    ],
  },
  firstRun: {
    title: "First, tell Git who you are",
    body: "Every snapshot you save carries a name and email, so you and your team know who made it. Git does not check them and they are not a password. Anyone who receives your project can read them.",
    save: "Save name and email",
  },
  signIn: {
    back: "Welcome",
    backHint: "Go back to the start screen",
    heading: "Sign in to GitHub & Clone",
    connectTitle: "1. Connect GitHub",
    connectBody:
      "Sign in with a personal access token so Kekenik can list, download and publish your repositories.",
    connected: "Connected",
    verify: "Sign in",
    verifyHint: "Checks the token with GitHub",
    refresh: "Verify & refresh repositories",
    signOut: "Sign out",
    signOutHint: "Removes the stored token from this computer",
    show: "Show token",
    hide: "Hide token",
    stored: "Never stored as plain text and only ever sent to GitHub.",
    helpTitle: "How to create a token (1 min)",
    helpUrl: "https://github.com/settings/personal-access-tokens/new",
    copy: "Copy link",
    copied: "Link copied. Paste it into your web browser.",
    steps: [
      "Open this address in your web browser (GitHub → Settings → Developer settings → Fine-grained tokens).",
      "Choose an expiry date and which repositories Kekenik may use. Select only what you need.",
      "Under Repository permissions set Contents to “Read and write”. Add Administration “Read and write” only if you want to publish new repositories, and Account permission Starring “Read” to list starred ones.",
      "Click Generate token, copy the text starting with github_pat_ and paste it above.",
    ],
    revoke: "Tokens let you revoke access anytime without changing your GitHub password.",
  },
  clone: {
    title: "2. Choose a repository to clone",
    body: "Select a project and choose where to save it on your computer.",
    filters: { all: "All", yours: "Yours", starred: "Starred", url: "By address" },
    search: "Search repositories by name or owner…",
    list: "Repositories",
    public: "Public",
    private: "Private",
    loading: "Loading repositories…",
    empty: "No repositories found.",
    more: "Load more",
    retry: "Try again",
    passwordInUrl:
      "Remove the password or token from the address. Sign in on the left instead.",
    signInFirst:
      "Sign in on the left to see your repositories, or use “By address” to clone without an account.",
    url: "Repository address",
    urlHint: "From any server, for example https://example.com/team/project.git",
    saveTo: "Save to folder on your computer",
    noFolder: "No folder chosen yet",
    choose: "Choose folder…",
    folderName: "New folder name",
    start: "Clone",
    startHint: "Download a copy of the project into the new folder",
    cloning: (name: string) => `Cloning ${name}…`,
    starting: "Connecting to the server…",
    cancel: "Cancel",
    cancelled: "Download stopped. The unfinished folder was removed.",
    done: (name: string) => `${name} is on your computer.`,
    open: "Open repository",
    badName: 'Use a folder name without / \\ : * ? " < > | and not starting with a dash.',
  },
  create: {
    title: "Create a new repository",
    body: "Kekenik makes a new folder, turns it into a Git project and saves the first snapshot.",
    name: "Project name",
    where: "Create inside",
    readme: "Add a README file (describes your project)",
    gitignore: ".gitignore (files Git should never save)",
    license: "License (what others may do with your work)",
    none: "None",
    submit: "Create repository",
  },
  init: {
    title: "This folder is not a Git project yet",
    body: "Kekenik can start keeping history for it. Your files stay exactly as they are; only a hidden .git folder is added.",
    confirm: "Set up Git here",
  },
  publish: {
    action: "Publish to GitHub",
    hint: "Create a repository on GitHub and upload this project",
    title: "Publish to GitHub",
    body: "Creates a new repository in your account and uploads the current branch.",
    name: "Repository name",
    description: "Description (optional)",
    private: "Private",
    privateHint: "Only you and people you invite can see it.",
    public: "Public",
    publicHint: "Anyone on the internet can see every file and past snapshot.",
    submit: "Publish",
    working: "Publishing…",
    done: (name: string) => `Published to ${name}`,
    signInFirst: "Sign in to GitHub first, then publish.",
    signIn: "Go to sign in",
    noCommits:
      "This project has no snapshot yet, so there is nothing to upload. The first snapshot includes every file not listed in .gitignore. Check that the folder holds no passwords or keys.",
    snapshot: "Save first snapshot",
    noChanges: "Add a file to this folder first.",
  },
  switcher: {
    title: "Switch project",
    search: "Search your projects…",
    empty: "No matching project",
    remove: (name: string) => `Remove ${name} from this list`,
    removeHint: "Your files stay on disk.",
  },
  drop: { notFolder: "Drop a folder, not a file." },
  trust: {
    title: "Do you know where this project came from?",
    body: "It contains settings that can run programs on your computer. Kekenik has switched them off. Keep it that way unless you or someone you trust made this project.",
    keep: "Keep protection",
    trust: "I know the source — trust it…",
  },
  common: { cancel: "Cancel", close: "Close" },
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
    unlock: "Unlock",
    locked: "A saved token is locked. Enter your passphrase to use it.",
    unreadable:
      "The saved sign-in cannot be opened on this computer. Remove it, then paste your token again.",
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
    "folder-exists": {
      title: "That folder already exists",
      fix: "Choose a different folder name, or open the existing folder.",
    },
    network: {
      title: "GitHub could not be reached",
      fix: "Check your internet connection and try again.",
    },
    "github-token": {
      title: "GitHub did not accept this token",
      fix: "It may be mistyped, expired or revoked. Create a new token and sign in again.",
    },
    "github-forbidden": {
      title: "The token is not allowed to do this",
      fix: "Edit the token on GitHub and add the permission listed in the sign-in help.",
    },
    "github-rate": {
      title: "GitHub asks you to slow down",
      fix: "Wait a few minutes, then try again.",
    },
    "github-exists": {
      title: "You already have a repository with that name",
      fix: "Choose a different name.",
    },
    "github-rejected": {
      title: "GitHub rejected the request",
      fix: "Check the name and try again.",
    },
    "github-unavailable": {
      title: "GitHub did not answer properly",
      fix: "Try again in a moment.",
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
