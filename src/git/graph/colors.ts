/** Lane colours are tokens `--lane-0` … `--lane-11` in `styles/tokens.css`. */
export const LANE_COLORS = 12;
/** Blue, kept for the main branch. */
export const MAIN_COLOR = 0;

export const laneVar = (color: number) => `var(--lane-${color})`;

/** FNV-1a: the same branch name always gets the same colour. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return value;
}

/** A colour for a branch, avoiding those on screen at the same time. */
export function laneColor(name: string, taken: ReadonlySet<number> = new Set()): number {
  const count = LANE_COLORS - 1;
  const start = hash(name) % count;
  for (let step = 0; step < count; step++) {
    const color = 1 + ((start + step) % count);
    if (!taken.has(color)) return color;
  }
  return 1 + start;
}
