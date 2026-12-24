import { ExternalLink, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  diffStaged,
  diffUnstaged,
  discardSelection,
  markResolved,
  stageSelection,
  unstageSelection,
  type DiffResult,
  type FileChange,
  type Selection,
} from "@/git";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { errorCopy } from "@/components/ErrorNotice";
import { DiffView, type DiffActions } from "./DiffView";
import { showFile, StatusBadge } from "./FileList";
import { ImagePreview, imageType } from "./ImagePreview";
import { currentRepo, perform, undoFor } from "./operations";

type Loaded = { key: string; result?: DiffResult; error?: string };

function Toggle({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant={pressed ? "secondary" : "ghost"}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

export function DiffPanel({ change }: { change: FileChange }) {
  const repository = useApp((s) => s.repository)!;
  const isDesktop = useApp((s) => s.platform!.system.isDesktop);
  const split = useSettings((s) => s.diffSplit);
  const [wanted, setWanted] = useState<"unstaged" | "staged">("unstaged");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const conflicted = change.kind === "conflicted";
  const staged =
    Boolean(change.staged) && (!change.unstaged || wanted === "staged") && !conflicted;
  const untracked = change.kind === "untracked";
  const key = `${change.path}\0${staged}`;
  const path = displayPath(change.path);

  useEffect(() => {
    if (conflicted) return;
    let current = true;
    const repo = currentRepo()!;
    const paths = change.originalPath
      ? [change.originalPath, change.path]
      : [change.path];
    const read = staged
      ? diffStaged(repo, paths)
      : diffUnstaged(repo, untracked ? [change.path] : paths, { untracked });
    void read.then(
      (result) => current && setLoaded({ key, result }),
      (error) =>
        current &&
        setLoaded({ key, error: errorCopy(toPlatformError(error).code).title }),
    );
    return () => {
      current = false;
    };
    // `repository` changes on every refresh, which reads the file again.
  }, [repository, change, staged, untracked, conflicted, key]);

  const result = loaded?.key === key ? loaded.result : undefined;
  const file = result?.files.find((f) => f.path === change.path) ?? result?.files[0];
  const tooLarge = result?.tooLarge[0];

  const actions: DiffActions | null =
    change.submodule || !file || file.binary
      ? null
      : {
          staged,
          include: (selection: Selection[]) =>
            void perform((repo) =>
              (staged ? unstageSelection : stageSelection)(repo, file, selection),
            ),
          discard:
            staged || untracked
              ? undefined
              : (selection, lines) =>
                  useChanges.getState().show({
                    kind: "discard-part",
                    lines,
                    confirm: () =>
                      void perform(async (repo) => {
                        const point = await discardSelection(repo, file, selection);
                        const undo = undoFor(repo, point)[0];
                        toast(t.diff.partDiscarded, {
                          action: undo && { label: undo.label, onClick: undo.run },
                          duration: 12_000,
                        });
                      }),
                  }),
        };

  const note = (text: string, children?: ReactNode) => (
    <div className="flex flex-col items-start gap-3 p-6 text-on-surface-variant">
      <p>{text}</p>
      {children}
    </div>
  );
  const open = isDesktop && change.kind !== "deleted" && (
    <Button onClick={() => showFile(change.path, false)}>
      <ExternalLink className="size-3.5" aria-hidden />
      {t.work.menu.editor}
    </Button>
  );

  let body: ReactNode;
  if (conflicted) {
    body = note(
      t.diff.conflicted,
      <div className="flex gap-2">
        {open}
        <Button
          variant="primary"
          onClick={() => void perform((repo) => markResolved(repo, change.path))}
        >
          {t.diff.markResolved}
        </Button>
      </div>,
    );
  } else if (imageType(change.path)) {
    body = <ImagePreview change={change} staged={staged} />;
  } else if (loaded?.key === key && loaded.error) {
    body = note(loaded.error, open);
  } else if (!result) {
    body = note(t.diff.loading);
  } else if (tooLarge) {
    body = note(t.diff.tooLarge(tooLarge.added + tooLarge.deleted), open);
  } else if (file?.binary) {
    body = note(t.diff.binary, open);
  } else if (!file?.hunks.length) {
    body = note(t.diff.empty);
  } else {
    body = <DiffView key={key} file={file} split={split} actions={actions} />;
  }

  return (
    <section className="island flex min-h-0 min-w-0 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-outline-variant p-4 short:p-2">
        <StatusBadge kind={change.kind} />
        <div className="min-w-48 flex-1">
          <h2 className="truncate font-mono text-mono-md select-text" title={path}>
            {path}
          </h2>
          <p className="line-clamp-2 text-body-sm text-on-surface-variant short:line-clamp-1">
            {t.diff.legend}. {actions ? t.diff.lineHint : ""}
          </p>
        </div>
        {change.staged && change.unstaged && !conflicted && (
          <div className="flex gap-1" role="group" aria-label={t.diff.sides}>
            <Toggle pressed={!staged} onClick={() => setWanted("unstaged")}>
              {t.diff.notIncluded}
            </Toggle>
            <Toggle pressed={staged} onClick={() => setWanted("staged")}>
              {t.diff.included}
            </Toggle>
          </div>
        )}
        <div className="flex gap-1" role="group" title={t.diff.viewHint}>
          {[false, true].map((value) => (
            <Toggle
              key={String(value)}
              pressed={split === value}
              onClick={() => void useSettings.getState().update({ diffSplit: value })}
            >
              {value ? t.diff.split : t.diff.unified}
            </Toggle>
          ))}
        </div>
        {!conflicted && !change.submodule && (
          <Button
            className="border-error bg-error-container text-on-error-container hover:bg-error-container hover:brightness-110"
            onClick={() =>
              useChanges.getState().show({ kind: "discard", changes: [change] })
            }
          >
            <Trash2 className="size-3.5" aria-hidden />
            {t.work.menu.discard}
          </Button>
        )}
      </header>
      {body}
    </section>
  );
}
