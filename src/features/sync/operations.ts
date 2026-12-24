/** Fetch, pull, push and publish, with progress that can be stopped. */
import { syncState } from "@/app/sync-state";
import { notify } from "@/components/toasts";
import {
  abort,
  currentRepo,
  errorToast,
  registerFixes,
} from "@/features/changes/operations";
import { fetch, parseProgress, pull, push, type PullMode, type Repo } from "@/git";
import { t } from "@/i18n/en";
import type { RunOptions } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { toast } from "sonner";

const TOAST = "sync-progress";

let controller: AbortController | null = null;

export const cancelSync = () => controller?.abort();

interface Done {
  title: string;
  body?: string;
}

export async function network(
  title: string,
  body: string,
  task: (repo: Repo, options: RunOptions) => Promise<Done | null>,
) {
  const repo = currentRepo();
  if (!repo || useChanges.getState().syncing) return;
  useChanges.setState({ syncing: true });
  controller = new AbortController();
  const { signal } = controller;
  const progress = (percent?: number) =>
    notify(
      {
        kind: "progress",
        title,
        body,
        percent,
        actions: [{ label: t.common.cancel, run: cancelSync }],
      },
      TOAST,
    );
  progress();
  try {
    const done = await task(repo, {
      signal,
      onProgress: (line) => {
        const parsed = parseProgress(line);
        if (parsed) progress(parsed.percent);
      },
    });
    toast.dismiss(TOAST);
    if (done) notify({ kind: "success", ...done });
  } catch (error) {
    toast.dismiss(TOAST);
    if (toPlatformError(error).code !== "cancelled") {
      errorToast(error, () => void network(title, body, task));
    }
  } finally {
    useChanges.setState({ syncing: false });
    await useApp.getState().refresh();
  }
}

const snapshot = () => useApp.getState().repository!;

export function fetchUpdates() {
  const repository = useApp.getState().repository;
  const remote = repository && syncState(repository).remote;
  if (!remote) return Promise.resolve();
  return network(t.sync.fetching(remote), t.sync.fetchingBody, async (repo, options) => {
    await fetch(repo, remote, options);
    return { title: t.errors.fetched(remote) };
  });
}

async function pullInto(repo: Repo, mode: PullMode, options: RunOptions) {
  const { result } = await pull(repo, mode, options);
  if (result === "conflicts") {
    useApp.getState().setView("changes");
    notify({
      kind: "error",
      title: t.sync.conflicts,
      body: t.sync.conflictsBody,
      actions: [{ label: t.gitFixes["abort-operation"], run: () => void abort() }],
    });
  }
  return result;
}

export function pullChanges(mode: PullMode = useSettings.getState().pullMode) {
  const count = useApp.getState().repository?.behind ?? 0;
  return network(t.sync.pulling, t.sync.pullingBody, async (repo, options) => {
    const result = await pullInto(repo, mode, options);
    if (result === "conflicts") return null;
    return {
      title: result === "up-to-date" ? t.sync.upToDate : t.sync.pulled(count),
    };
  });
}

export function pushChanges() {
  const { ahead, upstream, branch } = snapshot();
  return network(t.sync.pushing, t.sync.pushingBody, async (repo, options) => {
    const { published } = await push(repo, options);
    return published || !upstream
      ? { title: t.sync.published(branch ?? ""), body: t.sync.upToDateOnServer }
      : { title: t.sync.pushed(ahead), body: t.sync.upToDateOnServer };
  });
}

/** Download, then upload. */
export function syncBoth() {
  const { ahead, behind } = snapshot();
  return network(t.sync.syncing, t.sync.syncingBody, async (repo, options) => {
    if (
      (await pullInto(repo, useSettings.getState().pullMode, options)) === "conflicts"
    ) {
      return null;
    }
    await push(repo, options);
    return { title: t.sync.synced, body: t.sync.counts(ahead, behind) };
  });
}

/** Replaces the server's commits, only if nobody added any since the last fetch. */
export function forcePush() {
  return network(t.sync.pushing, t.sync.pushingBody, async (repo, options) => {
    await push(repo, { ...options, forceWithLease: true });
    return { title: t.sync.forced, body: t.sync.forcedBody };
  });
}

registerFixes({
  "get-changes": () => void pullChanges(),
  "merge-remote": () => void pullChanges("merge"),
  "rebase-on-remote": () => void pullChanges("rebase"),
  "publish-branch": () => void pushChanges(),
});
