import type { ThemePreference } from "@/stores/settings";
import { applyAccent } from "./accent";

export type Theme = "dark" | "light";

export const resolveTheme = (
  preference: ThemePreference,
  osPrefersDark: boolean,
): Theme => (preference === "system" ? (osPrefersDark ? "dark" : "light") : preference);

/** Applies the theme and, for "Match OS", follows changes. Returns cleanup. */
export function applyTheme(preference: ThemePreference, accent = ""): () => void {
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const theme = resolveTheme(preference, query.matches);
    document.documentElement.dataset.theme = theme;
    applyAccent(accent, theme);
  };
  apply();
  query.addEventListener("change", apply);
  return () => query.removeEventListener("change", apply);
}
