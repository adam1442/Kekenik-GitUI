import { revealHidden } from "@/git/bytes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { useHistory } from "@/stores/history";
import { cn } from "@/utils/cn";
import { fullDate, initials, relativeTime, shortHash } from "./format";

export function SearchResults() {
  const results = useHistory((s) => s.results)!;
  const selected = useHistory((s) => s.selected);
  const words = t.history;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-outline-variant bg-surface-lowest">
      <p
        className="border-b border-outline-variant bg-surface-low px-3 py-2 text-label-md"
        role="status"
      >
        {results.hits.length
          ? words.results(results.hits.length)
          : words.noResults(results.query)}
        {results.limited && (
          <span className="ms-2 text-on-surface-variant">{words.moreResults}</span>
        )}
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {results.hits.map(({ commit, matches }) => (
          <li
            key={commit.oid}
            className={cn(
              "flex items-center gap-3 border-b border-outline-variant/40 px-3 py-2",
              commit.oid === selected &&
                "bg-secondary-container text-on-secondary-container",
            )}
          >
            <button
              type="button"
              aria-pressed={commit.oid === selected}
              onClick={() => useHistory.getState().select(commit.oid)}
              className="flex min-w-0 flex-1 items-center gap-3 text-start"
            >
              <span
                title={commit.authorName}
                className="grid size-6 shrink-0 place-items-center rounded-full border border-outline-variant bg-surface-highest text-[10px] font-bold text-on-surface"
              >
                {initials(commit.authorName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate" dir="auto">
                  {revealHidden(commit.subject)}
                </span>
                <span className="truncate text-body-sm opacity-75">
                  <code className="font-mono">{shortHash(commit.oid)}</code> ·{" "}
                  {commit.authorName} ·{" "}
                  <time title={fullDate(commit.authorDate)}>
                    {relativeTime(commit.authorDate)}
                  </time>{" "}
                  · {matches.map((m) => words.matched[m]).join(", ")}
                </span>
              </span>
            </button>
            <Button
              variant="ghost"
              onClick={() =>
                void useHistory
                  .getState()
                  .show(commit.oid)
                  .then((found) => !found && toast(words.notInGraph))
              }
            >
              {words.showInGraph}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
