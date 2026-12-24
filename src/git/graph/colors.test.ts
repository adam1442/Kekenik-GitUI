import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LANE_COLORS } from "./colors";

const css = readFileSync("src/styles/tokens.css", "utf8");

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

it.each(["dark", "light"])("%s lane colours are distinct and readable", (theme) => {
  const block = css.split(`:root[data-theme="${theme}"] {`)[1]!.split("}")[0]!;
  const token = (name: string) =>
    new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block)![1]!;
  const lanes = Array.from({ length: LANE_COLORS }, (_, i) => token(`lane-${i}`));
  expect(new Set(lanes).size).toBe(LANE_COLORS);
  for (const color of lanes) {
    // Text of the branch pill on the list, and initials inside the node.
    expect(contrast(color, token("surface-lowest"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color, token("on-lane"))).toBeGreaterThanOrEqual(4.5);
  }
});
