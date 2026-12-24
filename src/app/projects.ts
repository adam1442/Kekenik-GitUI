/** Creating a new project and putting a project on GitHub. */
import { addRemote, commit, initRepository, push, removeRemote, stageAll } from "@/git";
import type { Progress } from "@/git";
import { parseProgress } from "@/git";
import { resolve } from "@/git/exec";
import {
  createRepository,
  getRepository,
  GitHubError,
  type GitHubUser,
} from "@/github/api";
import { GITIGNORE, LICENSES } from "@/features/onboarding/templates";
import type { Platform } from "@/platform/types";

export interface NewProject {
  /** A folder the user picked. */
  parent: string;
  name: string;
  readme: boolean;
  gitignore: string;
  license: string;
  author: string;
}

export function starterFiles(project: NewProject, year: number): [string, string][] {
  const files: [string, string][] = [];
  if (project.readme) files.push(["README.md", `# ${project.name}\n`]);
  const ignore = GITIGNORE[project.gitignore];
  if (ignore) files.push([".gitignore", ignore]);
  const license = LICENSES[project.license];
  if (license) files.push(["LICENSE", license(year, project.author)]);
  return files;
}

/** Resolves with the path of the opened project. */
export async function createProject(
  { git, files, system }: Platform,
  project: NewProject,
): Promise<string> {
  const folder = await system.createFolder(project.parent, project.name);
  await initRepository(git, folder);
  const path = await system.adoptRepository(folder, null);
  const repo = { git, files, path };
  const starters = starterFiles(project, new Date().getFullYear());
  for (const [name, content] of starters) await files.write(path, name, content);
  if (starters.length > 0) await firstCommit(repo);
  return path;
}

export async function firstCommit(repo: {
  git: Platform["git"];
  files: Platform["files"];
  path: string;
}) {
  await stageAll(repo);
  await commit(repo, "Initial commit");
}

export const hasCommits = async (platform: Platform, path: string) =>
  (await resolve({ git: platform.git, path }, "HEAD")) !== null;

export interface PublishRequest {
  name: string;
  description: string;
  private: boolean;
}

/**
 * Creates the repository on GitHub and uploads the current branch. A failed
 * upload removes the new remote again, so publishing can simply be repeated.
 */
export async function publishProject(
  { git, files, github }: Platform,
  path: string,
  user: GitHubUser,
  request: PublishRequest,
  onProgress?: (progress: Progress) => void,
  signal?: AbortSignal,
) {
  let target;
  try {
    target = await createRepository(github, request);
  } catch (error) {
    if (!(error instanceof GitHubError) || error.code !== "github-exists") throw error;
    // Left over from an earlier attempt: reuse it only while it is still empty
    // and no more visible than asked for.
    const existing = await getRepository(github, user.login, request.name);
    if (existing.size !== 0 || existing.private !== request.private) throw error;
    target = existing;
  }
  const repo = { git, files, path };
  await addRemote(repo, "origin", target.cloneUrl);
  try {
    await push(repo, {
      remote: "origin",
      signal,
      // A first upload can be large; the user can stop it.
      timeoutMs: 6 * 60 * 60 * 1000,
      onProgress: (line) => {
        const progress = parseProgress(line);
        if (progress) onProgress?.(progress);
      },
    });
  } catch (error) {
    await removeRemote(repo, "origin");
    throw error;
  }
  return target;
}
