import { GitBranch } from "lucide-react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { INPUT } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { currentRepo, errorToast } from "@/features/changes/operations";
import { isValidRefName } from "@/git";
import { branchOverview, type Overview } from "@/git/overview";
import type { Ref } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";
import { lookAt, rename } from "./actions";
import { BranchList, dotColor } from "./BranchList";
import { BranchMenu, type MenuTarget } from "./BranchMenu";
import { Cards } from "./Cards";
import { Tags } from "./Tags";

const words = t.branches;

export const useBranchesView = create<{ tab: "branches" | "tags" }>()(() => ({
  tab: "branches",
}));

function RenameDialog({ branch, onClose }: { branch: string; onClose: () => void }) {
  const [name, setName] = useState(branch);
  return (
    <Dialog title={words.rename} description={words.renameHint} onClose={onClose}>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
          void rename(branch, name);
        }}
      >
        <input
          aria-label={words.renameTo}
          value={name}
          onChange={(e) => setName(e.target.value.trim())}
          dir="ltr"
          className={cn(INPUT, "font-mono")}
        />
        <Button
          type="submit"
          size="lg"
          variant="primary"
          disabled={!isValidRefName(name) || name === branch}
        >
          {words.rename}
        </Button>
      </form>
    </Dialog>
  );
}

export function Branches() {
  const repository = useApp((s) => s.repository)!;
  const tab = useBranchesView((s) => s.tab);
  const [loaded, setLoaded] = useState<{ path: string; overview: Overview } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  // A new snapshot follows every action and every change seen on disk.
  useEffect(() => {
    const repo = currentRepo();
    if (!repo) return;
    let live = true;
    void branchOverview(repo).then(
      (overview) => live && setLoaded({ path: repo.path, overview }),
      (error) => errorToast(error),
    );
    return () => void (live = false);
  }, [repository]);

  if (!repository.head) {
    return (
      <EmptyState icon={GitBranch} title={words.emptyTitle} body={words.emptyBody} />
    );
  }
  if (loaded?.path !== repository.path) return null;
  const { overview } = loaded;
  const branches = overview.refs.filter((r) => r.type !== "tag");
  const tags = overview.refs.filter((r) => r.type === "tag").reverse();
  const needle = filter.trim().toLowerCase();
  const visible = branches.filter((b) => b.name.toLowerCase().includes(needle));
  const selected: Ref | undefined =
    branches.find((b) => b.fullName === chosen) ??
    branches.find((b) => b.current) ??
    branches[0];

  const tabs = (
    <div className="flex gap-1" role="tablist">
      {(["branches", "tags"] as const).map((id) => (
        <Button
          key={id}
          role="tab"
          aria-selected={tab === id}
          variant={tab === id ? "secondary" : "ghost"}
          onClick={() => useBranchesView.setState({ tab: id })}
        >
          {id === "tags" ? `${t.tags.tab} (${tags.length})` : words.title}
        </Button>
      ))}
    </div>
  );

  if (tab === "tags") {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        {tabs}
        <div className="min-h-0 flex-1">
          <Tags tags={tags} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {tabs}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(15rem,2fr)_minmax(0,3fr)] gap-2">
        <section className="island flex min-h-0 flex-col overflow-hidden">
          <header className="flex flex-col gap-2 border-b border-outline-variant p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-title-md">{words.title}</h1>
                <p className="text-body-sm text-on-surface-variant">{words.subtitle}</p>
              </div>
              <span className="shrink-0 rounded-full bg-surface-highest px-2 text-label-sm leading-5">
                {words.total(branches.length)}
              </span>
            </div>
            <input
              type="search"
              aria-label={words.filter}
              placeholder={words.filter}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className={cn(INPUT, "h-8")}
            />
          </header>
          {!visible.length && (
            <p className="p-3 text-on-surface-variant">{words.noMatch}</p>
          )}
          <BranchList
            branches={visible}
            overview={overview}
            selected={selected?.fullName}
            onSelect={setChosen}
            onMenu={(branch, x, y) => {
              setChosen(branch.fullName);
              setMenu({ branch, x, y });
            }}
          />
          <p className="border-t border-outline-variant p-2 text-body-sm text-on-surface-variant">
            {words.dragHint}
          </p>
        </section>
        {selected && (
          <section className="island flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
            <header className="border-b border-outline-variant pb-3">
              <h2 className="flex flex-wrap items-center gap-2 text-headline-md">
                <span
                  className={cn("size-3 rounded-full", dotColor(selected.name))}
                  aria-hidden
                />
                {words.actionsFor}
                <span className="font-mono break-all text-git-modified" dir="ltr">
                  {selected.name}
                </span>
              </h2>
              <p className="text-body-sm text-on-surface-variant">{words.actionsHint}</p>
            </header>
            <Cards key={selected.fullName} selected={selected} refs={overview.refs} />
            <details className="rounded-sm border border-outline-variant p-3">
              <summary className="cursor-pointer text-label-lg">{words.advanced}</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                {selected.type === "branch" && (
                  <Button
                    title={words.renameHint}
                    onClick={() => setRenaming(selected.name)}
                  >
                    {words.rename}
                  </Button>
                )}
                <Button title={words.detachHint} onClick={() => void lookAt(selected)}>
                  {words.detach}
                </Button>
              </div>
            </details>
          </section>
        )}
      </div>
      {menu && (
        <BranchMenu
          target={menu}
          refs={overview.refs}
          onRename={setRenaming}
          onClose={() => setMenu(null)}
        />
      )}
      {renaming && <RenameDialog branch={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}
