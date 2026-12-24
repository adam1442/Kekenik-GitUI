/**
 * Argument builders. Anything added here must also be allowed by the Rust
 * allowlist in `src-tauri/src/git.rs`.
 */
export const statusArgs = () => [
  "status",
  "--porcelain=v2",
  "--branch",
  "-z",
  "--untracked-files=all",
];

export const localBranchArgs = () => [
  "for-each-ref",
  "--format=%(refname:short)",
  "refs/heads",
];

export const remoteListArgs = () => ["remote"];

export const fetchArgs = (remote: string) => ["fetch", "--prune", "--progress", remote];
