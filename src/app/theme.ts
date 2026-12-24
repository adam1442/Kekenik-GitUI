import type { ThemePreference } from "@/stores/settings";

export type Theme = "dark" | "light";

export const resolveTheme = (
  preference: ThemePreference,
  osPrefersDark: boolean,
): Theme => (preference === "system" ? (osPrefersDark ? "dark" : "light") : preference);

/** Applies the theme and, for "Match OS", follows changes. Returns cleanup. */
export function applyTheme(preference: ThemePreference): () => void {
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    document.documentElement.dataset.theme = resolveTheme(preference, query.matches);
  };
  apply();
  query.addEventListener("change", apply);
  return () => query.removeEventListener("change", apply);
}
