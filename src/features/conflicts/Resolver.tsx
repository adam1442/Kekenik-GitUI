/** Choose, side by side, what survives where two sets of edits overlap. */
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ExternalLink,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DANGER_BUTTON } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { abort, currentRepo, errorToast } from "@/features/changes/operations";
import {
  applyChoice,
  applyEdit,
  conflictBlocks,
  parseConflicts,
  type Choice,
  type Sides,
} from "@/git/conflicts";
import { displayPath, revealHidden } from "@/git/bytes";
import { conflictVersions, hasConflictMarkers, type ConflictVersions } from "@/git/merge";
import type { FileChange, Operation } from "@/git/types";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useDrafts, useRepoState } from "@/stores/repo-state";
import { cn } from "@/utils/cn";
import {
  complete,
  keepSide,
  markAsIs,
  openInEditor,
  saveResolution,
  skip,
} from "./actions";

const words = t.conflicts;

const NO_SIDES: Sides = {
  mine: { side: "ours", name: null },
  other: { side: "theirs", name: null },
};

function labels(operation: Operation | null) {
  return operation
    ? { mine: words.mine, other: words.theirs }
    : { mine: words.currentSide, other: words.savedSide };
}

export function Resolver() {
  const repository = useApp((s) => s.repository)!;
  const { operation, sides, seen } = useRepoState();
  const working = useChanges((s) => s.working);
  const [chosen, setChosen] = useState<string | null>(null);
  const conflicted = repository.changes.filter((c) => c.kind === "conflicted");
  const files = [...new Set([...seen, ...conflicted.map((c) => c.path)])];
  const current = conflicted.find((c) => c.path === chosen) ?? conflicted[0];
  const done = files.length - conflicted.length;
  const { mine, other } = sides ?? NO_SIDES;
  const mineName = mine.name ?? labels(operation).mine;
  const otherName = other.name ?? labels(operation).other;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <header className="island flex shrink-0 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0">
            <h1 className="text-title-md">{words.title[operation ?? "none"]}</h1>
            <p className="text-body-sm text-on-surface-variant">
              {operation === "rebase"
                ? words.replaying(mineName, otherName)
                : operation
                  ? words.combining(otherName, mineName)
                  : words.saved}
            </p>
          </div>
          {files.length > 0 && (
            <span className="rounded-full bg-git-modified/20 px-3 py-0.5 text-label-md text-git-modified">
              {words.progress(done, files.length)}
            </span>
          )}
          <span className="flex-1" />
          <Button
            variant="ghost"
            onClick={() => useRepoState.setState({ showChanges: true })}
          >
            {words.showChanges}
          </Button>
          {operation && operation !== "merge" && (
            <Button
              disabled={working > 0}
              onClick={() =>
                askToConfirm({
                  title: words.skipTitle,
                  description: words.skipBody,
                  confirm: words.skip,
                  danger: true,
                  onConfirm: () => void skip(),
                })
              }
            >
              {words.skip}
            </Button>
          )}
          {operation && (
            <>
              <Button
                className={DANGER_BUTTON}
                disabled={working > 0}
                onClick={() =>
                  askToConfirm({
                    title: words.cancelTitle,
                    description: words.cancelBody,
                    confirm: words.cancel[operation],
                    danger: true,
                    onConfirm: () => void abort(),
                  })
                }
              >
                {words.cancel[operation]}
              </Button>
              <Button
                variant="primary"
                disabled={conflicted.length > 0 || working > 0}
                onClick={() => void complete()}
              >
                {words.complete[operation]}
              </Button>
            </>
          )}
        </div>
        {operation === "rebase" && (
          <p className="text-body-sm text-git-modified">{words.reversed}</p>
        )}
        <div className="flex max-h-20 flex-wrap items-center gap-2 overflow-y-auto">
          <div
            role="progressbar"
            aria-label={words.progress(done, files.length)}
            aria-valuemin={0}
            aria-valuemax={files.length}
            aria-valuenow={done}
            className="h-2 w-40 overflow-hidden rounded-full bg-surface-highest"
          >
            <div
              className="h-full rounded-full bg-git-added transition-[width]"
              style={{ width: `${(done / (files.length || 1)) * 100}%` }}
            />
          </div>
          {files.map((path) => {
            const open = conflicted.some((c) => c.path === path);
            const Icon = open ? CircleAlert : CircleCheck;
            return (
              <button
                key={path}
                type="button"
                disabled={!open}
                aria-pressed={path === current?.path}
                onClick={() => setChosen(path)}
                className={cn(
                  "flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-mono-sm",
                  !open && "border-git-added/40 text-git-added",
                  open && "border-outline-variant",
                  path === current?.path && "border-primary bg-secondary-container",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                <span dir="ltr">{displayPath(path)}</span>
              </button>
            );
          })}
        </div>
      </header>
      {current ? (
        <ConflictFile
          key={`${repository.path}\0${current.path}`}
          change={current}
          operation={operation}
          sides={sides ?? NO_SIDES}
        />
      ) : (
        <section className="island flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <CircleCheck className="size-8 text-git-added" aria-hidden />
          <h2 className="text-title-md">{words.allDone}</h2>
          <p className="text-on-surface-variant">
            {operation ? words.allDoneBody : words.allDoneSaved}
          </p>
        </section>
      )}
    </div>
  );
}

function Note({ children }: { children: string }) {
  return <p className="text-body-md text-on-surface-variant">{children}</p>;
}

function ConflictFile({
  change,
  operation,
  sides,
}: {
  change: FileChange;
  operation: Operation | null;
  sides: Sides;
}) {
  const repository = useApp((s) => s.repository)!;
  const working = useChanges((s) => s.working) > 0;
  const [versions, setVersions] = useState<ConflictVersions | null>(null);
  const path = change.path;
  const key = `${repository.path}\0${path}`;
  const stored = useDrafts((s) => s[key]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const repo = currentRepo();
    if (!repo) return;
    let live = true;
    void conflictVersions(repo, path).then(
      (value) => live && setVersions(value),
      (error) => errorToast(error),
    );
    return () => void (live = false);
    // A new snapshot means the file may have changed on disk.
  }, [path, repository]);

  const island = "island flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4";
  if (!versions) return <section className={island}>{words.loading}</section>;

  const names = labels(operation);
  const mine = versions[sides.mine.side];
  const theirs = versions[sides.other.side];
  const submodule = Boolean(change.submodule);
  const editor = (
    <Button disabled={working} onClick={() => openInEditor(path)}>
      <ExternalLink className="size-3.5" aria-hidden />
      {words.openEditor}
    </Button>
  );

  // One side is gone, or there is no text to combine.
  const missing = mine === null || theirs === null;
  if (submodule || missing || versions.binary || versions.current === null) {
    const note = submodule
      ? words.submodule
      : mine === null && theirs === null
        ? words.deletedBoth
        : missing
          ? versions.base === null
            ? words.addedOne
            : mine === null
              ? words.deletedMine
              : words.deletedTheirs
          : versions.binary
            ? words.binary
            : words.large;
    const choose = (side: "ours" | "theirs") => () => void keepSide(path, side);
    return (
      <section className={island}>
        <Note>{note}</Note>
        <div className="flex flex-wrap gap-2">
          {submodule ? (
            <Button variant="primary" onClick={() => void markAsIs(path, true)}>
              {words.markOnly}
            </Button>
          ) : mine === null && theirs === null ? (
            <Button
              variant="primary"
              disabled={working}
              onClick={choose(sides.mine.side)}
            >
              {words.deleteFile}
            </Button>
          ) : missing ? (
            <>
              <Button
                variant="primary"
                disabled={working}
                onClick={choose(mine === null ? sides.other.side : sides.mine.side)}
              >
                {words.keepFile(mine === null ? names.other : names.mine)}
              </Button>
              <Button
                disabled={working}
                onClick={choose(mine === null ? sides.mine.side : sides.other.side)}
              >
                {words.deleteFile}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="primary"
                disabled={working}
                onClick={choose(sides.mine.side)}
              >
                {words.chooseMine} ({sides.mine.name ?? names.mine})
              </Button>
              <Button disabled={working} onClick={choose(sides.other.side)}>
                {words.chooseTheirs} ({sides.other.name ?? names.other})
              </Button>
              {!versions.binary && editor}
              {!versions.binary && (
                <Button disabled={working} onClick={() => void markAsIs(path)}>
                  {words.markOnly}
                </Button>
              )}
            </>
          )}
        </div>
      </section>
    );
  }

  const loaded = versions.current;
  // Choices made on an older content of the file no longer apply.
  const draft = stored?.base === loaded ? stored.text : loaded;
  const setDraft = (text: string) =>
    useDrafts.setState({ [key]: { base: loaded, text } });
  const blocks = conflictBlocks(draft);
  const at = Math.min(index, Math.max(blocks.length - 1, 0));
  const block = blocks[at];
  const segments = parseConflicts(draft);
  const position = block
    ? segments.findIndex((s) => s.type !== "text" && s.line === block.line)
    : -1;
  const context = (offset: -1 | 1) => {
    const segment = segments[position + offset];
    if (segment?.type !== "text") return "";
    const lines = segment.text.replace(/\r?\n$/, "").split("\n");
    return (offset < 0 ? lines.slice(-3) : lines.slice(0, 3)).join("\n");
  };
  const stray = !blocks.length && hasConflictMarkers(draft);
  const escaped = /[\u{10FF80}-\u{10FFFF}]/u.test(draft);

  const pane = (side: "mine" | "other") => {
    const info = sides[side];
    const text = block![info.side];
    const tone = side === "mine" ? "border-primary/50" : "border-git-modified/50";
    return (
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-col rounded-sm border bg-surface-lowest",
          tone,
        )}
      >
        <h3
          className={cn(
            "flex justify-between gap-2 border-b px-3 py-1 text-label-md",
            tone,
          )}
        >
          <span>{names[side]}</span>
          <span
            className="truncate font-mono text-mono-sm"
            dir="ltr"
            title={info.name ?? ""}
          >
            {info.name}
          </span>
        </h3>
        <pre
          className="min-h-0 flex-1 overflow-auto p-2 font-mono text-mono-md select-text"
          dir="ltr"
        >
          <span className="text-on-surface-variant">{revealHidden(context(-1))}</span>
          <span
            className={cn(
              "my-1 block rounded-xs",
              side === "mine" ? "bg-primary/15" : "bg-git-modified/15",
            )}
          >
            {text ? revealHidden(text.replace(/\r?\n$/, "")) : words.empty}
          </span>
          <span className="text-on-surface-variant">{revealHidden(context(1))}</span>
        </pre>
      </div>
    );
  };
  const choose = (choice: Choice) => () => setDraft(applyChoice(draft, at, choice));

  return (
    <>
      {block && (
        <section className="island flex min-h-0 flex-[3] flex-col gap-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title-md">
              {words.block(at + 1, blocks.length, displayPath(path.split("/").at(-1)!))}
            </h2>
            <span className="text-body-sm text-on-surface-variant">
              {words.line(block.line)}
            </span>
            {blocks.length > 1 && (
              <>
                <Button
                  size="icon"
                  aria-label={words.previous}
                  disabled={at === 0}
                  onClick={() => setIndex(at - 1)}
                >
                  <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
                </Button>
                <Button
                  size="icon"
                  aria-label={words.next}
                  disabled={at === blocks.length - 1}
                  onClick={() => setIndex(at + 1)}
                >
                  <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
                </Button>
              </>
            )}
            <span className="flex-1" />
            <Button
              className="border-primary/60 bg-secondary-container"
              onClick={choose(sides.mine.side)}
            >
              {words.keepMine}
            </Button>
            <Button
              className="border-git-modified/60 text-git-modified"
              onClick={choose(sides.other.side)}
            >
              {words.keepTheirs}
            </Button>
            <Button title={words.keepBothHint} onClick={choose("both")}>
              {words.keepBoth}
            </Button>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
            {pane("mine")}
            {pane("other")}
          </div>
        </section>
      )}
      <section className="island flex min-h-32 flex-[2] flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-title-md">{words.result}</h2>
          <span className="min-w-0 flex-1 truncate text-body-sm text-on-surface-variant">
            {escaped ? words.notUtf8 : words.resultHint}
          </span>
          {blocks.length > 0 && (
            <span className="text-body-sm text-git-modified">
              {words.left(blocks.length)}
            </span>
          )}
          {editor}
          <Button disabled={draft === loaded} onClick={() => setDraft(loaded)}>
            {words.reset}
          </Button>
          <Button
            variant="primary"
            disabled={working || blocks.length > 0}
            onClick={() =>
              void saveResolution(path, loaded, draft).then(
                (saved) => saved && useDrafts.setState({ [key]: undefined }),
              )
            }
          >
            {stray ? words.markForce : words.mark}
          </Button>
        </div>
        <textarea
          aria-label={words.result}
          value={draft.replace(/\r\n/g, "\n")}
          onChange={(e) => setDraft(applyEdit(draft, e.target.value))}
          spellCheck={false}
          wrap="off"
          dir="ltr"
          className="min-h-0 flex-1 resize-none rounded-sm border border-git-added/40 bg-surface-lowest p-2 font-mono text-mono-md outline-none focus:border-git-added"
        />
      </section>
    </>
  );
}
