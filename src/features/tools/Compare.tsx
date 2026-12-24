/** What differs between two branches, tags or commits. */
import { useState } from "react";
import { compare, diffSinceSplit, log, type CommitFile } from "@/git";
import { refArgs } from "@/git/args";
import { displayPath } from "@/git/bytes";
import { output } from "@/git/exec";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useTools } from "@/stores/tools";
import { Diffs } from "./Diffs";
import { CommitList, commitLabel, Note, Select, Status, useLoad } from "./shared";

const words = t.tools.compare;

export function Compare() {
  const branch = useApp((s) => s.repository?.branch);
  const [from, setFrom] = useState(useTools.getState().target.revision ?? "");
  const [to, setTo] = useState(branch ?? "HEAD");
  const points = useLoad(async (repo) => {
    const refs = (await output(repo, refArgs("refs/heads", "refs/remotes", "refs/tags")))
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\0")[0]!)
      .filter((name) => !name.endsWith("/HEAD"))
      .map((name) => ({
        value: name,
        label: name.replace(/^refs\/(heads|remotes|tags)\//, ""),
      }));
    const commits = (await log(repo, { limit: 50 })).commits.map((c) => ({
      value: c.oid,
      label: commitLabel(c),
    }));
    return [{ value: "HEAD", label: "HEAD" }, ...refs, ...commits];
  }, []);
  const result = useLoad(
    (repo) => compare(repo, from, to),
    from && to ? [from, to] : null,
  );
  // A branch name chosen by default is shown under its full ref.
  const value = (name: string) =>
    points.data?.find((p) => p.value === name || p.value === `refs/heads/${name}`)
      ?.value ?? name;
  const nameOf = (name: string) =>
    points.data?.find((p) => p.value === value(name))?.label ?? name;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        <Select
          label={words.from}
          value={value(from)}
          onChange={setFrom}
          options={points.data ?? []}
        />
        <Select
          label={words.to}
          value={value(to)}
          onChange={setTo}
          options={points.data ?? []}
        />
      </div>
      <Note>{words.explain}</Note>
      {from && to && <Status state={result} />}
      {result.data && (
        <>
          {result.data.truncated && <Note>{words.truncated}</Note>}
          <div className="grid grid-cols-2 gap-3">
            <section>
              <h2 className="text-label-lg">{words.onlyIn(nameOf(from))}</h2>
              <CommitList commits={result.data.onlyFrom} />
            </section>
            <section>
              <h2 className="text-label-lg">{words.onlyIn(nameOf(to))}</h2>
              <CommitList commits={result.data.onlyTo} />
            </section>
          </div>
          <Files
            key={`${from} ${to}`}
            from={from}
            to={to}
            name={nameOf(to)}
            files={result.data.files}
          />
        </>
      )}
    </div>
  );
}

function Files({
  from,
  to,
  name,
  files,
}: {
  from: string;
  to: string;
  name: string;
  files: CommitFile[];
}) {
  const [open, setOpen] = useState<CommitFile>();
  const diff = useLoad(
    (repo) =>
      diffSinceSplit(
        repo,
        from,
        to,
        open!.originalPath ? [open!.originalPath, open!.path] : [open!.path],
      ),
    open ? [from, to, open.path] : null,
  );
  return (
    <section>
      <h2 className="text-label-lg">{words.files(name)}</h2>
      {!files.length && <p>{t.tools.none}</p>}
      <ul className="my-2 flex max-h-64 flex-col gap-1 overflow-y-auto">
        {files.map((file) => (
          <li key={file.path}>
            <button
              type="button"
              aria-pressed={open?.path === file.path}
              onClick={() => setOpen(file)}
              className="flex w-full justify-between gap-3 rounded-sm border border-transparent bg-surface-high px-3 py-1 text-start aria-pressed:border-primary"
            >
              <span className="truncate font-mono text-mono-md">
                {displayPath(file.path)}
              </span>
              <span className="text-body-sm text-on-surface-variant">{file.kind}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <Status state={diff} />}
      {diff.data && <Diffs result={diff.data} />}
    </section>
  );
}
