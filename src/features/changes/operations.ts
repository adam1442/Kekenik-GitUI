/** Every action of the Changes screen that alters the project. */
import { Archive, CircleHelp, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { composeMessage, EMPTY_DRAFT } from "@/app/commit-message";
import { errorCopy } from "@/components/ErrorNotice";
import { notify, type ToastAction } from "@/components/toasts";
import {
  abortOperation,
  commit,
  discard,
  GitError,
  listStashes,
  popStash,
  restoreRecoveryPoint,
  saveStash,
  stage,
  undoAmend,
  undoLastCommit,
  unstage,
  type FileChange,
  type FixAction,
  type Repo,
} from "@/git";
import { t } from "@/i18n/en";
import type { PlatformError } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings, MAX_DRAFTS, type Draft } from "@/stores/settings";

export function currentRepo(): Repo | null {
  const { platform, repository } = useApp.getState();
  return platform && repository
    ? { git: platform.git, files: platform.files, path: repository.path }
    : null;
}

/** Buttons for the fixes this screen can carry out. */
export type FixHandlers = Partial<Record<FixAction, () => void>>;

const fixHandlers: FixHandlers = {
  "set-identity": () => useApp.getState().setView("settings"),
  "sign-in": () => useApp.getState().showScreen("clone"),
  "commit-changes": () => {
    useApp.getState().setView("changes");
    useChanges.getState().focusOn("commit");
  },
  "save-changes": () => void saveForLater(),
  "abort-operation": () => void abort(),
};

/** Lets the sync actions add their own fixes without a circular import. */
export const registerFixes = (handlers: FixHandlers) =>
  Object.assign(fixHandlers, handlers);

