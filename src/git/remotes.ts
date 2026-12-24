import * as args from "./args";
import { GitError } from "./errors";
import { output, run } from "./exec";
import { parseRemotes } from "./parse";
import type { GitContext, Remote } from "./types";

/**
 * Web and SSH addresses, `file://` and plain folders. Transport helpers such as
 * `ext::` can run any program and are refused.
 */
export function isValidRemoteUrl(url: string): boolean {
  if (!url || url.startsWith("-") || /[\0\r\n]/.test(url)) return false;
  if (/^[A-Za-z0-9+.-]+::/.test(url)) return false;
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(url)?.[1]?.toLowerCase();
  return !scheme || ["https", "http", "ssh", "git", "file"].includes(scheme);
}

function checkUrl(url: string) {
  if (!isValidRemoteUrl(url)) throw new GitError("invalid-url", url);
}

export async function listRemotes(repo: GitContext): Promise<Remote[]> {
  const result = await run(repo, args.remoteConfigArgs());
  // Exit code 1 only means that no key matched.
  return result.code === 1 ? [] : parseRemotes(result.stdout);
}

export async function addRemote(repo: GitContext, name: string, url: string) {
  checkUrl(url);
  await output(repo, args.remoteAddArgs(name, url));
}

export const removeRemote = async (repo: GitContext, name: string) => {
  await output(repo, args.remoteRemoveArgs(name));
};

export const renameRemote = async (repo: GitContext, from: string, to: string) => {
  await output(repo, args.remoteRenameArgs(from, to));
};

export async function setRemoteUrl(repo: GitContext, name: string, url: string) {
  checkUrl(url);
  await output(repo, args.remoteSetUrlArgs(name, url));
}
