import { useSettings } from "@/stores/settings";

/** Picks a fixed size in pixels, which CSS alone cannot change in virtual lists. */
export const useDensity = <T>(comfortable: T, compact: T): T =>
  useSettings((s) => (s.density === "compact" ? compact : comfortable));
