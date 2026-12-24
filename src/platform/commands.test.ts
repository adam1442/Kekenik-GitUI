import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const names = (text: string, pattern: RegExp) =>
  [...new Set([...text.matchAll(pattern)].map((match) => match[1]!))].sort();

describe("desktop commands", () => {
  // A command missing from one list fails only at run time, inside the app.
  it("are registered and permitted everywhere they are called", () => {
    const called = names(
      read("src/platform/tauri.ts"),
      /invoke(?:<[^(]*>)?\(\s*"(\w+)"/g,
    );
    const handled = names(read("src-tauri/src/lib.rs"), /(?:commands|update)::(\w+),/g);
    const listed = names(
      /const COMMANDS[^;]+;/.exec(read("src-tauri/build.rs"))![0],
      /"(\w+)"/g,
    );
    const allowed = names(
      read("src-tauri/capabilities/default.json"),
      /"allow-([a-z0-9-]+)"/g,
    ).map((name) => name.replace(/-/g, "_"));
    expect(called.length).toBeGreaterThan(20);
    expect(handled).toEqual(expect.arrayContaining(called));
    expect(listed).toEqual(handled);
    expect(allowed.sort()).toEqual(listed);
  });
});
