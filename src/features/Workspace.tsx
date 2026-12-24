import { FolderGit2 } from "lucide-react";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { usePendingConflicts, useRepoState } from "@/stores/repo-state";
import { useApp } from "@/stores/app";
import { lazyView } from "@/app/lazy-view";
import { Changes } from "./Changes";
import { Welcome } from "./Welcome";

// Changes and Welcome are what a start shows; the rest loads on first use.
const Resolver = lazyView(() => import("./conflicts/Resolver").then((m) => m.Resolver));
const Branches = lazyView(() => import("./branches/Branches").then((m) => m.Branches));
const Stashes = lazyView(() => import("./stashes/Stashes").then((m) => m.Stashes));
const History = lazyView(() => import("./history/History").then((m) => m.History));
const Settings = lazyView(() => import("./Settings").then((m) => m.Settings));
const Tools = lazyView(() => import("./tools/Tools").then((m) => m.Tools));

/** Lets tests load every screen up front. */
export const preloadViews = () =>
  Promise.all(
    [Resolver, Branches, Stashes, History, Settings, Tools].map((v) => v.preload()),
  );

export function Workspace() {
  return (
    <Suspense fallback={<div className="island h-full" aria-busy="true" />}>
      <CurrentView />
    </Suspense>
  );
}

function CurrentView() {
  const view = useApp((s) => s.view);
  const repository = useApp((s) => s.repository);
  const pending = usePendingConflicts();
  const restoring = useApp((s) => s.restoring);
  const showChanges = useRepoState((s) => s.showChanges);
  if (view === "settings") return <Settings />;
  if (!repository && restoring) {
    return (
      <div className="island h-full p-6 text-on-surface-variant" role="status">
        {t.restoring}
      </div>
    );
  }
  if (!repository && view === "changes") return <Welcome />;
  if (!repository) {
    return (
      <EmptyState
        icon={FolderGit2}
        title={t.needsRepository.title}
        body={t.needsRepository.body}
      />
    );
  }
  if (view === "changes") {
    if (!pending) return <Changes />;
    if (!showChanges) return <Resolver />;
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <div className="island flex shrink-0 items-center justify-between gap-2 px-3 py-2">
          <p>{t.conflicts.pending}</p>
          <Button
            variant="primary"
            onClick={() => useRepoState.setState({ showChanges: false })}
          >
            {t.conflicts.back}
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <Changes />
        </div>
      </div>
    );
  }
  if (view === "branches") return <Branches />;
  if (view === "history") return <History />;
  if (view === "tools") return <Tools />;
  return <Stashes />;
}
