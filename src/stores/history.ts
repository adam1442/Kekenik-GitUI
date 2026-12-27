import { create } from "zustand";
import {
  listRefs,
  log,
  searchHistory,
  type Commit,
  type CommitFile,
  type Ref,
  type RepositorySnapshot,
  type SearchHit,
} from "@/git";
import { appendCommits, createLayout, isMainRef, type LayoutState } from "@/git/graph";
import type { PlatformError } from "@/platform/types";
import { toPlatformError, useApp } from "./app";

/** The oid of the row for changes that are not committed yet. */
export const WORKING = "WORKING";
export const FIRST_PAGE = 500;
export const PAGE = 2000;

interface Results {
  query: string;
  hits: SearchHit[];
  limited: boolean;
}

interface HistoryState {
  path: string | null;
  /** Full name of the only branch shown, or every branch. */
  filter: string | null;
  refs: Ref[];
  layout: LayoutState<Commit> | null;
  hasMore: boolean;
  loading: boolean;
  error: PlatformError | null;
  signature: string;
  selected: string | null;
  /** Chosen by the user, so its lane is emphasised. */
  picked: boolean;
  /** Asks the table to scroll to a commit. */
  reveal: { oid: string; request: number } | null;
  results: Results | null;
  searching: boolean;
  /** The file whose changes cover the graph. */
  opened: { commit: Commit; file: CommitFile } | null;
  openFile(commit: Commit, file: CommitFile): void;
  closeFile(): void;
  load(repository: RepositorySnapshot, force?: boolean): Promise<void>;
  loadMore(): Promise<void>;
  setFilter(filter: string | null): void;
  select(oid: string | null): void;
  /** Selects a commit and scrolls to it, loading older pages as needed. */
  show(oid: string): Promise<boolean>;
  search(query: string): Promise<void>;
}

const context = () => {
  const { platform, repository } = useApp.getState();
  return platform && repository ? { git: platform.git, path: repository.path } : null;
};

/** Raised by every reload, so that older reads are thrown away. */
let generation = 0;
let paging: Promise<void> | null = null;
let searching: AbortController | null = null;

const revisionsOf = (filter: string | null) => (filter ? [filter] : undefined);

/** The changes that are not committed yet, placed above the checked-out commit. */
function workingCommit(repository: RepositorySnapshot): Commit {
  return {
    oid: WORKING,
    parents: repository.head ? [repository.head] : [],
    refs: repository.branch ? [`refs/heads/${repository.branch}`] : [],
    authorName: "",
    authorEmail: "",
    authorDate: "",
    committerName: "",
    committerDate: "",
    subject: "",
    body: "",
  };
}

