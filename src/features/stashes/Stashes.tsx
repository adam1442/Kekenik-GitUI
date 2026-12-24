/** "Saved for later": Git stashes in plain words. */
import { Archive, Compass, Undo2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { create } from "zustand";
import { DANGER_BUTTON, INPUT } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { DiffView } from "@/features/changes/DiffView";
import { currentRepo, errorToast, perform } from "@/features/changes/operations";
import { relativeTime } from "@/features/history/format";
import {
  applyStash,
  dropStash,
  GitError,
  listStashes,
  restoreRecoveryPoint,
  saveStash,
  stashDiff,
  type FileDiff,
  type RecoveryPoint,
  type Repo,
  type Stash,
} from "@/git";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { useRepoState } from "@/stores/repo-state";
import { cn } from "@/utils/cn";

const words = t.stashes;

/** Git writes `On main: note` or `WIP on main: abc123 subject`. */
export function describeStash(message: string) {
  const match = /^(?:WIP on|On) ([^:]+): (.*)$/s.exec(message);
  return match ? { branch: match[1]!, name: match[2]! } : { branch: "", name: message };
}

/** Diffs never change for a given entry, so they are read once. */
const useDiffs = create<Record<string, FileDiff[]>>()(() => ({}));

/** Positions shift when entries are added or removed, so look it up again. */
async function selectorOf(repo: Repo, oid: string) {
  const entry = (await listStashes(repo)).find((s) => s.oid === oid);
  if (!entry) throw new GitError("not-found");
  return entry.selector;
}

const undoDrop = (repo: Repo, point: RecoveryPoint, name: string) => [
  {
    label: t.work.undo,
    icon: Undo2,
    // The message is what the entry is listed under.
    run: () => void perform(() => restoreRecoveryPoint(repo, { ...point, name })),
  },
];

const apply = (stash: Stash, remove: boolean) =>
  perform(async (repo) => {
    const selector = await selectorOf(repo, stash.oid);
    if ((await applyStash(repo, selector)) === "conflicts") {
      notify({ kind: "info", title: words.conflicts });
      useApp.getState().setView("changes");
      return;
    }
    if (!remove) return notify({ kind: "success", title: words.applied });
    const point = await dropStash(repo, await selectorOf(repo, stash.oid));
    notify({
      kind: "success",
      title: words.popped,
      actions: undoDrop(repo, point, stash.message),
    });
  });

const drop = (stash: Stash) =>
  perform(async (repo) => {
    const point = await dropStash(repo, await selectorOf(repo, stash.oid));
    notify({
      kind: "info",
      title: words.dropped,
      actions: undoDrop(repo, point, stash.message),
    });
  });

function SaveForm() {
  const repository = useApp((s) => s.repository)!;
  const [name, setName] = useState("");
  const count = repository.changes.length;
  const blocked =
    !count || !repository.head || repository.changes.some((c) => c.kind === "conflicted");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (blocked) return;
    void perform(async (repo) => {
      if (await saveStash(repo, { message: name.trim() })) {
        notify({
          kind: "info",
          icon: Archive,
          title: t.work.savedAll,
          body: t.work.savedBody,
        });
        setName("");
      }
    });
  };

  return (
    <form
      onSubmit={save}
      className="flex flex-col gap-2 rounded-sm border border-primary/40 bg-surface-container p-3"
    >
      <p className="text-label-md">{count ? words.saveTitle(count) : words.nothing}</p>
      <div className="flex gap-2">
        <input
          aria-label={words.noteLabel}
          placeholder={words.note}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={cn(INPUT, "h-7")}
        />
        <Button type="submit" variant="primary" disabled={blocked}>
          {words.save}
        </Button>
      </div>
    </form>
  );
}

