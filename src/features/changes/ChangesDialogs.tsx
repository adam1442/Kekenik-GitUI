import * as Primitive from "@radix-ui/react-dialog";
import { Archive, Info, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorText } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  fileHistory,
  type Commit,
  type FileChange,
  type RepositorySnapshot,
} from "@/git";
import { displayPath } from "@/git/bytes";
import { forcePush } from "@/features/sync/operations";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { currentRepo, discardFiles, saveForLater } from "./operations";
import { useStats } from "./useStats";

const DANGER =
  "border-error bg-error-container text-on-error-container hover:bg-error-container hover:brightness-110";

const close = () => useChanges.getState().show(null);

function DiscardDialog({
  repository,
  changes,
}: {
  repository: RepositorySnapshot;
  changes: FileChange[];
}) {
  const stats = useStats(repository);
  const run = (action: (list: FileChange[]) => void) => () => {
    close();
    action(changes);
  };
  return (
    <Primitive.Root open onOpenChange={(open) => !open && close()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Primitive.Content className="fixed inset-x-0 top-[12vh] z-50 mx-auto flex max-h-[76vh] w-[min(30rem,92vw)] animate-enter flex-col overflow-hidden rounded-md border border-error/60 bg-surface-low shadow-2xl">
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-error-container text-error">
                <TriangleAlert className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <Primitive.Title className="text-headline-md">
                  {t.discard.title}
                </Primitive.Title>
                <Primitive.Description className="text-on-surface-variant">
                  {t.discard.body(changes.length)}
                </Primitive.Description>
              </div>
              <Primitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label={t.common.close}>
                  <X className="size-4" aria-hidden />
                </Button>
              </Primitive.Close>
            </div>
            <div className="rounded-sm border border-outline-variant bg-surface-lowest p-3">
              <p className="pb-1 text-label-md">{t.discard.files}</p>
              <ul className="max-h-40 overflow-y-auto font-mono text-mono-sm">
                {changes.map((change) => {
                  const stat = stats.get(change.path);
                  return (
                    <li key={change.path} className="flex justify-between gap-3 py-1">
                      <span className="truncate">{displayPath(change.path)}</span>
                      <span className="shrink-0">
                        {stat && !stat.binary ? (
                          <>
                            <span className="text-git-added">+{stat.added}</span>{" "}
                            <span className="text-git-deleted">-{stat.deleted}</span>
                          </>
                        ) : (
                          t.changes.status[change.kind]
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="flex gap-3 rounded-sm border border-error/50 bg-error-container p-3 text-body-sm text-on-error-container">
              <Info className="size-4 shrink-0" aria-hidden />
              <p>
                <strong>{t.discard.warningTitle}</strong> {t.discard.warning}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant px-5 py-3">
            {repository.head !== null && (
              <Button size="lg" className="me-auto" onClick={run(saveForLater)}>
                <Archive className="size-4 text-primary" aria-hidden />
                {t.discard.stash}
              </Button>
            )}
            <Button size="lg" variant="ghost" onClick={close}>
              {t.discard.keep}
            </Button>
            <Button size="lg" className={DANGER} onClick={run(discardFiles)}>
              <Trash2 className="size-4" aria-hidden />
              {t.discard.confirm(changes.length)}
            </Button>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

function HistoryDialog({ path }: { path: string }) {
  const [state, setState] = useState<{ commits?: Commit[]; error?: string }>({});
  useEffect(() => {
    void fileHistory(currentRepo()!, path).then(
      (commits) => setState({ commits }),
      (error) => setState({ error: toPlatformError(error).detail }),
    );
  }, [path]);
  return (
    <Dialog title={t.history_file.title} description={displayPath(path)} onClose={close}>
      {state.error && <p role="alert">{state.error}</p>}
      {state.commits?.length === 0 && <p>{t.history_file.empty}</p>}
      <ul className="flex flex-col gap-2 select-text">
        {state.commits?.map((commit) => (
          <li key={commit.oid} className="rounded-sm bg-surface-high px-3 py-2">
            <p className="text-label-lg">{commit.subject}</p>
            <p className="text-body-sm text-on-surface-variant">
              <code className="font-mono">{commit.oid.slice(0, 7)}</code> ·{" "}
              {commit.authorName} · {new Date(commit.authorDate).toLocaleString("en")}
            </p>
          </li>
        ))}
      </ul>
      <Button className="self-end" onClick={close}>
        {t.common.close}
      </Button>
    </Dialog>
  );
}

function Confirm({
  title,
  body,
  action,
  run,
}: {
  title: string;
  body: string;
  action: string;
  run: () => void;
}) {
  return (
    <Dialog title={title} description={body} onClose={close}>
      <div className="flex justify-end gap-2">
        <Button onClick={close}>{t.common.cancel}</Button>
        <Button
          className={DANGER}
          onClick={() => {
            close();
            run();
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  );
}

export function ChangesDialogs() {
  const dialog = useChanges((s) => s.dialog);
  const repository = useApp((s) => s.repository);
  if (!dialog) return null;
  if (dialog.kind === "error") {
    return (
      <Dialog title={t.errors.howToFix} onClose={close}>
        <ErrorText error={dialog.error} />
        <Button className="self-end" onClick={close}>
          {t.common.close}
        </Button>
      </Dialog>
    );
  }
  if (!repository) return null;
  switch (dialog.kind) {
    case "discard":
      return <DiscardDialog repository={repository} changes={dialog.changes} />;
    case "history":
      return <HistoryDialog path={dialog.path} />;
    case "discard-part":
      return (
        <Confirm
          title={t.diff.discardPartTitle}
          body={t.diff.discardPartBody(dialog.lines)}
          action={t.diff.discardLines(dialog.lines)}
          run={dialog.confirm}
        />
      );
    case "force-push":
      return (
        <Confirm
          title={t.sync.forceTitle}
          body={t.sync.forceBody(repository.behind)}
          action={t.sync.forceConfirm}
          run={() => void forcePush()}
        />
      );
  }
}
