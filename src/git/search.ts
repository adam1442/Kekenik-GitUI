import { output, resolve } from "./exec";
import * as args from "./args";
import { parseLog } from "./parse";
import type { Commit, GitContext } from "./types";

export type MatchKind = "hash" | "message" | "author" | "file";

export interface SearchHit {
  commit: Commit;
  matches: MatchKind[];
}

export const SEARCH_LIMIT = 200;

/** A pathspec for "the path contains this text", ignoring ASCII case. */
export function containsPathspec(text: string): string {
  const pattern = [...text]
    .map((c) => {
      if (/[a-z]/i.test(c)) return `[${c.toLowerCase()}${c.toUpperCase()}]`;
      return /[*?[\]\\]/.test(c) ? `\\${c}` : c;
    })
    .join("");
  return `*${pattern}*`;
}

/**
 * Finds commits by hash, message, author or file name, newest first. Git
 * combines its filters with AND, so each kind is its own query.
 */
export async function searchHistory(
  repo: GitContext,
  query: string,
  { revisions, signal }: { revisions?: string[]; signal?: AbortSignal } = {},
): Promise<{ hits: SearchHit[]; limited: boolean }> {
  const text = query.trim();
  if (!text || text.includes("\0")) return { hits: [], limited: false };
  const scope = { all: !revisions, revisions, limit: SEARCH_LIMIT };
  const read = async (options: args.LogOptions): Promise<Commit[]> =>
    parseLog(await output(repo, args.logArgs(options), { signal }));

  const byHash = async (): Promise<Commit[]> => {
    if (!/^[0-9a-f]{4,64}$/i.test(text)) return [];
    const oid = await resolve(repo, `${text}^{commit}`);
    return oid ? read({ revisions: [oid], limit: 1 }) : [];
  };
  const results = await Promise.all([
    byHash(),
    read({ ...scope, grep: text }),
    read({ ...scope, author: text }),
    read({ ...scope, files: [containsPathspec(text)] }),
  ]);

  const kinds: MatchKind[] = ["hash", "message", "author", "file"];
  const hits = new Map<string, SearchHit>();
  results.forEach((commits, i) => {
    for (const commit of commits) {
      const hit = hits.get(commit.oid) ?? { commit, matches: [] };
      hit.matches.push(kinds[i]!);
      hits.set(commit.oid, hit);
    }
  });
  const time = (hit: SearchHit) => Date.parse(hit.commit.committerDate);
  return {
    hits: [...hits.values()].sort(
      (a, b) =>
        Number(b.matches[0] === "hash") - Number(a.matches[0] === "hash") ||
        time(b) - time(a),
    ),
    limited: results.some((list) => list.length === SEARCH_LIMIT),
  };
}
