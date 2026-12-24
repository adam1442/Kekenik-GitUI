/** One file's history and who changed each of its lines. */
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, useState } from "react";
import { blame, diffCommit, fileHistory, type BlameLine, type Commit } from "@/git";
import { stagedFilesArgs } from "@/git/args";
import { displayPath } from "@/git/bytes";
import { output } from "@/git/exec";
import { parseNul } from "@/git/parse";
import { t } from "@/i18n/en";
import { useTools } from "@/stores/tools";
import { cn } from "@/utils/cn";
import { Diffs } from "./Diffs";
import { CommitLine, Field, field, Note, short, Status, useLoad, when } from "./shared";

const words = t.tools.file;

export function FileInsight() {
  const target = useTools.getState().target;
  const [typed, setTyped] = useState(target.path ?? "");
  const [tab, setTab] = useState(target.tab ?? "history");
  const files = useLoad(
    async (repo) =>
      parseNul(await output(repo, stagedFilesArgs())).map((entry) =>
        entry.slice(entry.indexOf("\t") + 1),
      ),
    [],
  );
  // Only a complete, known file name starts loading.
  const path = typed === target.path || files.data?.includes(typed) ? typed : "";
  return (
    <div className="flex flex-col gap-4">
      <Field label={words.path}>
        <input
          list="project-files"
          className={field}
          value={typed}
          placeholder={words.pick}
          onChange={(event) => setTyped(event.target.value)}
        />
      </Field>
      <datalist id="project-files">
        {files.data?.slice(0, 5000).map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div role="tablist" className="flex gap-2">
        {(["history", "blame"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-sm border px-3 py-1",
              tab === id
                ? "border-primary bg-secondary-container"
                : "border-outline-variant",
            )}
          >
            {words[id]}
          </button>
        ))}
      </div>
      {path && tab === "history" && <FileLog key={path} path={path} />}
      {path && tab === "blame" && <Blame key={path} path={path} />}
    </div>
  );
}

function FileLog({ path }: { path: string }) {
  const history = useLoad((repo) => fileHistory(repo, path), [path]);
  const [open, setOpen] = useState<Commit & { files: { path: string }[] }>();
  const diff = useLoad(
    // The file may have had another name back then.
    (repo) =>
      diffCommit(repo, open!, open!.files.length ? [open!.files[0]!.path] : [path]),
    open ? [open.oid] : null,
  );
  return (
    <>
      <Status state={history} />
      {history.data?.length === 0 && <p>{t.history_file.empty}</p>}
      {history.data?.length === 100 && <Note>{words.truncated}</Note>}
      <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
        {history.data?.map((commit) => (
          <li key={commit.oid}>
            <button
              type="button"
              aria-pressed={open?.oid === commit.oid}
              onClick={() => setOpen(commit)}
              className="w-full rounded-sm border border-transparent bg-surface-high px-3 py-2 text-start aria-pressed:border-primary"
            >
              <CommitLine commit={commit} />
            </button>
          </li>
        ))}
      </ul>
      {open && <Status state={diff} />}
      {diff.data && <Diffs result={diff.data} />}
    </>
  );
}

function Blame({ path }: { path: string }) {
  const lines = useLoad((repo) => blame(repo, path), [path]);
  return (
    <>
      <Status state={lines} />
      {lines.data && <BlameTable lines={lines.data} label={displayPath(path)} />}
    </>
  );
}

function BlameTable({ lines, label }: { lines: BlameLine[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useVirtualizer({
    count: lines.length,
    getScrollElement: () => box.current,
    estimateSize: () => 22,
    overscan: 20,
  });
  return (
    <div
      ref={box}
      aria-label={label}
      className="h-[60vh] overflow-auto rounded-sm border border-outline-variant bg-surface-lowest font-mono text-mono-sm"
      dir="ltr"
    >
      <div className="relative min-w-max" style={{ height: rows.getTotalSize() }}>
        {rows.getVirtualItems().map((item) => {
          const line = lines[item.index]!;
          const first = lines[item.index - 1]?.oid !== line.oid;
          return (
            <div
              key={item.key}
              className={cn(
                "absolute top-0 flex w-full gap-3 px-2 leading-[22px]",
                first && "border-t border-outline-variant",
              )}
              style={{ transform: `translateY(${item.start}px)` }}
              title={`${line.summary}\n${line.author}, ${when(new Date(line.authorTime * 1000))}`}
            >
              <span className="w-56 shrink-0 truncate text-on-surface-variant">
                {first && `${short(line.oid)} ${line.author}`}
              </span>
              <span className="w-10 shrink-0 text-end text-on-surface-variant">
                {line.line}
              </span>
              <span className="whitespace-pre select-text">{line.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
