/** The changes of one file of a commit, shown in place of the graph. */
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errorCopy } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { diffCommit, type Commit, type CommitFile, type DiffResult } from "@/git";
import { displayPath } from "@/git/bytes";
import { DiffView } from "@/features/changes/DiffView";
import { StatusBadge } from "@/features/changes/FileList";
import { currentRepo } from "@/features/changes/operations";
import { t } from "@/i18n/en";
import { toPlatformError } from "@/stores/app";
import { useHistory } from "@/stores/history";
import { shortHash } from "./format";

const words = t.inspector;

export function FileChanges({ commit, file }: { commit: Commit; file: CommitFile }) {
  const [result, setResult] = useState<DiffResult | null>(null);
  const [error, setError] = useState("");
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => close.current?.focus(), []);

  useEffect(() => {
    let current = true;
    const paths = file.originalPath ? [file.originalPath, file.path] : [file.path];
    void diffCommit(currentRepo()!, commit, paths).then(
      (found) => current && setResult(found),
      (e) => current && setError(errorCopy(toPlatformError(e).code).title),
    );
    return () => {
      current = false;
    };
  }, [commit, file]);

  const patch = result?.files[0];
  const big = result?.tooLarge[0];
  const note =
    error ||
    (!result
      ? words.loadingFiles
      : big
        ? t.diff.tooLarge(big.added + big.deleted)
        : patch?.binary
          ? t.diff.binary
          : null);

  return (
    <section
      aria-label={words.fileChanges(displayPath(file.path))}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-outline-variant bg-surface-low"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-outline-variant px-3 py-2">
        <StatusBadge kind={file.kind} />
        <h2 className="min-w-0 flex-1 truncate font-mono text-mono-md" dir="ltr">
          {displayPath(file.path)}
        </h2>
        <code className="font-mono text-mono-md text-primary">
          {shortHash(commit.oid)}
        </code>
        <Button ref={close} onClick={() => useHistory.getState().closeFile()}>
          <X className="size-4" aria-hidden />
          {words.closeFile}
        </Button>
      </header>
      {note || !patch ? (
        <p className="p-3 text-on-surface-variant">{note}</p>
      ) : (
        <DiffView file={patch} split={false} actions={null} />
      )}
    </section>
  );
}
