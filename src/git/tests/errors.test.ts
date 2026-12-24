import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { t } from "@/i18n/en";

/** Every code the engine can report must have a plain explanation. */
it("has a title and a fix for every error code", () => {
  const folder = fileURLToPath(new URL("..", import.meta.url));
  const source = readdirSync(folder)
    .filter((file) => file.endsWith(".ts") && !file.includes(".test."))
    .map((file) => readFileSync(`${folder}/${file}`, "utf8"))
    .join("\n");
  const codes = [
    ...source.matchAll(/new GitError\(\s*"([a-z-]+)"/g),
    ...source.matchAll(/^ {2}\[\s*"([a-z-]+)",/gm),
  ].map((match) => match[1]!);
  expect(codes.length).toBeGreaterThan(20);
  const copy = t.errors as Record<string, unknown>;
  expect(codes.filter((code) => !copy[code])).toEqual([]);
});
