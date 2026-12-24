import { create } from "zustand";
import {
  getUser,
  GitHubError,
  listRepositories,
  type GitHubRepository,
  type GitHubUser,
  type RepositoryFilter,
} from "@/github/api";
import type { Platform, PlatformError, TokenMode, TokenStatus } from "@/platform/types";
import { toPlatformError } from "./app";

export const toGitHubError = (error: unknown): PlatformError =>
  error instanceof GitHubError
    ? { code: error.code, detail: error.detail }
    : toPlatformError(error);

/** Stops "load everything for search" on enormous accounts. */
const MAX_PAGES = 20;

export interface RepositoryList {
  items: GitHubRepository[];
  page: number;
  more: boolean;
}

interface GitHubState {
  status: TokenStatus | null;
  user: GitHubUser | null;
  lists: Partial<Record<RepositoryFilter, RepositoryList>>;
  busy: boolean;
  loading: boolean;
  error: PlatformError | null;
  /** A failure while listing repositories. */
  listError: PlatformError | null;
  /** Reads what is stored; no network. */
  readStatus(platform: Platform): Promise<void>;
  /** Looks up who the stored token belongs to. */
  verify(platform: Platform): Promise<void>;
  signIn(
    platform: Platform,
    token: string,
    mode: TokenMode,
    passphrase: string,
  ): Promise<void>;
  unlock(platform: Platform, passphrase: string): Promise<void>;
  signOut(platform: Platform): Promise<void>;
  /** Loads the next page; with `everything`, all remaining ones. */
  load(platform: Platform, filter: RepositoryFilter, everything?: boolean): Promise<void>;
}

export const useGitHub = create<GitHubState>()((set, get) => {
  /** Counts sign-ins and sign-outs, so late answers of an old account are dropped. */
  let session = 0;

  async function act(task: () => Promise<void>) {
    if (get().busy) return;
    set({ busy: true, error: null });
    try {
      await task();
    } catch (error) {
      set({ error: toGitHubError(error) });
    }
    set({ busy: false });
  }

  async function identify(platform: Platform) {
    const user = await getUser(platform.github);
    session += 1;
    set({ user, lists: {}, listError: null });
  }

  return {
    status: null,
    user: null,
    lists: {},
    busy: false,
    loading: false,
    error: null,
    listError: null,
    async readStatus(platform) {
      try {
        set({ status: await platform.system.token.status() });
      } catch (error) {
        set({ error: toGitHubError(error) });
      }
    },
    verify: (platform) => act(() => identify(platform)),
    signIn: (platform, token, mode, passphrase) =>
      act(async () => {
        const { token: vault } = platform.system;
        set({ status: await vault.save(token.trim(), mode, passphrase) });
        try {
          await identify(platform);
        } catch (error) {
          // A token GitHub refuses is not worth keeping.
          if (error instanceof GitHubError && error.code === "github-token") {
            set({ status: await vault.forget() });
          }
          throw error;
        }
      }),
    unlock: (platform, passphrase) =>
      act(async () => {
        set({ status: await platform.system.token.unlock(passphrase) });
        await identify(platform);
      }),
    signOut: (platform) =>
      act(async () => {
        const status = await platform.system.token.forget();
        session += 1;
        set({ status, user: null, lists: {}, listError: null });
      }),
    async load(platform, filter, everything = false) {
      if (get().loading) return;
      const started = session;
      set({ loading: true, listError: null });
      try {
        for (;;) {
          const list = get().lists[filter] ?? { items: [], page: 0, more: true };
          if (!list.more || list.page >= MAX_PAGES) break;
          const next = await listRepositories(platform.github, filter, list.page + 1);
          if (started !== session) break;
          set({
            lists: {
              ...get().lists,
              [filter]: {
                items: [...list.items, ...next.items],
                page: list.page + 1,
                more: next.more,
              },
            },
          });
          if (!everything) break;
        }
      } catch (error) {
        set({ listError: toGitHubError(error) });
      }
      set({ loading: false });
    },
  };
});
