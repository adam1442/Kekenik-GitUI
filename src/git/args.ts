/**
 * Argument builders: every git command line Kekenik can run is built here.
 * Each must also pass the Rust allowlist; `args.test.ts` writes the samples
 * that the Rust tests check.
 */
import { GitError } from "./errors";

/** Stops a value from being read as an option. */
export function safe(value: string): string {
  if (!value || value.startsWith("-") || value.includes("\0")) {
    throw new GitError("invalid-name", value);
  }
  return value;
}

/** A path as a pathspec that matches only itself. */
export const literal = (path: string) =>
  /[*?[\\]|^:/.test(path) ? `:(literal)${path}` : path;

const paths = (list: readonly string[]) =>
  list.length ? ["--", ...list.map(literal)] : [];

/** Paths on stdin: no length limit and nothing can be read as an option. */
export const FROM_STDIN = ["--pathspec-from-file=-", "--pathspec-file-nul"];
export const stdinPaths = (list: readonly string[]) =>
  list.map((p) => `${literal(p)}\0`).join("");

export const statusArgs = () => [
  "status",
  "--porcelain=v2",
  "--branch",
  "-z",
  "--untracked-files=all",
];

export const REF_FORMAT = [
  "%(refname)",
  "%(objectname)",
  "%(*objectname)",
  "%(upstream:short)",
  "%(upstream:track,nobracket)",
  "%(HEAD)",
  "%(creatordate:iso-strict)",
  "%(contents:subject)",
  "%(symref)",
].join("%00");

export const refArgs = (...patterns: string[]) => [
  "for-each-ref",
  `--format=${REF_FORMAT}`,
  ...patterns,
];
export const mergedRefArgs = (revision: string, ...patterns: string[]) => [
  "for-each-ref",
  "--format=%(refname)",
  `--merged=${safe(revision)}`,
  ...patterns,
];
export const localBranchArgs = () => [
  "for-each-ref",
  "--format=%(refname:short)",
  "refs/heads",
];
export const containsArgs = (oid: string) => [
  "for-each-ref",
  "--format=%(refname)",
  `--contains=${safe(oid)}`,
  "refs/remotes",
];

export const remoteListArgs = () => ["remote"];
export const remoteConfigArgs = () => [
  "config",
  "--null",
  "--get-regexp",
  "^remote\\..*\\.(url|pushurl)$",
];
export const remoteAddArgs = (name: string, url: string) => [
  "remote",
  "add",
  safe(name),
  safe(url),
];
export const remoteRemoveArgs = (name: string) => ["remote", "remove", safe(name)];
export const remoteRenameArgs = (from: string, to: string) => [
  "remote",
  "rename",
  safe(from),
  safe(to),
];
export const remoteSetUrlArgs = (name: string, url: string) => [
  "remote",
  "set-url",
  safe(name),
  safe(url),
];

export const initArgs = (branch: string) => ["init", `--initial-branch=${safe(branch)}`];
export const cloneArgs = (url: string, directory: string, branch?: string) => [
  "clone",
  "--progress",
  ...(branch ? [`--branch=${safe(branch)}`] : []),
  "--",
  safe(url),
  safe(directory),
];
export const topLevelArgs = () => ["rev-parse", "--show-toplevel"];

export const addArgs = () => ["add", ...FROM_STDIN];
export const intentToAddArgs = (path: string) => [
  "add",
  "--intent-to-add",
  ...paths([path]),
];
export const addAllArgs = () => ["add", "--all"];
export const restoreArgs = (options: {
  staged?: boolean;
  worktree?: boolean;
  source?: string;
}) => [
  "restore",
  ...(options.source ? [`--source=${safe(options.source)}`] : []),
  ...(options.staged ? ["--staged"] : []),
  ...(options.worktree ? ["--worktree"] : []),
  ...FROM_STDIN,
];
export const removeCachedArgs = () => ["rm", "--cached", "-r", "-f", "-q", ...FROM_STDIN];
export const removeArgs = () => ["rm", "-r", "-f", "-q", ...FROM_STDIN];
export const cleanArgs = (list: string[]) => ["clean", "-f", "-q", ...paths(list)];
export const applyArgs = (options: { cached?: boolean; reverse?: boolean }) => [
  "apply",
  ...(options.cached ? ["--cached"] : []),
  ...(options.reverse ? ["--reverse"] : []),
  "--whitespace=nowarn",
  "-",
];

export const commitArgs = (options: { amend?: boolean; keepMessage?: boolean }) => [
  "commit",
  ...(options.amend ? ["--amend"] : []),
  ...(options.keepMessage ? ["--no-edit"] : ["--file=-"]),
];

const DIFF_FLAGS = ["--no-ext-diff", "--no-textconv", "--no-color", "--find-renames"];
export interface DiffTarget {
  staged?: boolean;
  from?: string;
  to?: string;
  paths?: string[];
}
const target = ({ staged, from, to }: DiffTarget) => [
  ...(staged ? ["--cached"] : []),
  ...(from ? [safe(from)] : []),
  ...(to ? [safe(to)] : []),
];
/** The raw content of `revision:path`, or of the index with `:0:path`. */
export const blobArgs = (object: string) => ["cat-file", "blob", safe(object)];

export const diffArgs = (t: DiffTarget) => [
  "diff",
  ...DIFF_FLAGS,
  "--unified=3",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--submodule=short",
  ...target(t),
  ...paths(t.paths ?? []),
];
export const numstatArgs = (t: DiffTarget) => [
  "diff",
  ...DIFF_FLAGS,
  "--numstat",
  "-z",
  ...target(t),
  ...paths(t.paths ?? []),
];
export const nameStatusArgs = (t: DiffTarget) => [
  "diff",
  ...DIFF_FLAGS,
  "--name-status",
  "-z",
  ...target(t),
  ...paths(t.paths ?? []),
];
/** The id of the empty tree in this repository's hash format. */
export const emptyTreeArgs = () => ["hash-object", "-t", "tree", "--stdin"];

export const LOG_FIELDS = [
  "%H",
  "%P",
  "%an",
  "%ae",
  "%aI",
  "%cn",
  "%cI",
  "%D",
  "%s",
  "%b",
];
const LOG_FORMAT = `--format=%x1e${LOG_FIELDS.join("%x00")}%x00`;

export interface LogOptions {
  limit?: number;
  skip?: number;
  /** Every branch, remote branch and tag. */
  all?: boolean;
  revisions?: string[];
  /** History of one file, following renames. */
  follow?: string;
  /** Plain text to find in commit messages, ignoring case. */
  grep?: string;
  /** Plain text to find in the author's name or email, ignoring case. */
  author?: string;
  /** Only commits that changed a file matching one of these pathspecs. */
  files?: string[];
}
export const logArgs = (o: LogOptions) => [
  "log",
  LOG_FORMAT,
  "--decorate=full",
  "--no-show-signature",
  "--topo-order",
  `--max-count=${o.limit ?? 200}`,
  ...(o.skip ? [`--skip=${o.skip}`] : []),
  ...(o.follow !== undefined
    ? ["--follow", "--name-status", "-z", "--no-ext-diff", "--no-textconv"]
    : []),
  // `--exclude` only affects the `--all` that follows it.
  ...(o.all
    ? [
        "--exclude=refs/kekenik/*",
        "--exclude=refs/stash",
        "--exclude=refs/notes/*",
        "--all",
      ]
    : []),
  ...(o.grep || o.author ? ["--fixed-strings", "--regexp-ignore-case"] : []),
  ...(o.grep ? [`--grep=${o.grep}`] : []),
  ...(o.author ? [`--author=${o.author}`] : []),
  ...(o.revisions ?? []).map(safe),
  // `--follow` takes a file name, not a pathspec.
  ...(o.follow !== undefined ? ["--", o.follow] : []),
  ...(o.files ? ["--", ...o.files] : []),
];
export const reflogArgs = (limit: number) => [
  "log",
  "--walk-reflogs",
  "--no-show-signature",
  "--format=%H%x00%gd%x00%gs%x00%cI%x1e",
  `--max-count=${limit}`,
  "HEAD",
];
export const showArgs = (revision: string) => [
  "show",
  "--no-ext-diff",
  "--no-textconv",
  safe(revision),
];
export const blameArgs = (path: string, revision?: string) => [
  "blame",
  "--porcelain",
  "--no-textconv",
  ...(revision ? [safe(revision)] : []),
  "--",
  path,
];
export const leftRightCountArgs = (left: string, right: string) => [
  "rev-list",
  "--left-right",
  "--count",
  `${safe(left)}...${safe(right)}`,
];

export const branchCreateArgs = (name: string, start?: string) => [
  "branch",
  safe(name),
  ...(start ? [safe(start)] : []),
];
export const branchRenameArgs = (from: string, to: string) => [
  "branch",
  "--move",
  safe(from),
  safe(to),
];
export const branchDeleteArgs = (name: string, force: boolean) => [
  "branch",
  "--delete",
  ...(force ? ["--force"] : []),
  safe(name),
];
export const setUpstreamArgs = (branch: string, upstream: string | null) =>
  upstream === null
    ? ["branch", "--unset-upstream", safe(branch)]
    : ["branch", `--set-upstream-to=${safe(upstream)}`, safe(branch)];
export const switchArgs = (name: string) => ["switch", safe(name)];
export const switchCreateArgs = (name: string, start?: string, track?: boolean) => [
  "switch",
  ...(track ? ["--track"] : []),
  `--create=${safe(name)}`,
  ...(start ? [safe(start)] : []),
];
export const switchDetachArgs = (revision: string) => [
  "switch",
  "--detach",
  safe(revision),
];

export const fetchArgs = (remote: string) => [
  "fetch",
  "--prune",
  "--progress",
  safe(remote),
];
export const pushArgs = (
  remote: string,
  refspecs: string[],
  options: {
    setUpstream?: boolean;
    lease?: { ref: string; oid: string };
    delete?: boolean;
  } = {},
) => [
  "push",
  "--porcelain",
  "--progress",
  ...(options.setUpstream ? ["--set-upstream"] : []),
  // The expected commit makes this safe even if a fetch ran in between.
  ...(options.lease
    ? [`--force-with-lease=${options.lease.ref}:${options.lease.oid}`]
    : []),
  ...(options.delete ? ["--delete"] : []),
  safe(remote),
  ...refspecs.map((spec) => {
    // `+` forces and `:name` deletes without saying so.
    if (/^[+:]/.test(spec)) throw new GitError("invalid-name", spec);
    return safe(spec);
  }),
];

export type MergeStyle = "default" | "ff-only" | "no-ff" | "squash";
export const mergeArgs = (ref: string, style: MergeStyle) => [
  "merge",
  "--no-edit",
  ...(style === "default" ? [] : [`--${style}`]),
  safe(ref),
];
/** Tries a merge without touching files or the index (Git 2.38 or newer). */
export const mergeTreeArgs = (ours: string, theirs: string) => [
  "merge-tree",
  "--write-tree",
  "--name-only",
  "--no-messages",
  "-z",
  safe(ours),
  safe(theirs),
];
export const rebaseArgs = (upstream: string) => ["rebase", safe(upstream)];
export const cherryPickArgs = (oids: string[], mainline?: number) => [
  "cherry-pick",
  ...(mainline ? [`--mainline=${mainline}`] : []),
  ...oids.map(safe),
];
/** Applies a commit to the index without committing, to combine commits. */
export const cherryPickNoCommitArgs = (oid: string) => [
  "cherry-pick",
  "--no-commit",
  safe(oid),
];
export const revertArgs = (oids: string[], mainline?: number) => [
  "revert",
  "--no-edit",
  ...(mainline ? [`--mainline=${mainline}`] : []),
  ...oids.map(safe),
];
export const sequenceArgs = (
  operation: "merge" | "rebase" | "cherry-pick" | "revert",
  step: "continue" | "abort" | "skip",
) => [operation, `--${step}`];
export const resetArgs = (mode: "soft" | "mixed" | "hard", revision: string) => [
  "reset",
  `--${mode}`,
  "--quiet",
  safe(revision),
];

export const unmergedArgs = () => ["ls-files", "--unmerged", "-z"];
export const stagedFilesArgs = () => ["ls-files", "--stage", "-z"];
export const stageContentArgs = (stage: 1 | 2 | 3, path: string) => [
  "show",
  "--no-ext-diff",
  "--no-textconv",
  `:${stage}:${path}`,
];
export const checkoutSideArgs = (side: "ours" | "theirs", path: string) => [
  "checkout",
  `--${side}`,
  ...paths([path]),
];

export const stashListArgs = () => [
  "stash",
  "list",
  "--no-show-signature",
  "--format=%H%x00%gd%x00%gs%x00%cI%x1e",
];
export const stashPushArgs = (options: {
  message: string;
  includeUntracked?: boolean;
  keepIndex?: boolean;
  paths?: string[];
}) => [
  "stash",
  "push",
  ...(options.includeUntracked ? ["--include-untracked"] : []),
  ...(options.keepIndex ? ["--keep-index"] : []),
  `--message=${options.message}`,
  ...paths(options.paths ?? []),
];
export const stashApplyArgs = (revision: string, restoreIndex: boolean) => [
  "stash",
  "apply",
  "--quiet",
  ...(restoreIndex ? ["--index"] : []),
  safe(revision),
];
export const stashDropArgs = (selector: string) => [
  "stash",
  "drop",
  "--quiet",
  safe(selector),
];
export const stashShowArgs = (revision: string) => [
  "stash",
  "show",
  "--include-untracked",
  "--patch",
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  safe(revision),
];

export const tagCreateArgs = (name: string, target: string, annotated: boolean) => [
  "tag",
  ...(annotated ? ["--annotate", "--file=-"] : []),
  safe(name),
  safe(target),
];
export const tagDeleteArgs = (name: string) => ["tag", "--delete", safe(name)];

export const updateRefArgs = (ref: string, oid: string) => [
  "update-ref",
  safe(ref),
  safe(oid),
];
export const deleteRefArgs = (ref: string) => ["update-ref", "-d", safe(ref)];
export const hashFileArgs = (path: string) => ["hash-object", "-w", "--", path];
export const makeTreeArgs = () => ["mktree", "-z"];
export const commitTreeArgs = (tree: string, message: string, parent?: string) => [
  "commit-tree",
  safe(tree),
  "-m",
  message,
  ...(parent ? ["-p", safe(parent)] : []),
];
export const hashStdinArgs = () => ["hash-object", "-w", "--stdin-paths"];
export const writeTreeArgs = () => ["write-tree"];
export const stashStoreArgs = (message: string, oid: string) => [
  "stash",
  "store",
  `--message=${message}`,
  safe(oid),
];
export const listTreeArgs = (revision: string) => [
  "ls-tree",
  "-r",
  "-z",
  "--name-only",
  safe(revision),
];
