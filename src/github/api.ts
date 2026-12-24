/** The few parts of the GitHub REST API Kekenik uses. */
import type { GitHubResponse, GitHubTransport } from "@/platform/types";

export interface GitHubUser {
  login: string;
  name: string | null;
}

export interface GitHubRepository {
  fullName: string;
  name: string;
  owner: string;
  description: string;
  private: boolean;
  language: string | null;
  updatedAt: string;
  cloneUrl: string;
  /** Kilobytes; 0 for a repository without commits. */
  size: number;
}

export type RepositoryFilter = "all" | "yours" | "starred";

export const PAGE_SIZE = 50;

export class GitHubError extends Error {
  constructor(
    readonly code: string,
    readonly detail = "",
  ) {
    super(code);
    this.name = "GitHubError";
  }
}

function errorFor({ status, body }: GitHubResponse): GitHubError {
  const detail = `HTTP ${status} ${body.slice(0, 500)}`;
  if (status === 401) return new GitHubError("github-token", detail);
  if (status === 403 || status === 429) {
    return new GitHubError(
      /rate limit/i.test(body) ? "github-rate" : "github-forbidden",
      detail,
    );
  }
  if (status === 404) return new GitHubError("github-forbidden", detail);
  if (status === 422) {
    return new GitHubError(
      /already exists/i.test(body) ? "github-exists" : "github-rejected",
      detail,
    );
  }
  return new GitHubError("github-unavailable", detail);
}

async function call(
  transport: GitHubTransport,
  method: "GET" | "POST",
  path: string,
  body?: object,
) {
  const response = await transport.request(method, path, body && JSON.stringify(body));
  if (response.status < 200 || response.status >= 300) throw errorFor(response);
  try {
    return { data: JSON.parse(response.body) as unknown, more: response.more };
  } catch {
    throw new GitHubError("github-unavailable", response.body.slice(0, 500));
  }
}

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");

function toRepository(raw: Raw): GitHubRepository {
  return {
    fullName: text(raw.full_name),
    name: text(raw.name),
    owner: text((raw.owner as Raw | undefined)?.login),
    description: text(raw.description),
    private: raw.private === true,
    language: text(raw.language) || null,
    updatedAt: text(raw.pushed_at) || text(raw.updated_at),
    cloneUrl: text(raw.clone_url),
    size: Number(raw.size) || 0,
  };
}

export async function getUser(transport: GitHubTransport): Promise<GitHubUser> {
  const { data } = await call(transport, "GET", "/user");
  const raw = data as Raw;
  return { login: text(raw.login), name: text(raw.name) || null };
}

export async function listRepositories(
  transport: GitHubTransport,
  filter: RepositoryFilter,
  page: number,
) {
  const query = `per_page=${PAGE_SIZE}&page=${page}&sort=updated`;
  const path =
    filter === "starred"
      ? `/user/starred?${query}`
      : `/user/repos?${query}${filter === "yours" ? "&affiliation=owner" : ""}`;
  const { data, more } = await call(transport, "GET", path);
  return { items: (data as Raw[]).map(toRepository), more };
}

export async function getRepository(
  transport: GitHubTransport,
  owner: string,
  name: string,
) {
  const { data } = await call(transport, "GET", `/repos/${owner}/${name}`);
  return toRepository(data as Raw);
}

export async function createRepository(
  transport: GitHubTransport,
  repository: { name: string; description: string; private: boolean },
) {
  const { data } = await call(transport, "POST", "/user/repos", repository);
  return toRepository(data as Raw);
}

/** The name GitHub would give: other characters become dashes. */
export const repositoryNameFor = (name: string) =>
  name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  /** `owner:branch` the changes come from. */
  head: string;
  headSha: string;
  base: string;
  draft: boolean;
}

export interface Check {
  name: string;
  state: "passed" | "failed" | "running" | "skipped";
  url: string;
}

/** `owner/name` of a github.com remote address, or `null`. */
export function githubSlug(url: string): { owner: string; name: string } | null {
  const match =
    /^(?:https:\/\/(?:[^/@]*@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/i.exec(
      url.trim(),
    );
  return match ? { owner: match[1]!, name: match[2]! } : null;
}

function toPullRequest(raw: Raw): PullRequest {
  const head = (raw.head ?? {}) as Raw;
  const base = (raw.base ?? {}) as Raw;
  return {
    number: Number(raw.number) || 0,
    title: text(raw.title),
    url: text(raw.html_url),
    head: text(head.label),
    headSha: text(head.sha),
    base: text(base.ref),
    draft: raw.draft === true,
  };
}

export async function listPullRequests(
  transport: GitHubTransport,
  repo: { owner: string; name: string },
) {
  const path = `/repos/${repo.owner}/${repo.name}/pulls?state=open&per_page=100`;
  const { data } = await call(transport, "GET", path);
  return (data as Raw[]).map(toPullRequest);
}

export async function createPullRequest(
  transport: GitHubTransport,
  repo: { owner: string; name: string },
  pull: { title: string; head: string; base: string; body: string; draft: boolean },
) {
  const path = `/repos/${repo.owner}/${repo.name}/pulls`;
  const { data } = await call(transport, "POST", path, pull);
  return toPullRequest(data as Raw);
}

const stateOf = (status: string, conclusion: string): Check["state"] => {
  if (status !== "completed") return "running";
  if (conclusion === "success") return "passed";
  return conclusion === "skipped" || conclusion === "neutral" ? "skipped" : "failed";
};

/** Check runs (Actions and apps) and the older commit statuses of one commit. */
export async function listChecks(
  transport: GitHubTransport,
  repo: { owner: string; name: string },
  sha: string,
): Promise<Check[]> {
  const base = `/repos/${repo.owner}/${repo.name}`;
  const root = `${base}/commits/${sha}`;
  let runs: Raw[];
  try {
    const { data } = await call(transport, "GET", `${root}/check-runs?per_page=100`);
    runs = ((data as Raw).check_runs ?? []) as Raw[];
  } catch (error) {
    if ((error as GitHubError).code !== "github-forbidden") throw error;
    // Fine-grained tokens may not read check runs; Actions runs are allowed.
    const query = `head_sha=${sha}&per_page=100`;
    const { data } = await call(transport, "GET", `${base}/actions/runs?${query}`);
    runs = ((data as Raw).workflow_runs ?? []) as Raw[];
  }
  const statuses = await call(transport, "GET", `${root}/status?per_page=100`);
  const checks = runs.map((raw) => ({
    name: text(raw.name),
    state: stateOf(text(raw.status), text(raw.conclusion)),
    url: text(raw.html_url),
  }));
  for (const raw of ((statuses.data as Raw).statuses ?? []) as Raw[]) {
    const state = text(raw.state);
    checks.push({
      name: text(raw.context),
      state: state === "success" ? "passed" : state === "pending" ? "running" : "failed",
      url: text(raw.target_url),
    });
  }
  return checks;
}
