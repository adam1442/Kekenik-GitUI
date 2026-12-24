/** Everything about the selected commit: message, parents, files and diff. */
import { revealHidden } from "@/git/bytes";
import { ChevronRight, Copy, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { errorCopy } from "@/components/ErrorNotice";
import {
  commitFiles,
  diffCommit,
  type Commit,
  type CommitFile,
  type DiffResult,
} from "@/git";
import { displayPath } from "@/git/bytes";
import { branchName, laneVar, type GraphRow } from "@/git/graph";
import { DiffView } from "@/features/changes/DiffView";
import { StatusBadge } from "@/features/changes/FileList";
import { currentRepo } from "@/features/changes/operations";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { useHistory, WORKING } from "@/stores/history";
import { cn } from "@/utils/cn";
import { fullDate, initials, relativeTime, shortHash } from "./format";
import { commitMenu, inCurrentBranch } from "./menu";

const words = t.inspector;
const failure = (error: unknown) => errorCopy(toPlatformError(error).code).title;

function Working() {
  const changes = useApp((s) => s.repository?.changes) ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <h2 className="text-title-md">{t.history.working}</h2>
      <p className="text-on-surface-variant">{t.history.workingBody}</p>
      <Button
        variant="primary"
        size="lg"
        onClick={() => useApp.getState().setView("changes")}
      >
        {t.history.review}
      </Button>
      <ul className="min-h-0 overflow-y-auto">
        {changes.slice(0, 200).map((change) => (
          <li key={change.path} className="flex items-center gap-2 py-1">
            <span className="min-w-0 flex-1 truncate font-mono text-mono-md" dir="ltr">
              {displayPath(change.path)}
            </span>
            <StatusBadge kind={change.kind} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Files({ commit }: { commit: Commit }) {
  const [files, setFiles] = useState<CommitFile[] | null>(null);
  const [picked, setPicked] = useState<CommitFile | null>(null);
  const [diff, setDiff] = useState<{ path: string; result: DiffResult } | null>(null);
  const [error, setError] = useState("");
  const file = picked ?? files?.[0] ?? null;

  useEffect(() => {
    let current = true;
    void commitFiles(currentRepo()!, commit).then(
      (list) => current && setFiles(list),
      (e) => current && setError(failure(e)),
    );
    return () => {
      current = false;
    };
  }, [commit]);

  useEffect(() => {
    if (!file) return;
    let current = true;
    const paths = file.originalPath ? [file.originalPath, file.path] : [file.path];
    void diffCommit(currentRepo()!, commit, paths).then(
      (result) => current && setDiff({ path: file.path, result }),
      (e) => current && setError(failure(e)),
    );
    return () => {
      current = false;
    };
  }, [commit, file]);

  if (error) return <p className="p-4 text-error">{error}</p>;
  if (!files) return <p className="p-4 text-on-surface-variant">{words.loadingFiles}</p>;

  const shown = diff && file && diff.path === file.path ? diff.result : null;
  const patch = shown?.files[0];
  const big = shown?.tooLarge[0];
  const note = !shown
    ? words.loadingFiles
    : big
      ? t.diff.tooLarge(big.added + big.deleted)
      : patch?.binary
        ? t.diff.binary
        : null;

  return (
    <>
      <div className="flex items-baseline justify-between gap-2 border-t border-outline-variant px-4 pt-3 pb-1">
        <h3 className="text-label-md">{words.files(files.length)}</h3>
        <span className="text-body-sm text-on-surface-variant">
          {files.length ? words.filesHint : words.noFiles}
        </span>
      </div>
      {commit.parents.length > 1 && (
        <p className="px-4 pb-1 text-body-sm text-on-surface-variant">
          {words.mergeFiles}
        </p>
      )}
      <ul className="max-h-40 shrink-0 overflow-y-auto px-3 pb-2">
        {files.map((item) => (
          <li key={item.path}>
            <button
              type="button"
              aria-pressed={item === file}
              onClick={() => setPicked(item)}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm border px-3 py-1.5 text-start",
                item === file
                  ? "border-primary/50 bg-secondary-container text-on-secondary-container"
                  : "border-transparent hover:bg-surface-high",
              )}
            >
              <span className="min-w-0 flex-1 truncate font-mono text-mono-md" dir="ltr">
                {displayPath(item.path)}
              </span>
              <StatusBadge kind={item.kind} />
            </button>
          </li>
        ))}
      </ul>
      {file && (
        <div className="m-3 mt-0 flex min-h-72 flex-1 flex-col overflow-hidden rounded-sm border border-outline-variant">
          {note || !patch ? (
            <p className="p-3 text-on-surface-variant">{note}</p>
          ) : (
            <DiffView
              key={`${commit.oid}:${file.path}`}
              file={patch}
              split={false}
              actions={null}
            />
          )}
        </div>
      )}
    </>
  );
}

function Details({ row }: { row: GraphRow<Commit> }) {
  const { commit } = row;
  const head = useApp((s) => s.repository?.head);
  const rows = useHistory((s) => s.layout?.rows);
  const actions = commitMenu(commit, inCurrentBranch(rows ?? [], head, commit.oid));
  const main = actions.filter((a) => a.id === "branch" || a.id === "revert");
  if (main.length < 2) main.push(...actions.filter((a) => a.id === "cherry-pick"));
  const advanced = actions.filter((a) => a.id !== "copy" && !main.includes(a));
  const copy = actions.find((a) => a.id === "copy")!;
  const branch = branchName(commit.refs) ?? row.branch;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex shrink-0 flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          {branch && (
            <span
              className="truncate rounded-full border px-2 font-mono text-[11px] leading-5"
              style={{ borderColor: laneVar(row.color), color: laneVar(row.color) }}
            >
              {branch}
            </span>
          )}
          <span className="flex-1" />
          <code className="font-mono text-mono-md text-primary">
            {shortHash(commit.oid)}
          </code>
          <Button
            variant="ghost"
            size="icon"
            aria-label={copy.label}
            title={copy.hint}
            onClick={copy.run}
          >
            <Copy className="size-4" aria-hidden />
          </Button>
        </div>
        <h2 className="text-title-md break-words select-text" dir="auto">
          {revealHidden(commit.subject)}
        </h2>
        {commit.body && (
          <p
            className="whitespace-pre-wrap break-words text-on-surface-variant select-text"
            dir="auto"
          >
            {commit.body}
          </p>
        )}
        <div className="flex items-center gap-2 text-body-sm">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-container text-[10px] font-bold text-on-primary-container">
            {initials(commit.authorName)}
          </span>
          <span className="min-w-0 flex-1 truncate" title={commit.authorEmail}>
            {commit.authorName}
          </span>
          <time className="text-on-surface-variant" title={fullDate(commit.authorDate)}>
            {relativeTime(commit.authorDate)}
          </time>
        </div>
        {commit.committerName !== commit.authorName && (
          <p className="text-body-sm text-on-surface-variant">
            {words.committer(commit.committerName)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          <span className="text-on-surface-variant">{words.parents}:</span>
          {commit.parents.length === 0 && (
            <span>
              {commit.refs.includes("grafted") ? t.history.shallow : words.noParents}
            </span>
          )}
          {commit.parents.map((parent) => (
            <button
              key={parent}
              type="button"
              aria-label={words.goToParent(shortHash(parent))}
              className="font-mono text-primary hover:underline"
              onClick={() => void useHistory.getState().show(parent)}
            >
              {shortHash(parent)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {main.map((action) => (
            <Button
              key={action.id}
              size="lg"
              title={action.hint}
              onClick={action.run}
              className={cn(
                action.id === "revert" &&
                  "border-error/60 bg-error-container text-on-error-container hover:bg-error-container hover:brightness-110",
              )}
            >
              {action.label}
            </Button>
          ))}
        </div>
        <details className="group">
          <summary className="flex cursor-pointer items-center gap-1 text-label-md text-on-surface-variant">
            <ChevronRight className="size-4 group-open:rotate-90" aria-hidden />
            {words.advanced}
          </summary>
          <div className="flex flex-col gap-1 pt-2">
            {advanced.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={action.run}
                className="flex items-start gap-2 rounded-sm px-2 py-1 text-start hover:bg-surface-high"
              >
                <action.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="flex flex-col">
                  <span className="text-label-md">{action.label}</span>
                  <span className="text-body-sm text-on-surface-variant">
                    {action.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </details>
      </div>
      <Files key={commit.oid} commit={commit} />
    </div>
  );
}

export function Inspector() {
  const selected = useHistory((s) => s.selected);
  const row = useHistory((s) => s.layout?.rows.find((r) => r.commit.oid === s.selected));
  const hit = useHistory((s) => s.results?.hits.find((h) => h.commit.oid === s.selected));
  // A search result may be older than what the graph has loaded.
  const shown =
    row ??
    (hit && {
      commit: hit.commit,
      lane: 0,
      color: 0,
      line: -1,
      branch: null,
      edges: [],
      width: 1,
    });
  return (
    <section
      aria-label={words.label}
      tabIndex={-1}
      id="commit-inspector"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-outline-variant bg-surface-low"
    >
      {selected === WORKING ? (
        <Working />
      ) : shown ? (
        <>
          <div className="flex justify-end px-2 pt-2 -mb-3">
            <Button
              variant="ghost"
              size="icon"
              aria-label={words.close}
              onClick={() => useHistory.getState().select(null)}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </div>
          <Details row={shown} />
        </>
      ) : (
        <p className="m-auto p-6 text-center text-on-surface-variant">{words.empty}</p>
      )}
    </section>
  );
}
