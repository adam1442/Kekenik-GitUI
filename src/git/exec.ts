import type { GitResult, PlatformError, RunOptions } from "@/platform/types";
import { classify, GitError } from "./errors";
import type { GitContext } from "./types";

/** Runs git and returns whatever it reports, including a non-zero exit. */
export async function run(
  { git, path }: GitContext,
  args: string[],
  options?: RunOptions,
): Promise<GitResult> {
  try {
    return await git.run(path, args, options);
  } catch (error) {
    const { code, detail } = error as Partial<PlatformError>;
    if (typeof code !== "string") throw new GitError("io", String(error));
    throw new GitError(code, detail);
  }
}

/** Runs git and returns stdout; any failure becomes a `GitError`. */
export async function output(
  context: GitContext,
  args: string[],
  options?: RunOptions,
): Promise<string> {
  const result = await run(context, args, options);
  if (result.code !== 0) throw classify(result);
  // A cut-off list would look like a shorter, complete one.
  if (result.truncated) throw new GitError("output-too-large");
  return result.stdout;
}

/** The object a revision names, or `null` when it does not exist. */
export async function resolve(
  context: GitContext,
  revision: string,
): Promise<string | null> {
  const result = await run(context, ["rev-parse", "--verify", "--quiet", revision]);
  return result.code === 0 ? result.stdout.trim() : null;
}
