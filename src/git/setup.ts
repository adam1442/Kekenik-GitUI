/** Creating, downloading and recognising projects. */
import type { GitRunner, RunOptions } from "@/platform/types";
import * as args from "./args";
import { GitError } from "./errors";
import { output, run } from "./exec";
import { parseProgress, type Progress } from "./parse";
import { isValidRemoteUrl } from "./remotes";

/** The work tree root of `folder`, or a typed error. */
export async function openRepository(git: GitRunner, folder: string): Promise<string> {
  const out = await output({ git, path: folder }, args.topLevelArgs());
  return out.replace(/\r?\n$/, "");
}

export async function isRepository(git: GitRunner, folder: string): Promise<boolean> {
  return (await run({ git, path: folder }, args.topLevelArgs())).code === 0;
}

export async function initRepository(git: GitRunner, folder: string, branch = "main") {
  await output({ git, path: folder }, args.initArgs(branch));
}

/** The folder name `git clone` would choose. */
export function directoryFromUrl(url: string): string {
  const last = url
    .replace(/[\\/]+$/, "")
    .replace(/[\\/]\.git$/, "")
    .split(/[\\/:]/)
    .pop()!;
  return last.replace(/\.git$/, "");
}

export const isValidDirectoryName = (name: string) =>
  name !== "" &&
  name !== "." &&
  name !== ".." &&
  !name.startsWith("-") &&
  // Characters that Windows does not allow in a name.
  // eslint-disable-next-line no-control-regex
  !/[\\/:*?"<>|\x00-\x1f]|[. ]$/.test(name);

export interface CloneOptions extends Omit<RunOptions, "onProgress"> {
  directory?: string;
  branch?: string;
  onProgress?: (progress: Progress | null, line: string) => void;
}

/** Downloads into a new folder inside `parent`; resolves with its name. */
export async function cloneRepository(
  git: GitRunner,
  parent: string,
  url: string,
  { directory, branch, onProgress, ...options }: CloneOptions = {},
): Promise<string> {
  if (!isValidRemoteUrl(url)) throw new GitError("invalid-url", url);
  const name = directory ?? directoryFromUrl(url);
  if (!isValidDirectoryName(name)) throw new GitError("invalid-name", name);
  await output({ git, path: parent }, args.cloneArgs(url, name, branch), {
    ...options,
    onProgress: onProgress && ((line) => onProgress(parseProgress(line), line)),
  });
  return name;
}
