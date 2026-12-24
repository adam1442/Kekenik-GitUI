import { createMemoryPlatform } from "./memory";
import { createTauriPlatform } from "./tauri";
import type { Platform } from "./types";

export function createPlatform(): Platform {
  return "__TAURI_INTERNALS__" in window ? createTauriPlatform() : createMemoryPlatform();
}

export type * from "./types";
