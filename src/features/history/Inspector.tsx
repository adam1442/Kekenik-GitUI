/** Everything about the selected commit: message, parents and files. */
import { revealHidden } from "@/git/bytes";
import { ChevronRight, Copy, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { errorCopy } from "@/components/ErrorNotice";
import { commitFiles, type Commit, type CommitFile } from "@/git";
import { displayPath } from "@/git/bytes";
import { branchName, laneVar, type GraphRow } from "@/git/graph";
import { StatusBadge } from "@/features/changes/FileList";
import { currentRepo } from "@/features/changes/operations";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { useHistory, WORKING } from "@/stores/history";
import { cn } from "@/utils/cn";
import { fullDate, initials, relativeTime, shortHash } from "./format";
import { FileFilter, groupOf, type FileGroup } from "./FileFilter";
import { commitMenu, inCurrentBranch } from "./menu";

const words = t.inspector;
const failure = (error: unknown) => errorCopy(toPlatformError(error).code).title;

function Working() {
  const changes = useApp((s) => s.repository?.changes) ?? [];
  const [group, setGroup] = useState<FileGroup | null>(null);
  // A refresh can empty the chosen group; then every file is shown again.
  const filtered = changes.filter((c) => groupOf(c.kind) === group);
  const listed = filtered.length ? filtered : changes;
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
      <FileFilter
        kinds={changes.map((c) => c.kind)}
        value={filtered.length ? group : null}
        onChange={setGroup}
      />
      <ul className="min-h-0 overflow-y-auto">
        {listed.slice(0, 200).map((change) => (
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
  const [error, setError] = useState("");
  const [group, setGroup] = useState<FileGroup | null>(null);
  const opened = useHistory((s) =>
    s.opened?.commit.oid === commit.oid ? s.opened.file.path : null,
  );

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

  if (error) return <p className="p-4 text-error">{error}</p>;
  if (!files) return <p className="p-4 text-on-surface-variant">{words.loadingFiles}</p>;

  return (
    <>
      <div className="flex flex-col gap-2 border-t border-outline-variant px-4 pt-3 pb-2">
        <h3 className="text-label-md">{words.files(files.length)}</h3>
        {files.length ? (
          <FileFilter
            kinds={files.map((f) => f.kind)}
            value={group}
            onChange={setGroup}
          />
        ) : (
          <p className="text-body-sm text-on-surface-variant">{words.noFiles}</p>
        )}
      </div>
      {commit.parents.length > 1 && (
        <p className="px-4 pb-1 text-body-sm text-on-surface-variant">
          {words.mergeFiles}
        </p>
      )}
      <ul className="shrink-0 px-3 pb-2">
        {files
          .filter((item) => !group || groupOf(item.kind) === group)
          .map((item) => (
            <li key={item.path}>
              <button
                type="button"
                aria-pressed={item.path === opened}
                onClick={() => useHistory.getState().openFile(commit, item)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm border px-3 py-1.5 text-start",
                  item.path === opened
                    ? "border-primary/50 bg-secondary-container text-on-secondary-container"
                    : "border-transparent hover:bg-surface-high",
                )}
              >
                <span
                  className="min-w-0 flex-1 truncate font-mono text-mono-md"
                  dir="ltr"
                >
                  {displayPath(item.path)}
                </span>
                <StatusBadge kind={item.kind} />
              </button>
            </li>
          ))}
      </ul>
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

export function Inspector({
  collapsed,
  onToggle,
}: {
  /** The panel is folded to a narrow strip. */
  collapsed: boolean;
  onToggle: () => void;
}) {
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
      {collapsed ? (
        <div className="flex justify-center p-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label={words.show}
            title={words.show}
            aria-expanded={false}
            onClick={onToggle}
          >
            <PanelRightOpen className="size-4 rtl:rotate-180" aria-hidden />
          </Button>
        </div>
      ) : (
        <>
          <div className="-mb-3 flex shrink-0 justify-end px-2 pt-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={words.close}
              title={words.close}
              aria-expanded
              onClick={onToggle}
            >
              <PanelRightClose className="size-4 rtl:rotate-180" aria-hidden />
            </Button>
          </div>
          {selected === WORKING ? (
            <Working />
          ) : shown ? (
            <Details row={shown} />
          ) : (
            <p className="m-auto p-6 text-center text-on-surface-variant">
              {words.empty}
            </p>
          )}
        </>
      )}
    </section>
  );
}
