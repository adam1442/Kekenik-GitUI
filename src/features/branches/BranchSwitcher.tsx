/** The title bar's branch drop-down: pick a branch to switch to it. */
import { Check, ChevronDown, GitBranch } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { currentRepo, errorToast } from "@/features/changes/operations";
import { listRefs } from "@/git/branches";
import type { Ref } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useRepoState } from "@/stores/repo-state";
import { switchTo, splitRemote } from "./actions";
import { dotColor } from "./dots";
import { useBranchesView } from "./view";

const words = t.titleBar;

/** Local branches, then server branches that have no local copy yet. */
function choices(refs: Ref[], remotes: string[], filter: string) {
  const local = refs.filter((r) => r.type === "branch");
  const names = new Set(local.map((r) => r.name));
  const remote = refs.filter(
    (r) => r.type === "remote" && !names.has(splitRemote(r.name, remotes).branch),
  );
  const needle = filter.trim().toLowerCase();
  const matches = (r: Ref) => r.name.toLowerCase().includes(needle);
  return { local: local.filter(matches), remote: remote.filter(matches) };
}

/** Typing belongs to the filter, not to the menu's type-ahead. */
function filterKeys(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Escape") return;
  event.stopPropagation();
  if (event.key !== "ArrowDown" && event.key !== "Enter") return;
  event.preventDefault();
  const menu = event.currentTarget.closest('[role="menu"]');
  const first = menu?.querySelector<HTMLElement>(
    '[role="menuitem"]:not([data-disabled])',
  );
  first?.focus();
}

export function BranchSwitcher() {
  const repository = useApp((s) => s.repository);
  const operation = useRepoState((s) =>
    s.path === repository?.path ? s.operation : null,
  );
  const [loaded, setLoaded] = useState<{ path: string; refs: Ref[] } | null>(null);
  const [filter, setFilter] = useState("");
  if (!repository) return null;

  const open = (next: boolean) => {
    if (!next) return;
    setFilter("");
    setLoaded(null);
    const repo = currentRepo();
    if (!repo) return;
    void listRefs(repo).then(
      (refs) => setLoaded({ path: repo.path, refs }),
      (error) => errorToast(error),
    );
  };

  const refs = loaded?.path === repository.path ? loaded.refs : null;
  const { local, remote } = choices(refs ?? [], repository.remotes, filter);
  const item = (branch: Ref) => {
    const current = branch.type === "branch" && branch.current;
    return (
      <DropdownMenuItem
        key={branch.fullName}
        label={branch.name}
        hint={
          current
            ? t.branches.current
            : [
                branch.ahead ? t.branches.toUpload(branch.ahead) : "",
                branch.behind ? t.branches.toDownload(branch.behind) : "",
              ]
                .filter(Boolean)
                .join(", ")
        }
        icon={
          current ? (
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          ) : (
            <span className="grid size-4 shrink-0 place-items-center" aria-hidden>
              <span className={`size-2.5 rounded-full ${dotColor(branch.name)}`} />
            </span>
          )
        }
        // Git refuses to switch while a merge or rebase is paused.
        disabled={current || operation !== null}
        onSelect={() => void switchTo(branch)}
      />
    );
  };

  return (
    <DropdownMenu onOpenChange={open}>
      <DropdownMenuTrigger asChild>
        <Button title={words.branch} className="min-w-0">
          <span
            className={`size-2.5 shrink-0 rounded-full ${dotColor(repository.branch ?? "")}`}
            aria-hidden
          />
          <span className="max-w-44 truncate font-mono text-mono-sm max-lg:max-w-28">
            {repository.branch ?? words.detached}
            {operation && ` (${words.operation[operation]})`}
          </span>
          <ChevronDown className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <input
          type="search"
          dir="ltr"
          aria-label={t.branches.filter}
          placeholder={t.branches.filter}
          className="mb-1 w-full rounded-sm border border-outline-variant bg-surface-lowest px-3 py-1.5 text-body-sm outline-none focus-visible:border-primary"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={filterKeys}
        />
        {operation && (
          <DropdownMenuLabel>{words.busy(words.operation[operation])}</DropdownMenuLabel>
        )}
        {local.length > 0 && <DropdownMenuLabel>{t.branches.local}</DropdownMenuLabel>}
        {local.map(item)}
        {remote.length > 0 && <DropdownMenuLabel>{t.branches.remote}</DropdownMenuLabel>}
        {remote.map(item)}
        {refs && local.length + remote.length === 0 && (
          <DropdownMenuLabel>
            {filter ? t.branches.noMatch : t.branches.emptyTitle}
          </DropdownMenuLabel>
        )}
        <DropdownMenuItem
          icon={<GitBranch className="mt-0.5 size-4 shrink-0" aria-hidden />}
          label={words.manage}
          hint={words.manageHint}
          onSelect={() => {
            useBranchesView.setState({ tab: "branches" });
            useApp.getState().setView("branches");
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
