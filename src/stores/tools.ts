/** Which advanced tool is open, and what it was opened with. */
import { create } from "zustand";
import { useApp } from "./app";

export const TOOLS = [
  "rebase",
  "reset",
  "cherry-pick",
  "time-machine",
  "file",
  "compare",
  "remotes",
  "ignore",
  "submodules",
  "lfs",
  "pull-request",
] as const;
export type ToolId = (typeof TOOLS)[number];

export interface ToolTarget {
  path?: string;
  tab?: "history" | "blame";
  revision?: string;
}

export const useTools = create<{ tool: ToolId | null; target: ToolTarget }>()(() => ({
  tool: null,
  target: {},
}));

export function openTool(tool: ToolId, target: ToolTarget = {}) {
  useTools.setState({ tool, target });
  useApp.getState().showScreen("main");
  useApp.getState().setView("tools");
}

// A file or commit of one project means nothing in another.
useApp.subscribe((state, previous) => {
  const before = previous.repository?.path;
  if (before && state.repository?.path !== before) {
    useTools.setState({ tool: null, target: {} });
  }
});
