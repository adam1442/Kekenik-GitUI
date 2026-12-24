import { create } from "zustand";
import type { Updater, UpdateStatus } from "@/platform/types";
import { toPlatformError } from "@/stores/app";

type Release = NonNullable<UpdateStatus["available"]>;
export type UpdatePhase =
  "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing";

interface UpdateState {
  phase: UpdatePhase;
  release: Release | null;
  supported: boolean;
  received: number;
  /** Shown beside the step that failed, which can be repeated. */
  error: { code: string; detail: string } | null;
  check(updater: Updater): Promise<void>;
  download(updater: Updater): Promise<void>;
  install(updater: Updater): Promise<void>;
}

const busy: UpdatePhase[] = ["checking", "downloading", "installing"];

/** Kept outside the screen, so that a download continues while browsing. */
export const useUpdate = create<UpdateState>()((set, get) => ({
  phase: "idle",
  release: null,
  supported: true,
  received: 0,
  error: null,
  async check(updater) {
    if (busy.includes(get().phase)) return;
    set({ phase: "checking", error: null, release: null });
    try {
      const { available, supported } = await updater.check();
      set({ phase: available ? "available" : "current", release: available, supported });
    } catch (error) {
      set({ phase: "idle", error: toPlatformError(error) });
    }
  },
  async download(updater) {
    if (get().phase !== "available") return;
    set({ phase: "downloading", received: 0, error: null });
    try {
      await updater.download((received) => set({ received }));
      set({ phase: "ready" });
    } catch (error) {
      const failure = toPlatformError(error);
      set({
        phase: "available",
        error: failure.code === "cancelled" ? null : failure,
      });
    }
  },
  async install(updater) {
    if (get().phase !== "ready") return;
    set({ phase: "installing", error: null });
    try {
      await updater.install();
    } catch (error) {
      set({ phase: "ready", error: toPlatformError(error) });
    }
  },
}));
