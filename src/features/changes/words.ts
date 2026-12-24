/** Which parts of a replaced line actually changed. */
export type Range = [start: number, end: number];

const MAX_TOKENS = 300;
const tokenize = (text: string) => text.match(/\s+|[\p{L}\p{N}_]+|./gu) ?? [];

/** Ranges of the tokens not in the longest common subsequence. */
function ranges(tokens: string[], kept: boolean[]): Range[] {
  const out: Range[] = [];
  let at = 0;
  tokens.forEach((token, i) => {
    const end = at + token.length;
    if (!kept[i]) {
      const last = out.at(-1);
      if (last && last[1] === at) last[1] = end;
      else out.push([at, end]);
    }
    at = end;
  });
  return out;
}

/** `null` when marking words would not help: too long, or too different. */
export function wordDiff(
  before: string,
  after: string,
): { before: Range[]; after: Range[] } | null {
  const a = tokenize(before);
  const b = tokenize(after);
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) return null;
  const table = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] === b[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const keptA: boolean[] = [];
  const keptB: boolean[] = [];
  let common = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      keptA[i] = keptB[j] = true;
      if (a[i]!.trim()) common += a[i]!.length;
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  const size = Math.max(
    before.replace(/\s/g, "").length,
    after.replace(/\s/g, "").length,
  );
  if (common < size * 0.3) return null;
  return { before: ranges(a, keptA), after: ranges(b, keptB) };
}
