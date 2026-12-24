/** Recovery: Kekenik's safety copies and Git's reflog. */
import { useState } from "react";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { perform } from "@/features/changes/operations";
import {
  createBranch,
  deleteRecoveryPoint,
  listRecoveryPoints,
  reflog,
  restoreRecoveryPoint,
  snapshotChanges,
  type RecoveryPoint,
} from "@/git";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { openTool } from "@/stores/tools";
import { Field, field, Note, short, Status, useLoad, when } from "./shared";

const words = t.tools.time;

const done = () => notify({ kind: "success", title: words.restored });

export function TimeMachine() {
  const copies = useLoad(listRecoveryPoints, []);
  const moves = useLoad((repo) => reflog(repo, 100), []);
  /** What a new branch is about to be made from. */
  const [naming, setNaming] = useState<RecoveryPoint | string | null>(null);

  const restore = (point: RecoveryPoint) => {
    if (point.kind === "files") {
      askToConfirm({
        title: words.restoreFilesTitle,
        description: words.restoreFilesBody,
        confirm: words.restoreTitle,
        danger: true,
        onConfirm: () =>
          void perform(async (repo) => {
            await snapshotChanges(repo, "before-restore");
            await restoreRecoveryPoint(repo, point);
            done();
          }),
      });
    } else if (point.kind === "stash" || point.kind === "tag") {
      void perform(async (repo) => {
        await restoreRecoveryPoint(repo, point);
        done();
      });
    } else {
      setNaming(point);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label={words.copies}>
        <h2 className="text-headline-md">{words.copies}</h2>
        <p className="text-body-sm text-on-surface-variant">{words.copiesBody}</p>
        <Status state={copies} />
        {copies.data?.length === 0 && <p>{t.tools.none}</p>}
        <ul className="mt-2 flex max-h-80 flex-col gap-2 overflow-y-auto">
          {copies.data?.map((point) => (
            <li
              key={point.ref}
              className="flex items-center gap-2 rounded-sm bg-surface-high px-3 py-2"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span>
                  {words.kinds[point.kind]}: {point.name}
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  {when(point.createdAt)} · {short(point.oid)}
                </span>
              </span>
              <Button onClick={() => restore(point)}>{words.restore}</Button>
              <Button
                variant="ghost"
                onClick={() =>
                  askToConfirm({
                    title: words.removeTitle,
                    description: words.removeBody,
                    confirm: words.remove,
                    danger: true,
                    onConfirm: () =>
                      void perform((repo) => deleteRecoveryPoint(repo, point)).then(
                        copies.reload,
                      ),
                  })
                }
              >
                {words.remove}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={words.reflog}>
        <h2 className="text-headline-md">{words.reflog}</h2>
        <p className="text-body-sm text-on-surface-variant">{words.reflogBody}</p>
        <Status state={moves} />
        <ul className="mt-2 flex max-h-96 flex-col gap-2 overflow-y-auto">
          {moves.data?.map((entry) => (
            <li
              key={entry.selector}
              className="flex items-center gap-2 rounded-sm bg-surface-high px-3 py-2"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate" dir="auto">
                  {entry.message}
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  {short(entry.oid)} · {words.commitMade(when(entry.date))}
                </span>
              </span>
              <Button onClick={() => setNaming(entry.oid)}>{words.branchHere}</Button>
              <Button
                variant="ghost"
                onClick={() => openTool("reset", { revision: entry.oid })}
              >
                {t.tools.cards.reset.label}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      {naming && <Name from={naming} onClose={() => setNaming(null)} />}
    </div>
  );
}

function Name({ from, onClose }: { from: RecoveryPoint | string; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <Dialog title={words.restoreTitle} description={words.restoreBody} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
          void perform(async (repo) => {
            if (typeof from === "string") {
              await createBranch(repo, name.trim(), { start: from, switchTo: false });
            } else {
              await restoreRecoveryPoint(repo, from, name.trim());
            }
            done();
          });
        }}
      >
        <Field label={words.branchName}>
          <input
            autoFocus
            className={field}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Note>{words.restoreBody}</Note>
        <Button type="submit" size="lg" variant="primary" disabled={!name.trim()}>
          {words.restoreTitle}
        </Button>
      </form>
    </Dialog>
  );
}
