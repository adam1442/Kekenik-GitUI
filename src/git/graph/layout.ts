/**
 * Lane layout of the commit graph. Pure and incremental: feed commits in
 * an order where children come before parents (the graph uses `git log
 * --date-order`, so branches that advanced together stay interleaved), one page at a time, and get one row per commit.
 *
 * Rules:
 * - A lane is a column reserved for the commit it waits for. It never moves,
 *   so a line stays in one column from start to end; free columns are reused.
 * - The primary (main) branch owns column 0.
 * - The first parent continues in the commit's own lane; further parents join
 *   the lane that already waits for them, or open a new one.
 * - Lines that wait for the same commit meet in the leftmost of their lanes.
 * - A line changes colour where it reaches the tip of another branch, so each
 *   branch keeps its own colour. The main branch is never recoloured.
 */
import { branchName, decorations, mergedBranchName } from "./names";
import { laneColor, MAIN_COLOR } from "./colors";

export interface GraphCommit {
  oid: string;
  parents: string[];
  /** Full ref names, for example `refs/heads/main`. */
  refs?: string[];
  subject?: string;
}

/** A line from this row's centre to the next row's centre. */
export interface Edge {
  from: number;
  to: number;
  color: number;
  /** Identifies one continuous line, for highlighting. */
  line: number;
}

export interface GraphRow<C extends GraphCommit = GraphCommit> {
  commit: C;
  /** Column of the node. */
  lane: number;
  color: number;
  line: number;
  /** Branch this line belongs to, when its name is known. */
  branch: string | null;
  edges: Edge[];
  /** Columns in use around this row (for the width of the graph). */
  width: number;
}

interface Lane {
  oid: string;
  color: number;
  line: number;
  branch: string | null;
}

export interface LayoutState<C extends GraphCommit = GraphCommit> {
  rows: GraphRow<C>[];
  /** Commits of the main branch; the first one seen claims column 0. */
  readonly primary: ReadonlySet<string>;
  lanes: (Lane | null)[];
  seen: Set<string>;
  lines: number;
  /** Width of the widest row so far. */
  width: number;
}

export function createLayout<C extends GraphCommit = GraphCommit>(
  primary: Iterable<string> = [],
): LayoutState<C> {
  return {
    rows: [],
    primary: new Set(primary),
    lanes: [],
    seen: new Set(),
    lines: 0,
    width: 0,
  };
}

/**
 * Appends a page. Only the last row of the previous page is replaced. The
 * returned state takes over from the one passed in, which must not be reused.
 */
export function appendCommits<C extends GraphCommit>(
  state: LayoutState<C>,
  commits: readonly C[],
): LayoutState<C> {
  const rows = state.rows.slice();
  const { lanes, seen, primary } = state;
  // Column 0 is kept for the main branch, when there is one.
  const firstFree = primary.size ? 1 : 0;

  const freeLane = (from: number) => {
    let index = from;
    while (lanes[index]) index++;
    return index;
  };
  const activeColors = () => new Set(lanes.flatMap((l) => (l ? [l.color] : [])));
  const open = (branch: string | null, seed: string, main: boolean): Lane => ({
    oid: seed,
    branch,
    line: state.lines++,
    color: main ? MAIN_COLOR : laneColor(branch ?? seed, activeColors()),
  });

  for (const commit of commits) {
    // A page can repeat commits when the history changed while paging.
    if (seen.has(commit.oid)) continue;
    seen.add(commit.oid);

    const hits: number[] = [];
    lanes.forEach((lane, i) => lane?.oid === commit.oid && hits.push(i));
    const main = primary.has(commit.oid);
    const refs = commit.refs ?? [];
    let lane: number;
    if (main && (!lanes[0] || lanes[0].oid === commit.oid)) lane = 0;
    else if (hits.length) lane = hits[0]!;
    else lane = freeLane(firstFree);

    let own = lanes[lane];
    if (!own || own.oid !== commit.oid) {
      // A new line starts here; on column 0 it is always the main branch.
      own = open(branchName(refs), commit.oid, main && lane === 0);
    } else if (!main && own.color !== MAIN_COLOR) {
      // The tip of another branch: from here down the line is that branch's.
      const name = branchName(refs);
      const still = decorations(refs).some(
        (d) =>
          (d.kind === "branch" && d.name === own!.branch) ||
          (d.kind === "remote" && d.name.slice(d.name.indexOf("/") + 1) === own!.branch),
      );
      if (name && !still) own = open(name, commit.oid, false);
    }

    // The lines drawn below the previous row now know where they arrive.
    const previous = rows.at(-1);
    if (previous && hits.length) {
      const arriving = new Set(hits);
      if (previous.edges.some((e) => arriving.has(e.to) && e.to !== lane)) {
        rows[rows.length - 1] = {
          ...previous,
          edges: previous.edges.map((e) => (arriving.has(e.to) ? { ...e, to: lane } : e)),
        };
      }
    }

    for (const i of hits) lanes[i] = null;

    const edges: Edge[] = [];
    // Lines passing by.
    lanes.forEach((other, i) => {
      if (other && i !== lane) {
        edges.push({ from: i, to: i, color: other.color, line: other.line });
      }
    });

    commit.parents.forEach((parent, index) => {
      // Never wait for a commit that is already above: the line could not end.
      if (seen.has(parent)) return;
      let target: number;
      if (index === 0) {
        target = lane;
        lanes[target] = { ...own, oid: parent };
      } else {
        const waiting = lanes.findIndex((l) => l?.oid === parent);
        if (waiting >= 0) {
          target = waiting;
        } else {
          const isMain = primary.has(parent) && !lanes[0] && lane !== 0;
          target = isMain ? 0 : freeLane(Math.max(firstFree, lane + 1));
          // Prefer the leftmost free column when nothing is free on the right.
          if (!isMain && target >= lanes.length) target = freeLane(firstFree);
          if (target === lane) target = freeLane(lane + 1);
          const name = mergedBranchName(commit.subject ?? "");
          lanes[target] = open(name, parent, isMain);
        }
      }
      const to = lanes[target]!;
      edges.push({ from: lane, to: target, color: to.color, line: to.line });
    });

    while (lanes.length && !lanes.at(-1)) lanes.pop();
    // Holes left by `lanes[n] = …` beyond the end must be real `null`s.
    for (let i = 0; i < lanes.length; i++) lanes[i] ??= null;

    let width = lane + 1;
    for (const e of edges) width = Math.max(width, e.from + 1, e.to + 1);
    state.width = Math.max(state.width, width);

    rows.push({
      commit,
      lane,
      color: own.color,
      line: own.line,
      branch: own.branch,
      edges,
      width,
    });
  }
  return { ...state, rows };
}

export const layoutCommits = <C extends GraphCommit>(
  commits: readonly C[],
  primary?: Iterable<string>,
): LayoutState<C> => appendCommits(createLayout<C>(primary), commits);
