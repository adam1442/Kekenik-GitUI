import { Activity, Archive, FolderGit2 } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { Branches } from "./Branches";
import { Changes } from "./Changes";
import { Settings } from "./Settings";
import { Welcome } from "./Welcome";

export function Workspace() {
  const view = useApp((s) => s.view);
  const repository = useApp((s) => s.repository);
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
  if (view === "changes") return <Changes />;
  if (view === "branches") return <Branches />;
  if (view === "history") {
    return (
      <EmptyState
        icon={Activity}
        title={t.history.emptyTitle}
        body={t.history.emptyBody}
      />
    );
  }
  return (
    <EmptyState icon={Archive} title={t.stashes.emptyTitle} body={t.stashes.emptyBody} />
  );
}
