import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { packageNames, writeManifest } from "./manifest.mjs";
import { isVersion, noteLines, setVersion } from "./set-version.mjs";

let dir;
beforeEach(() => (dir = mkdtempSync(path.join(os.tmpdir(), "kekenik-release-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const read = (file) => readFileSync(path.join(dir, file), "utf8");

describe("release scripts", () => {
  it("accepts semantic versions only", () => {
    for (const good of ["0.1.0", "10.2.3", "1.0.0-beta.1"])
      expect(isVersion(good)).toBe(true);
    for (const bad of ["1.0", "v1.0.0", "01.0.0", "1.0.0+5", "1.0.0; rm -rf /", ""]) {
      expect(isVersion(bad)).toBe(false);
    }
    expect(noteLines("One | Two\nThree\n")).toEqual(["One", "Two", "Three"]);
  });

  it("writes the version everywhere, including both lockfiles", () => {
    const files = [
      "package.json",
      "package-lock.json",
      "src-tauri/tauri.conf.json",
      "src-tauri/Cargo.toml",
      "src-tauri/core/Cargo.toml",
      "src-tauri/Cargo.lock",
      "src/release-notes.json",
    ];
    for (const file of files) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      cpSync(file, path.join(dir, file));
    }
    setVersion(dir, "7.8.9-rc.1", "A|B");
    expect(JSON.parse(read("package.json")).version).toBe("7.8.9-rc.1");
    expect(JSON.parse(read("package-lock.json")).packages[""].version).toBe("7.8.9-rc.1");
    expect(JSON.parse(read("src-tauri/tauri.conf.json")).version).toBe("7.8.9-rc.1");
    expect(read("src-tauri/Cargo.toml")).toContain('version = "7.8.9-rc.1"');
    expect(read("src-tauri/core/Cargo.toml")).toContain('version = "7.8.9-rc.1"');
    expect(read("src-tauri/Cargo.lock").match(/7\.8\.9-rc\.1/g)).toHaveLength(2);
    // Dependencies keep their versions.
    expect(read("src-tauri/Cargo.toml")).toContain('version = "=2.13.1"');
    expect(JSON.parse(read("src/release-notes.json")).notes).toEqual(["A", "B"]);
  });

  it("needs every platform and lists all files with their checksums", () => {
    const sign = (file) =>
      writeFileSync(`${file}.sig`, `signature of ${path.basename(file)}`);
    const names = Object.values(packageNames("1.2.3"));
    for (const name of names.slice(1)) writeFileSync(path.join(dir, name), name);
    expect(() => writeManifest(dir, "1.2.3", "", sign)).toThrow();
    writeFileSync(path.join(dir, names[0]), "zip");
    const manifest = writeManifest(dir, "1.2.3", "New", sign);
    expect(manifest.platforms["windows-x86_64"]).toMatchObject({
      size: 3,
      signature: `signature of ${names[0]}`,
    });
    const listed = read("SHA256SUMS").trim().split("\n");
    expect(listed.map((line) => line.split("  ")[1]).sort()).toEqual(
      [...names, "latest.json", "latest.json.sig"].sort(),
    );
  });
});
