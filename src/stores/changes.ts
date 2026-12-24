import { create } from "zustand";
import type { FileChange } from "@/git/types";
import type { PlatformError } from "@/platform/types";

export type ChangesDialog =
  | { kind: "discard"; changes: FileChange[] }
  | { kind: "discard-part"; lines: number; confirm: () => void }
  | { kind: "history"; path: string }
  | { kind: "error"; error: PlatformError }
  | { kind: "force-push" };

interface ChangesState {
  /** Path of the file whose diff is shown. */
  selected: string | null;
  filter: string;
  dialog: ChangesDialog | null;
  /** Local Git actions still running. */
  working: number;
  /** A download or upload is running. */
  syncing: boolean;
  /** Raised to move the keyboard focus to the commit box or the file list. */
  focus: { target: "commit" | "files"; request: number } | null;
  select(path: string | null): void;
  show(dialog: ChangesDialog | null): void;
  focusOn(target: "commit" | "files"): void;
}

export const useChanges = create<ChangesState>()((set, get) => ({
  selected: null,
  filter: "",
  dialog: null,
  working: 0,
  syncing: false,
  focus: null,
  select: (selected) => set({ selected }),
  show: (dialog) => set({ dialog }),
  focusOn: (target) =>
    set({ focus: { target, request: (get().focus?.request ?? 0) + 1 } }),
}));
