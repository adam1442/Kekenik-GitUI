/** The chosen primary colour, adjusted so that it stays readable in each theme. */
import type { Theme } from "./theme";

export const ACCENTS = {
  blue: "",
  purple: "#8b5cf6",
  pink: "#ec4899",
  red: "#ef4444",
  orange: "#f97316",
  green: "#22c55e",
  teal: "#14b8a6",
} as const;

type Rgb = [number, number, number];

const parse = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const format = (rgb: Rgb) =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, share: number): Rgb =>
  a.map((c, i) => c * share + b[i]! * (1 - share)) as Rgb;

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

/** Moves `color` towards `toward` until it stands out enough from `against`. */
function readable(color: Rgb, toward: Rgb, against: string): string {
  for (let share = 1; share > 0; share -= 0.05) {
    const result = format(mix(color, toward, share));
    if (contrast(result, against) >= 4.5) return result;
  }
  return format(toward);
}

export function accentTokens(accent: string, theme: Theme): Record<string, string> {
  const dark = theme === "dark";
  const color = parse(accent);
  const surface = dark ? "#1e1f22" : "#ffffff";
  const primary = readable(color, parse(dark ? "#ffffff" : "#000000"), surface);
  const container = readable(color, parse("#000000"), "#ffffff");
  return {
    "--primary": primary,
    "--on-primary":
      contrast(primary, "#ffffff") >= contrast(primary, "#000000")
        ? "#ffffff"
        : "#000000",
    "--primary-container": container,
    "--on-primary-container": "#ffffff",
    "--secondary-container": format(mix(color, parse(surface), dark ? 0.3 : 0.2)),
    "--on-secondary-container": dark ? "#f2f3f5" : "#1e1f22",
  };
}

const TOKENS = Object.keys(accentTokens("#000000", "dark"));

export function applyAccent(accent: string, theme: Theme): void {
  const { style } = document.documentElement;
  if (!accent) TOKENS.forEach((name) => style.removeProperty(name));
  else
    Object.entries(accentTokens(accent, theme)).forEach(([name, value]) =>
      style.setProperty(name, value),
    );
}
