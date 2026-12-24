import * as args from "./args";
import { isValidRefName } from "./branches";
import { GitError } from "./errors";
import { output, resolve } from "./exec";
import { parseRefs } from "./parse";
import { createRecoveryPoint, type RecoveryPoint } from "./recovery";
import type { GitContext, Ref } from "./types";

export const listTags = async (repo: GitContext): Promise<Ref[]> =>
  parseRefs(await output(repo, args.refArgs("refs/tags")));

/** With a message the tag is annotated (it records who made it and why). */
export async function createTag(
  repo: GitContext,
  name: string,
  { target = "HEAD", message }: { target?: string; message?: string } = {},
) {
  if (!isValidRefName(name)) throw new GitError("invalid-name", name);
  const annotated = Boolean(message?.trim());
  await output(
    repo,
    args.tagCreateArgs(name, target, annotated),
    annotated ? { stdin: message } : undefined,
  );
}

export async function deleteTag(repo: GitContext, name: string): Promise<RecoveryPoint> {
  const oid = await resolve(repo, `refs/tags/${name}`);
  if (!oid) throw new GitError("not-found", name);
  const point = await createRecoveryPoint(repo, "tag", name, oid);
  await output(repo, args.tagDeleteArgs(name));
  return point;
}
