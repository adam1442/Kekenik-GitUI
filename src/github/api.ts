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
