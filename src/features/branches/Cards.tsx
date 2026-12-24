/** The four things to do with the chosen branch. */
import { CirclePlus, ArrowLeftRight, Merge, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { DANGER_BUTTON, INPUT } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { currentRepo } from "@/features/changes/operations";
import { isValidRefName, type Ref } from "@/git";
import { aheadBehind } from "@/git/sync";
import { isProtectedName, mergeName } from "@/git/overview";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";
import {
  confirmMerge,
  newBranch,
  removeBranch,
  removeRemoteBranch,
  switchTo,
} from "./actions";
import { CreateDiagram, DeleteDiagram, MergeDiagram, SwitchDiagram } from "./Diagrams";

const words = t.branches;

function Card(props: {
  title: string;
  body: string;
  icon: LucideIcon;
  danger?: boolean;
  children?: ReactNode;
}) {
  const { title, body, icon: Icon, danger, children } = props;
  return (
    <section
      aria-label={title}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-md border p-4",
        danger
          ? "border-error/60 bg-error-container/20"
          : "border-outline-variant bg-surface-container",
      )}
    >
      <h3 className="flex items-center justify-between gap-2 text-title-md">
        {title}
        <Icon
          className={cn(
            "size-4.5 shrink-0",
            danger ? "text-git-deleted" : "text-primary",
          )}
          aria-hidden
        />
      </h3>
      <p className="flex-1 text-body-sm text-on-surface-variant">{body}</p>
      {children}
    </section>
  );
}

function useCounts(ref: Ref | undefined, head: string | null | undefined) {
  const [counts, setCounts] = useState<{ key: string; own: number; incoming: number }>();
  const key = `${ref?.fullName}:${ref?.oid}:${head}`;
  useEffect(() => {
    const repo = currentRepo();
    if (!repo || !ref || !head) return;
    let live = true;
    void aheadBehind(repo, "HEAD", ref.fullName).then(
      ({ ahead, behind }) => live && setCounts({ key, own: ahead, incoming: behind }),
      // The next refresh tries again.
      () => undefined,
    );
    return () => void (live = false);
    // `key` covers the branch and both commits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return counts?.key === key ? counts : undefined;
}

export function Cards({ selected, refs }: { selected: Ref; refs: Ref[] }) {
  const repository = useApp((s) => s.repository)!;
  const [name, setName] = useState("");
  const current = repository.branch;
  const here = current ?? words.detached;
  const counts = useCounts(selected, repository.head);
  const isCurrent = selected.type === "branch" && selected.current;
  const remote = selected.type === "remote";
  const exists = repository.branches.includes(name);
  const valid = isValidRefName(name) && !exists;

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    void newBranch(name).then((done) => done && setName(""));
  };

  const remove = () => {
    const unmerged = counts?.incoming ?? 0;
    const lines = [
      remote ? words.delete.remote : words.delete.local,
      unmerged ? words.delete.unmerged(unmerged, here) : "",
      isProtectedName(selected.name.split("/").at(-1)!) ? words.protectedHint : "",
    ];
    askToConfirm({
      title: words.delete.confirmTitle(selected.name),
      description: lines.filter(Boolean).join(" "),
      confirm: words.delete.button(selected.name),
      danger: true,
      onConfirm: () =>
        void (remote
          ? removeRemoteBranch(selected)
          : removeBranch(selected.name, unmerged > 0)),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Card title={words.create.title} body={words.create.body(here)} icon={CirclePlus}>
        <CreateDiagram from={here} name={name || words.create.label} />
        <form onSubmit={create} className="flex gap-2">
          <input
            id="new-branch"
            aria-label={words.create.label}
            placeholder={words.create.placeholder}
            value={name}
            onChange={(e) => setName(e.target.value.trim())}
            dir="ltr"
            className={cn(INPUT, "h-7 font-mono text-mono-md")}
          />
          <Button type="submit" variant="primary" disabled={!valid || !repository.head}>
            {words.create.button}
          </Button>
        </form>
        {name && !valid && (
          <p className="text-body-sm text-git-deleted">
            {exists ? words.create.exists : words.create.invalid}
          </p>
        )}
      </Card>

      <Card
        title={words.switch.title}
        body={isCurrent ? words.switch.here : words.switch.body(selected.name)}
        icon={ArrowLeftRight}
      >
        {!isCurrent && (
          <>
            <SwitchDiagram from={here} to={selected.name} />
            <Button className="w-full" onClick={() => void switchTo(selected)}>
              {words.switch.button(selected.name)}
            </Button>
          </>
        )}
      </Card>

      <Card
        title={words.merge.title}
        body={
          isCurrent || !current
            ? words.merge.same
            : counts && !counts.incoming
              ? words.merge.nothing(current)
              : words.merge.body(selected.name, current)
        }
        icon={Merge}
      >
        {!isCurrent && current && !!counts?.incoming && (
          <>
            <MergeDiagram
              from={selected.name}
              into={current}
              incoming={counts.incoming}
              own={counts.own}
            />
            <Button
              variant="primary"
              className="w-full"
              onClick={() => confirmMerge(mergeName(selected, refs), current)}
            >
              {words.merge.button(current)}
            </Button>
          </>
        )}
      </Card>

      <Card
        title={words.delete.title}
        body={
          isCurrent
            ? words.delete.current
            : [
                remote ? words.delete.remote : words.delete.local,
                counts?.incoming ? words.delete.unmerged(counts.incoming, here) : "",
              ].join(" ")
        }
        icon={Trash2}
        danger
      >
        {!isCurrent && (
          <>
            <DeleteDiagram
              keep={here}
              name={selected.name}
              unmerged={counts?.incoming ?? 0}
            />
            <Button
              className={cn("w-full", DANGER_BUTTON)}
              disabled={!counts && !!repository.head}
              onClick={remove}
            >
              {words.delete.button(selected.name)}
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
