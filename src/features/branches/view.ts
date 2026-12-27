import { create } from "zustand";

/** Which tab of the Branches view is shown. */
export const useBranchesView = create<{ tab: "branches" | "tags" }>()(() => ({
  tab: "branches",
}));
