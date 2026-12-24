import { useEffect, useState } from "react";
import { blobArgs } from "@/git/args";
import { encodeBytes } from "@/git/bytes";
import { output } from "@/git/exec";
import type { FileChange } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

const TYPES: Record<string, string> = {
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  gif: "gif",
  webp: "webp",
  bmp: "bmp",
  ico: "x-icon",
};

export const imageType = (path: string) =>
  TYPES[path.slice(path.lastIndexOf(".") + 1).toLowerCase()];

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** The picture before and after, whichever of the two exists. */
export function ImagePreview({
  change,
  staged,
}: {
  change: FileChange;
  staged: boolean;
}) {
  const [sides, setSides] = useState<{ before?: string; after?: string } | null>(null);
  const repository = useApp((s) => s.repository);
  useEffect(() => {
    let current = true;
    const { platform } = useApp.getState();
    const context = { git: platform!.git, path: repository!.path };
    const blob = async (object: string) => {
      try {
        return toBase64(encodeBytes(await output(context, blobArgs(object))));
      } catch {
        return undefined; // This side does not have the file.
      }
    };
    const kind = staged ? change.staged : change.unstaged;
    const added = kind === "added" || kind === "untracked" || change.kind === "untracked";
    const before = added
      ? Promise.resolve(undefined)
      : blob(staged ? `HEAD:${change.originalPath ?? change.path}` : `:0:${change.path}`);
    const after =
      kind === "deleted"
        ? Promise.resolve(undefined)
        : staged
          ? blob(`:0:${change.path}`)
          : platform!.files
              .readBase64(context.path, change.path)
              .then((data) => data ?? undefined)
              .catch(() => undefined);
    void Promise.all([before, after]).then(([a, b]) => {
      if (current) setSides({ before: a, after: b });
    });
    return () => {
      current = false;
    };
  }, [change, staged, repository]);

  if (!sides) return <p className="p-6 text-on-surface-variant">{t.diff.loading}</p>;
  const type = imageType(change.path);
  const shown = (["before", "after"] as const).filter((side) => sides[side]);
  if (!shown.length) {
    return <p className="p-6 text-on-surface-variant">{t.diff.imageTooLarge}</p>;
  }
  return (
    <div className="flex flex-wrap items-start justify-center gap-4 overflow-auto p-4">
      {shown.map((side) => (
        <figure key={side} className="flex max-w-full flex-col items-center gap-2">
          <img
            src={`data:image/${type};base64,${sides[side]}`}
            alt={t.diff[side]}
            className="max-h-[50vh] max-w-full rounded-sm border border-outline-variant object-contain"
          />
          <figcaption className="text-label-md">{t.diff[side]}</figcaption>
        </figure>
      ))}
    </div>
  );
}
