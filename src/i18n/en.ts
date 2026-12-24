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
      body: "Kekenik uses the Git program on your computer. Install it from git-scm.com, then restart Kekenik.",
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
    aboutTitle: "About Kekenik",
    version: (v: string) => `Version ${v}`,
    git: (v: string) => v,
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
      fix: "The folder belongs to another user account, which is common on USB drives. Run the safe.directory command shown in the technical details.",
    },
    "not-allowed": {
      title: "Kekenik blocked this action",
      fix: "Open the project again. If it keeps happening, please report it.",
    },
    storage: {
      title: "Kekenik could not use its data folder",
      fix: "Move Kekenik to a folder you can write to, then restart it.",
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
