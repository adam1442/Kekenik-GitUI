/**
 * Windows 10 does not round window corners, so there the window is transparent
 * (see `window.rs`) and the page draws the rounded shape itself.
 */
import { useEffect } from "react";
import type { Platform } from "@/platform/types";

export function useRoundedWindow({ system }: Platform) {
  const rounds = system.isDesktop && navigator.userAgent.includes("Windows");
  useEffect(() => {
    if (!rounds) return;
    const root = document.documentElement;
    const apply = () => {
      // A maximized window fills the screen and keeps square corners.
      const maximized =
        window.innerWidth >= window.screen.availWidth - 1 &&
        window.innerHeight >= window.screen.availHeight - 1;
      root.toggleAttribute("data-rounded", !maximized);
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [rounds]);
}
