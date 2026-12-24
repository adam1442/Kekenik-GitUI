import { useEffect, useState } from "react";
import { numstatArgs } from "@/git/args";
import { output } from "@/git/exec";
import { parseNumstat, type NumStat } from "@/git/parse";
import type { RepositorySnapshot } from "@/git/types";
import { useApp } from "@/stores/app";

/** Added and removed line counts per changed file, staged and not. */
export function useStats(repository: RepositorySnapshot) {
  const [stats, setStats] = useState(new Map<string, NumStat>());
  useEffect(() => {
    let current = true;
    const context = { git: useApp.getState().platform!.git, path: repository.path };
    void Promise.all(
      [{}, { staged: true }].map(async (target) =>
        parseNumstat(await output(context, numstatArgs(target))),
      ),
    ).then(
      (lists) => {
        const next = new Map<string, NumStat>();
        for (const stat of lists.flat()) {
          const before = next.get(stat.path);
          next.set(stat.path, {
            path: stat.path,
            added: stat.added + (before?.added ?? 0),
            deleted: stat.deleted + (before?.deleted ?? 0),
            binary: stat.binary || Boolean(before?.binary),
          });
        }
        if (current) setStats(next);
      },
      // The counts are a convenience; the list works without them.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [repository]);
  return stats;
}
