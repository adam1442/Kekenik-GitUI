import { useEffect, useState } from "react";
import { currentRepo, errorToast } from "@/features/changes/operations";
import { displayPath } from "@/git/bytes";
import { mergePreview, type MergePreview } from "@/git/overview";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

const words = t.mergeDialog;

/** What the merge would do, read from the project before anything changes. */
export function MergeSummary({ from, into }: { from: string; into: string }) {
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const repository = useApp((s) => s.repository);
  const elsewhere = into !== repository?.branch;

  useEffect(() => {
    const repo = currentRepo();
    if (!repo) return;
    let live = true;
    // Previewing from another branch compares against that branch's tip.
    void mergePreview(repo, from, into).then(
      (value) => live && setPreview(value),
      (error) => errorToast(error),
    );
    return () => void (live = false);
  }, [from, into, elsewhere]);

  if (!preview) return <p className="text-on-surface-variant">{words.loading}</p>;
  const outcome = !preview.incoming
    ? words.upToDate
    : !preview.own
      ? words.forward
      : preview.conflicts === null
        ? words.unknown
        : preview.conflicts.length
          ? words.conflicts(preview.conflicts.length)
          : words.clean;
  return (
    <div className="flex flex-col gap-2 rounded-sm border border-outline-variant bg-surface-lowest p-3 text-body-md">
      {preview.incoming > 0 && <p>{words.summary(preview.incoming, preview.files)}</p>}
      <ul className="list-disc ps-5 text-body-sm text-on-surface-variant">
        {preview.subjects.map((subject, i) => (
          <li key={i} className="truncate">
            {subject}
          </li>
        ))}
      </ul>
      <p className={preview.conflicts?.length ? "text-git-modified" : undefined}>
        {outcome}
      </p>
      {!!preview.conflicts?.length && (
        <ul className="max-h-32 overflow-y-auto font-mono text-mono-sm">
          {preview.conflicts.map((path) => (
            <li key={path} dir="ltr">
              {displayPath(path)}
            </li>
          ))}
        </ul>
      )}
      {!!repository?.changes.length && (
        <p className="text-body-sm text-on-surface-variant">{words.dirty}</p>
      )}
    </div>
  );
}
