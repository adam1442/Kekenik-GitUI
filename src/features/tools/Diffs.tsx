/** A read-only diff with the usual notices. */
import { DiffView } from "@/features/changes/DiffView";
import type { DiffResult } from "@/git";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import { useSettings } from "@/stores/settings";
import { Note } from "./shared";

export function Diffs({ result }: { result: DiffResult }) {
  const split = useSettings((s) => s.diffSplit);
  return (
    <div className="flex flex-col gap-2">
      {result.tooLarge.map((file) => (
        <Note key={file.path}>
          {displayPath(file.path)}: {t.diff.tooLarge(file.added + file.deleted)}
        </Note>
      ))}
      {!result.files.length && !result.tooLarge.length && <p>{t.tools.none}</p>}
      {result.files.map((file) => (
        <DiffView key={file.path} file={file} split={split} actions={null} />
      ))}
    </div>
  );
}
