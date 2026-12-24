/** 20,000 real commits: paged reading and layout must not freeze the window. */
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { log } from "../history";
import type { Commit } from "../types";
import { temporaryRepositories } from "../tests/helpers";
import { appendCommits, createLayout, layoutCommits } from "./layout";

const temp = temporaryRepositories();
const COUNT = 20_000;

/** A main branch with eight side branches that are open at the same time. */
function history(count: number): string {
  let stream = "";
  let mark = 0;
  let main = 0;
  const sides: number[] = Array.from({ length: 8 }, () => 0);
  const commit = (ref: string, message: string, from: number, merge = 0) => {
    mark++;
    stream +=
      `commit refs/heads/${ref}\nmark :${mark}\n` +
      `committer Dev ${mark % 7} <dev${mark % 7}@example.com> ${1_500_000_000 + mark * 60} +0000\n` +
      `data ${message.length}\n${message}\n` +
      (from ? `from :${from}\n` : "") +
      (merge ? `merge :${merge}\n` : "");
    return mark;
  };
  main = commit("main", "start", 0);
  for (let step = 0; mark < count; step++) {
    const k = step % sides.length;
    // Merge the branch that has been open longest, then start it again.
    if (step % 3 === 2 && sides[k]) {
      main = commit("main", `Merge branch 'side-${k}'`, main, sides[k]);
      sides[k] = 0;
    } else if (step % 2) {
      sides[k] = commit(`side-${k}`, `work ${mark}`, sides[k] || main);
    } else {
      main = commit("main", `change ${mark}`, main);
    }
  }
  return stream;
}

const timed = async <T>(task: () => T | Promise<T>): Promise<[T, number]> => {
  const start = performance.now();
  const result = await task();
  return [result, performance.now() - start];
};

it("pages and lays out 20,000 commits quickly", { timeout: 120_000 }, async () => {
  const t = temp.create();
  execFileSync("git", ["fast-import", "--quiet"], {
    cwd: t.root,
    input: history(COUNT),
    maxBuffer: 64 * 1024 * 1024,
  });

  const [first, firstRead] = await timed(() => log(t.repo, { all: true, limit: 500 }));
  const [, firstLayout] = await timed(() => layoutCommits(first.commits));

  let layout = createLayout<Commit>([first.commits[0]!.oid]);
  let slowestLayout = 0;
  let slowestRead = 0;
  let totalLayout = 0;
  let hasMore = true;
  while (hasMore) {
    const [page, read] = await timed(() =>
      log(t.repo, { all: true, skip: layout.rows.length, limit: 2000 }),
    );
    const [next, took] = await timed(() => appendCommits(layout, page.commits));
    layout = next;
    hasMore = page.hasMore;
    slowestRead = Math.max(slowestRead, read);
    slowestLayout = Math.max(slowestLayout, took);
    totalLayout += took;
  }

  console.log(
    `[perf] ${layout.rows.length} commits, ${layout.width} lanes: ` +
      `first page read+parse ${firstRead.toFixed(0)} ms, layout ${firstLayout.toFixed(1)} ms; ` +
      `later pages of 2000: slowest read+parse ${slowestRead.toFixed(0)} ms, ` +
      `slowest layout ${slowestLayout.toFixed(1)} ms; all layout ${totalLayout.toFixed(0)} ms`,
  );
  expect(layout.rows).toHaveLength(COUNT);
  expect(layout.width).toBeGreaterThanOrEqual(5);
  // Generous limits for slow build machines; the measured times are far lower.
  expect(slowestLayout).toBeLessThan(500);
  expect(totalLayout).toBeLessThan(2000);
});
