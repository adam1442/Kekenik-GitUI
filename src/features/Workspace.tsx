import { FolderGit2 } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { usePendingConflicts, useRepoState } from "@/stores/repo-state";
import { Resolver } from "./conflicts/Resolver";
import { useApp } from "@/stores/app";
import { Branches } from "./branches/Branches";
import { Stashes } from "./stashes/Stashes";
import { Changes } from "./Changes";
import { History } from "./history/History";
import { Settings } from "./Settings";
import { Tools } from "./tools/Tools";
import { Welcome } from "./Welcome";

export function Workspace() {
  const view = useApp((s) => s.view);
  const repository = useApp((s) => s.repository);
  const pending = usePendingConflicts();
  const showChanges = useRepoState((s) => s.showChanges);
  if (view === "settings") return <Settings />;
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