export function Stashes() {
  const repository = useApp((s) => s.repository)!;
  const stashes = useRepoState((s) => (s.path === repository.path ? s.stashes : null));
  const diffs = useDiffs();
  const [chosen, setChosen] = useState<string | null>(null);
  const [file, setFile] = useState(0);
  const selected = stashes?.find((s) => s.oid === chosen) ?? stashes?.[0];

  useEffect(() => {
    const repo = currentRepo();
    if (!repo || !stashes) return;
    let live = true;
    void (async () => {
      // One at a time, newest first; the list shows the file count of each.
      for (const stash of stashes.slice(0, 50)) {
        if (!live || useDiffs.getState()[stash.oid]) continue;
        const diff = await stashDiff(repo, await selectorOf(repo, stash.oid));
        useDiffs.setState({ [stash.oid]: diff });
      }
    })().catch((error: unknown) => live && errorToast(error));
    return () => void (live = false);
  }, [stashes]);

  const files = selected ? diffs[selected.oid] : undefined;
  const shown = files?.[file] ?? files?.[0];
  const info = selected && describeStash(selected.message);

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(17rem,2fr)_minmax(0,3fr)] gap-2">
      <section className="island flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
        <header>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-title-md">{words.title}</h1>
            <span className="rounded-full bg-surface-highest px-2 text-label-sm leading-5">
              {words.badge}
            </span>
          </div>
          <p className="text-body-sm text-on-surface-variant">{words.subtitle}</p>
        </header>
        <SaveForm />
        <ul className="flex flex-col gap-1">
          {stashes?.map((stash) => {
            const { branch, name } = describeStash(stash.message);
            const active = stash.oid === selected?.oid;
            return (
              <li key={stash.oid}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setChosen(stash.oid);
                    setFile(0);
                  }}
                  className={cn(
                    "w-full rounded-sm border p-3 text-start",
                    active
                      ? "border-primary/60 bg-secondary-container text-on-secondary-container"
                      : "border-outline-variant bg-surface-container hover:bg-surface-high",
                  )}
                >
                  <span className="flex justify-between gap-2">
                    <span className="truncate text-label-lg">{name}</span>
                    <span className="shrink-0 text-body-sm">
                      {relativeTime(stash.date)}
                    </span>
                  </span>
                  <span className="flex justify-between gap-2 font-mono text-mono-sm text-on-surface-variant">
                    <span className="truncate">{branch && words.on(branch)}</span>
                    <span>
                      {diffs[stash.oid] && words.files(diffs[stash.oid]!.length)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {!selected ? (
        <EmptyState icon={Archive} title={words.emptyTitle} body={words.emptyBody} />
      ) : (
        <section className="island flex min-h-0 flex-col gap-3 p-4">
          <header className="flex flex-wrap items-start gap-2 border-b border-outline-variant pb-3">
            <div className="min-w-40 flex-1">
              <h2 className="text-headline-md break-words">{info!.name}</h2>
              <p className="text-body-sm text-on-surface-variant">
                {words.meta(relativeTime(selected.date), info!.branch)}
                {files && ` · ${words.files(files.length)}`}
              </p>
            </div>
            <Button
              variant="primary"
              title={words.applyHint}
              onClick={() => void apply(selected, false)}
            >
              {words.apply}
            </Button>
            <Button title={words.popHint} onClick={() => void apply(selected, true)}>
              {words.pop}
            </Button>
            <Button
              className={DANGER_BUTTON}
              onClick={() =>
                askToConfirm({
                  title: words.dropTitle(info!.name),
                  description: words.dropBody,
                  confirm: words.drop,
                  danger: true,
                  onConfirm: () => void drop(selected),
                })
              }
            >
              {words.drop}
            </Button>
          </header>
          <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
            {files?.map((diff, i) => (
              <button
                key={diff.path}
                type="button"
                aria-pressed={diff === shown}
                onClick={() => setFile(i)}
                className={cn(
                  "rounded-sm border px-2 py-1 font-mono text-mono-sm",
                  diff === shown
                    ? "border-primary/60 bg-secondary-container"
                    : "border-outline-variant",
                )}
              >
                <span dir="ltr">{displayPath(diff.path)}</span>
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border border-outline-variant bg-surface-lowest">
            {!files ? (
              <p className="p-3">{words.loading}</p>
            ) : shown?.hunks.length ? (
              <DiffView
                key={`${selected.oid}:${shown.path}`}
                file={shown}
                split={false}
                actions={null}
              />
            ) : (
              <p className="p-3 text-on-surface-variant">{words.noDiff}</p>
            )}
          </div>
          <p className="flex gap-2 rounded-sm border border-outline-variant bg-surface-container p-3 text-body-sm">
            <Compass className="size-4 shrink-0 text-primary" aria-hidden />
            {words.tip}
          </p>
        </section>
      )}
    </div>
  );
}