export const useHistory = create<HistoryState>()((set, get) => ({
  path: null,
  filter: null,
  refs: [],
  layout: null,
  hasMore: false,
  loading: false,
  error: null,
  signature: "",
  selected: null,
  picked: false,
  reveal: null,
  results: null,
  searching: false,
  opened: null,

  openFile: (commit, file) => set({ opened: { commit, file } }),
  closeFile: () => set({ opened: null }),

  async load(repository, force = false) {
    const repo = context();
    if (!repo || repository.path !== repo.path) return;
    if (get().path !== repository.path) {
      generation++;
      set({
        path: repository.path,
        filter: null,
        refs: [],
        layout: null,
        selected: null,
        picked: false,
        results: null,
        opened: null,
        signature: "",
        error: null,
      });
    }
    try {
      const refs = await listRefs(repo);
      let { filter } = get();
      // The filtered branch was deleted.
      if (filter && !refs.some((r) => r.fullName === filter)) filter = null;
      const signature = JSON.stringify([
        repository.path,
        filter,
        repository.head,
        repository.branch,
        repository.changes.length > 0,
        refs.map((r) => `${r.fullName} ${r.oid}`),
      ]);
      if (!force && signature === get().signature) {
        set({ refs });
        return;
      }
      const request = ++generation;
      set({ loading: true, signature, filter });
      // Keep what was already scrolled through.
      const loaded = get().layout?.rows.length ?? 0;
      const limit = Math.min(10_000, Math.max(FIRST_PAGE, loaded));
      const page = await log(repo, {
        all: !filter,
        revisions: revisionsOf(filter),
        limit,
        byDate: true,
      });
      if (request !== generation) return;

      const tip = refs.find((r) => r.fullName === filter)?.oid;
      const mains = tip
        ? [tip]
        : refs.filter((r) => isMainRef(r.fullName)).map((r) => r.oid);
      const primary = new Set(
        mains.length ? mains : repository.head ? [repository.head] : [],
      );
      const commits = [...page.commits];
      const onFilter = !filter || filter === `refs/heads/${repository.branch}`;
      if (repository.changes.length && onFilter) {
        if (repository.head && primary.has(repository.head)) primary.add(WORKING);
        commits.unshift(workingCommit(repository));
      }
      // On opening, the checked-out commit is described.
      const initial = get().layout ? null : (repository.head ?? null);
      const selected = get().selected ?? initial;
      set({
        refs,
        layout: appendCommits(createLayout<Commit>(primary), commits),
        hasMore: page.hasMore,
        loading: false,
        error: null,
        selected: selected === WORKING && !repository.changes.length ? null : selected,
      });
    } catch (error) {
      set({ loading: false, error: toPlatformError(error), signature: "" });
    }
  },

  loadMore() {
    if (paging) return paging;
    const repo = context();
    const { layout, hasMore, filter, loading } = get();
    if (!repo || !layout || !hasMore || loading) return Promise.resolve();
    const request = generation;
    const skip = layout.rows.filter((r) => r.commit.oid !== WORKING).length;
    paging = log(repo, {
      all: !filter,
      revisions: revisionsOf(filter),
      skip,
      limit: PAGE,
      byDate: true,
    })
      .then((page) => {
        if (request !== generation) return;
        set({
          layout: appendCommits(get().layout!, page.commits),
          hasMore: page.hasMore && page.commits.length > 0,
          error: null,
        });
      })
      .catch((error) => {
        if (request === generation) set({ error: toPlatformError(error) });
      })
      .finally(() => (paging = null));
    return paging;
  },

  setFilter(filter) {
    set({ filter, layout: null, selected: null, results: null, opened: null });
    const { repository } = useApp.getState();
    if (repository) void get().load(repository);
  },

  select: (selected) =>
    set((state) => ({
      selected,
      picked: selected !== null,
      // The open changes belong to one commit.
      opened: state.opened?.commit.oid === selected ? state.opened : null,
    })),

  async show(oid) {
    const { path } = get();
    const found = () => get().layout?.rows.some((r) => r.commit.oid === oid);
    while (!found() && get().path === path) {
      if (get().loading) {
        // A reload is running; asking for a page now would spin without pause.
        await new Promise((resolve) => setTimeout(resolve, 50));
        continue;
      }
      if (!get().hasMore) break;
      const before = get().layout?.rows.length;
      await get().loadMore();
      // A failed or useless page must not be asked for again and again.
      if (!get().loading && get().layout?.rows.length === before) break;
    }
    if (!found()) return false;
    set({
      selected: oid,
      picked: true,
      results: null,
      opened: null,
      reveal: { oid, request: (get().reveal?.request ?? 0) + 1 },
    });
    return true;
  },

  async search(query) {
    searching?.abort();
    const repo = context();
    if (!repo || !query.trim()) {
      set({ results: null, searching: false });
      return;
    }
    const controller = (searching = new AbortController());
    set({ searching: true });
    try {
      const found = await searchHistory(repo, query, {
        revisions: revisionsOf(get().filter),
        signal: controller.signal,
      });
      if (controller === searching) {
        set({ results: { query, ...found }, searching: false, error: null });
      }
    } catch (error) {
      if (controller === searching) {
        set({ searching: false, error: toPlatformError(error) });
      }
    }
  },
}));