export function errorToast(cause: unknown, retry?: () => void) {
  const error: PlatformError = toPlatformError(cause);
  const fixes = cause instanceof GitError ? cause.fixes : [];
  const actions: ToastAction[] = [
    {
      label: t.errors.howToFix,
      icon: CircleHelp,
      run: () => useChanges.getState().show({ kind: "error", error }),
    },
  ];
  for (const fix of fixes) {
    const run = fix === "retry" ? retry : fixHandlers[fix];
    if (run) actions.push({ label: t.gitFixes[fix], run });
  }
  const copy = errorCopy(error.code);
  notify({ kind: "error", title: copy.title, body: copy.fix, actions });
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs actions one after another, reports failures and reads the folder again.
 * Resolves with `undefined` when the action failed.
 */
export function perform<T>(task: (repo: Repo) => Promise<T>): Promise<T | undefined> {
  const repo = currentRepo();
  if (!repo) return Promise.resolve(undefined);
  useChanges.setState((s) => ({ working: s.working + 1 }));
  const result = queue.then(async () => {
    try {
      return await task(repo);
    } catch (error) {
      errorToast(error, () => void perform(task));
      return undefined;
    } finally {
      await useApp.getState().refresh();
      useChanges.setState((s) => ({ working: s.working - 1 }));
    }
  });
  queue = result;
  return result;
}

const bothNames = (changes: FileChange[]) =>
  changes.flatMap((c) => (c.originalPath ? [c.originalPath, c.path] : [c.path]));

export const stageFiles = (changes: FileChange[]) =>
  perform((repo) =>
    stage(
      repo,
      changes.filter((c) => c.unstaged && c.kind !== "conflicted").map((c) => c.path),
    ),
  );

export const unstageFiles = (changes: FileChange[]) =>
  perform((repo) => unstage(repo, bothNames(changes.filter((c) => c.staged))));

/** An undo button for a safety copy of files. */
export function undoFor(repo: Repo, point: Awaited<ReturnType<typeof discard>>) {
  if (!point) return [];
  return [
    {
      label: t.work.undo,
      icon: Undo2,
      run: () => void perform(() => restoreRecoveryPoint(repo, point)),
    },
  ];
}

export const discardFiles = (changes: FileChange[]) =>
  perform(async (repo) => {
    const point = await discard(
      repo,
      changes.map((c) => c.path),
      { includeStaged: true },
    );
    notify({
      kind: "info",
      title: t.work.discarded(changes.length),
      body: t.work.discardedBody,
      actions: undoFor(repo, point),
    });
  });

/** Stashes the given files, or everything. */
export const saveForLater = (changes?: FileChange[]) =>
  perform(async (repo) => {
    const paths = changes && bothNames(changes);
    if (!(await saveStash(repo, { paths }))) return;
    const [saved] = await listStashes(repo);
    notify({
      kind: "info",
      icon: Archive,
      title: changes ? t.work.saved(changes.length) : t.work.savedAll,
      body: t.work.savedBody,
      actions: [
        {
          label: t.work.undo,
          icon: Undo2,
          run: () =>
            void perform(async () => {
              // Positions shift, so look the entry up again.
              const entry = (await listStashes(repo)).find((s) => s.oid === saved!.oid);
              if (!entry) throw new GitError("not-found");
              await popStash(repo, entry.selector);
            }),
        },
      ],
    });
  });

/** Node reports `ENOENT`; Rust puts the system's error number in the text. */
const isMissingFile = (error: unknown) => {
  const { code, detail } = error as { code?: string; detail?: string };
  return code === "ENOENT" || Boolean(detail?.includes("(os error 2)"));
};

const escapeIgnore = (path: string) =>
  path.replace(/[*?[\\]/g, "\\$&").replace(/ $/, "\\ ");

/** Adds a line to `.gitignore` for one file, or for every file of its type. */
export const ignore = (path: string, byExtension = false) =>
  perform(async (repo) => {
    const extension = path.slice(path.lastIndexOf("."));
    const line = byExtension ? `*${escapeIgnore(extension)}` : `/${escapeIgnore(path)}`;
    let text = "";
    try {
      const content = await repo.files.read(repo.path, ".gitignore");
      if (content.text === null) {
        throw new GitError("io", ".gitignore is not a text file");
      }
      text = content.text;
    } catch (error) {
      // Only a missing file may be created; anything else would lose its lines.
      if (!isMissingFile(error)) throw error;
    }
    const newline = text.includes("\r\n") ? "\r\n" : "\n";
    const gap = text && !text.endsWith("\n") ? newline : "";
    await repo.files.write(repo.path, ".gitignore", `${text}${gap}${line}${newline}`);
    toast.success(t.work.ignored(line));
  });

export function saveDraft(path: string, draft: Draft) {
  const drafts = { ...useSettings.getState().drafts };
  delete drafts[path];
  if (draft.summary || draft.description || draft.coauthors) drafts[path] = draft;
  const newest = Object.entries(drafts).slice(-MAX_DRAFTS);
  return useSettings.getState().update({ drafts: Object.fromEntries(newest) });
}

/** Commits what is checked. Resolves `true` on success. */
export async function commitStaged(draft: Draft, amend: boolean): Promise<boolean> {
  const done = await perform(async (repo) => {
    const { oid, recovery } = await commit(repo, composeMessage(draft), { amend });
    await saveDraft(repo.path, EMPTY_DRAFT);
    notify({
      kind: "success",
      title: amend ? t.work.amended : t.work.committed,
      body: draft.summary,
      actions: [
        {
          label: t.work.undo,
          icon: Undo2,
          run: () =>
            void perform(async () => {
              // Only the commit just made may be undone.
              const head = await repo.git.run(repo.path, [
                "rev-parse",
                "--verify",
                "HEAD",
              ]);
              if (head.stdout.trim() !== oid) throw new GitError("not-found");
              if (recovery) await undoAmend(repo, recovery);
              else await undoLastCommit(repo);
              await saveDraft(repo.path, draft);
            }),
        },
      ],
    });
    return true;
  });
  return done === true;
}

export const abort = () =>
  perform(async (repo) => {
    const point = await abortOperation(repo);
    notify({
      kind: "info",
      title: t.work.aborted,
      body: point ? t.work.abortedBody : undefined,
    });
  });
