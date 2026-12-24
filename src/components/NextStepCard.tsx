import { Compass, X } from "lucide-react";
import { useState } from "react";
import {
  fetchUpdates,
  pullChanges,
  pushChanges,
  syncBoth,
} from "@/features/sync/operations";
import { nextStep, type NextStepAction } from "@/app/next-step";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { usePendingConflicts } from "@/stores/repo-state";
import { Button } from "./ui/button";

function run(action: NextStepAction) {
  const app = useApp.getState();
  const changes = (target: "commit" | "files") => {
    app.setView("changes");
    useChanges.getState().focusOn(target);
  };
  const actions: Record<NextStepAction, () => void> = {
    open: () => void app.pickRepository(),
    changes: () => changes("files"),
    commit: () => changes("commit"),
    fetch: () => void fetchUpdates(),
    pull: () => void pullChanges(),
    push: () => void pushChanges(),
    sync: () => void syncBoth(),
    "publish-branch": () => void pushChanges(),
    publish: () => app.showDialog({ kind: "publish" }),
  };
  actions[action]();
}

export function NextStepCard() {
  const info = useApp((s) => s.info);
  const platform = useApp((s) => s.platform);
  const repository = useApp((s) => s.repository);
  const view = useApp((s) => s.view);
  const pending = usePendingConflicts();
  const [dismissed, setDismissed] = useState("");
  const guides = useSettings((s) => s.guides);
  const isDesktop = platform?.system.isDesktop ?? false;
  const step = nextStep({
    gitMissing: isDesktop && info !== null && !info.git.usable,
    canOpen: isDesktop,
    repository,
  });
  // A dismissed card returns as soon as the advice changes.
  const key = step && `${repository?.path}:${step.id}`;
  // The welcome screen already offers this and explains it.
  const onWelcome = step?.id === "open" && view === "changes";
  // History has its own next step in its header; the conflict resolver too.
  const resolving = view === "changes" && pending;
  if (
    !guides ||
    !step ||
    key === dismissed ||
    onWelcome ||
    resolving ||
    view === "history"
  )
    return null;
  return (
    <section className="flex shrink-0 animate-enter items-center gap-3 rounded-md border border-primary/40 bg-surface-low p-3 short:py-2 tiny:py-1">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-secondary-container text-primary">
        <Compass className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-title-md">
          <span className="rounded-full border border-primary/40 bg-secondary-container px-2 text-label-sm leading-5 text-on-secondary-container">
            {t.nextStep.badge}
          </span>
          {step.title}
        </h2>
        <p
          className="text-body-md text-on-surface-variant short:line-clamp-1 tiny:sr-only"
          title={step.body}
        >
          {step.body}
        </p>
      </div>
      {step.action && !(step.action.kind === "changes" && view === "changes") && (
        <Button onClick={() => run(step.action!.kind)}>{step.action.label}</Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.nextStep.dismiss}
        onClick={() => setDismissed(key!)}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </section>
  );
}
