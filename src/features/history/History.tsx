/** The History screen: header, legend, search, graph and inspector. */
import { Compass, GitMerge, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { ErrorText } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import type { Ref } from "@/git";
import { laneVar } from "@/git/graph";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useHistory, WORKING } from "@/stores/history";
import { cn } from "@/utils/cn";
import { CommitDialogs } from "./CommitDialogs";
import { FileChanges } from "./FileChanges";
import { GraphTable } from "./GraphTable";
import { Inspector } from "./Inspector";
import { SearchResults } from "./SearchResults";

const words = t.history;
const LEGEND = 6;
const SELECT =
  "h-8 max-w-56 rounded-sm border border-outline-variant bg-surface-lowest px-2 text-label-md outline-none focus:border-primary";

function SearchBox() {
  const [text, setText] = useState(() => useHistory.getState().results?.query ?? "");
  const searching = useHistory((s) => s.searching);
  const input = useRef<HTMLInputElement>(null);

  // Only typing searches; showing this box must not clear anything.
  const typed = useRef(false);
  const change = (value: string) => {
    typed.current = true;
    setText(value);
  };

  useEffect(() => {
    if (!typed.current) return;
    // Waits for a pause in typing before asking Git.
    const timer = setTimeout(() => void useHistory.getState().search(text), 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The physical key, so it works on every keyboard layout.
      if ((event.ctrlKey || event.metaKey) && event.code === "KeyF") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex h-8 w-64 items-center gap-2 rounded-sm border border-outline-variant bg-surface-lowest px-2 focus-within:border-primary">
      <Search className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
      <input
        ref={input}
        aria-label={words.searchLabel}
        aria-busy={searching}
        placeholder={searching ? words.searching : words.search}
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && change("")}
        className="min-w-0 flex-1 bg-transparent outline-none"
      />
      {text && (
        <button type="button" aria-label={words.clearSearch} onClick={() => change("")}>
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function BranchFilter({ refs }: { refs: Ref[] }) {
  const filter = useHistory((s) => s.filter);
  const branches = refs.filter(
    (r) => r.type !== "tag" && !/^refs\/remotes\/[^/]+\/HEAD$/.test(r.fullName),
  );
  return (
    <select
      aria-label={words.filterLabel}
      title={words.filterHint}
      className={SELECT}
      value={filter ?? ""}
      onChange={(e) => useHistory.getState().setFilter(e.target.value || null)}
    >
      <option value="">
        {words.allBranches(branches.filter((r) => r.type === "branch").length)}
      </option>
      {branches.map((ref) => (
        <option key={ref.fullName} value={ref.fullName}>
          {ref.name}
        </option>
      ))}
    </select>
  );
}

export function History() {
  const repository = useApp((s) => s.repository)!;
  const layout = useHistory((s) => s.layout);
  const path = useHistory((s) => s.path);
  const refs = useHistory((s) => s.refs);
  const hasMore = useHistory((s) => s.hasMore);
  const loading = useHistory((s) => s.loading);
  const error = useHistory((s) => s.error);
  const results = useHistory((s) => s.results);
  const opened = useHistory((s) => s.opened);
  const [highlight, setHighlight] = useState<number | null>(null);

  // Every refresh of the project looks for new commits and moved branches.
  useEffect(() => {
    void useHistory.getState().load(repository);
  }, [repository]);

  const rows = path === repository.path ? layout?.rows : undefined;
  const lanes = useMemo(() => {
    const found = new Map<string, { color: number; line: number }>();
    for (const row of rows ?? []) {
      if (row.branch && !found.has(row.branch)) {
        found.set(row.branch, { color: row.color, line: row.line });
      }
    }
    return [...found];
  }, [rows]);
  const count = (rows?.length ?? 0) - (rows?.[0]?.commit.oid === WORKING ? 1 : 0);

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-2"
      onKeyDown={(e) => {
        // Dialogs and menus use Escape for themselves.
        if (e.key !== "Escape" || e.defaultPrevented || !opened) return;
        if ((e.target as Element).closest("[role=dialog], [role=menu]")) return;
        useHistory.getState().closeFile();
      }}
    >
      <header className="flex shrink-0 flex-col gap-2 rounded-md border border-outline-variant bg-surface-low p-4 short:py-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-60 flex-1">
            <h1 className="flex items-center gap-2 text-headline-md">
              {words.title}
              {rows && (
                <span className="rounded-full bg-secondary-container px-2 text-label-sm leading-5 text-on-secondary-container">
                  {words.count(count, hasMore)}
                </span>
              )}
            </h1>
            <p className="text-body-sm text-on-surface-variant short:hidden">
              {words.subtitle}
            </p>
          </div>
          <SearchBox key={repository.path} />
          <BranchFilter refs={refs} />
        </div>
        <div className="flex items-center gap-3 text-body-sm">
          <div className="flex min-w-0 flex-1 items-center gap-x-4 overflow-x-auto py-0.5 whitespace-nowrap">
            <span className="text-label-md text-on-surface-variant">{words.lanes}</span>
            {lanes.slice(0, LEGEND).map(([name, { color, line }]) => (
              <button
                key={name}
                type="button"
                className="flex items-center gap-1.5 font-mono"
                onMouseEnter={() => setHighlight(line)}
                onMouseLeave={() => setHighlight(null)}
                onFocus={() => setHighlight(line)}
                onBlur={() => setHighlight(null)}
                onClick={() => {
                  const row = rows?.find((r) => r.line === line);
                  if (row) void useHistory.getState().show(row.commit.oid);
                }}
              >
                <span
                  className="size-3 rounded-full"
                  style={{ background: laneVar(color) }}
                />
                <span className="max-w-40 truncate">{name}</span>
              </button>
            ))}
            {lanes.length > LEGEND && (
              <span className="text-on-surface-variant">
                {words.moreLanes(lanes.length - LEGEND)}
              </span>
            )}
            <span className="flex items-center gap-1.5 border-s border-outline-variant ps-3 text-on-surface-variant">
              <GitMerge className="size-4 text-primary" aria-hidden />
              {words.mergePoint}
            </span>
          </div>
          <Button
            variant="ghost"
            title={words.next}
            className="shrink-0 border-primary/40 bg-secondary-container text-on-secondary-container"
            onClick={() => useApp.getState().setView("changes")}
          >
            <Compass className="size-4" aria-hidden />
            <span className="max-xl:hidden">{words.next}</span>
            <span className="xl:hidden">{words.nextShort}</span>
          </Button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-md border border-error/60 bg-surface-low p-3"
        >
          <ErrorText error={error} />
          <Button onClick={() => void useHistory.getState().load(repository, true)}>
            {t.gitFixes.retry}
          </Button>
        </div>
      )}

      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel id="graph" minSize={320}>
          <div className="relative h-full">
            {/* Only hidden, so the graph keeps its scroll position. */}
            <div className={cn("h-full", opened && "invisible")} inert={!!opened}>
              {results ? (
                <SearchResults />
              ) : rows?.length ? (
                <GraphTable key={repository.path} highlight={highlight} />
              ) : (
                <div className="grid h-full place-items-center rounded-md border border-outline-variant bg-surface-lowest p-6 text-center">
                  {loading || (!rows && !error) ? (
                    <p className="text-on-surface-variant">{words.loading}</p>
                  ) : error ? null : (
                    <div>
                      <h2 className="text-title-md">{words.empty}</h2>
                      <p className="text-on-surface-variant">{words.emptyBody}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            {opened && (
              <div className="absolute inset-0">
                <FileChanges
                  key={`${opened.commit.oid}:${opened.file.path}`}
                  commit={opened.commit}
                  file={opened.file}
                />
              </div>
            )}
          </div>
        </Panel>
        <Separator
          aria-label={t.sidebar.resize}
          className="w-2 rounded-full transition-colors hover:bg-primary/40"
        />
        <Panel
          id="inspector"
          defaultSize={340}
          minSize={260}
          maxSize="55%"
          groupResizeBehavior="preserve-pixel-size"
        >
          <Inspector />
        </Panel>
      </Group>
      <CommitDialogs />
    </div>
  );
}
