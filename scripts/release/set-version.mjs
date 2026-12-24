// Writes the release version and notes into the project.
//   RELEASE_VERSION=1.2.3 RELEASE_NOTES="One|Two" node scripts/release/set-version.mjs
// `--check` only validates the version.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Semantic versioning without build metadata, which cannot be compared.
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-(0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(\.(0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?$/;

export const isVersion = (value) => SEMVER.test(value);

/** The Actions form has one line, so `|` separates notes too. */
export const noteLines = (notes) =>
  notes
    .split(/\r?\n|\|/)
    .map((line) => line.trim())
    .filter(Boolean);

export function setVersion(root, version, notes) {
  if (!isVersion(version)) throw new Error(`Not a semantic version: "${version}"`);
  const edit = (file, change) => {
    const full = path.join(root, file);
    writeFileSync(full, change(readFileSync(full, "utf8")));
  };
  const json = (file, change) =>
    edit(file, (text) => {
      const data = JSON.parse(text);
      change(data);
      return `${JSON.stringify(data, null, 2)}\n`;
    });
  const replace = (file, pattern) =>
    edit(file, (text) => {
      if (!pattern.test(text)) throw new Error(`No version to replace in ${file}`);
      return text.replace(pattern, `$1${version}$2`);
    });

  json("package.json", (data) => (data.version = version));
  json("package-lock.json", (data) => {
    data.version = version;
    data.packages[""].version = version;
  });
  json("src-tauri/tauri.conf.json", (data) => (data.version = version));
  for (const file of ["src-tauri/Cargo.toml", "src-tauri/core/Cargo.toml"]) {
    replace(file, /^(\[package\][^[]*?\nversion = ")[^"]*(")/);
  }
  for (const name of ["kekenik", "kekenik-core"]) {
    replace(
      "src-tauri/Cargo.lock",
      new RegExp(`(name = "${name}"\\r?\\nversion = ")[^"]*(")`),
    );
  }
  json("src/release-notes.json", (data) => (data.notes = noteLines(notes)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const version = process.env.RELEASE_VERSION ?? "";
  if (process.argv.includes("--check")) {
    if (!isVersion(version)) {
      console.error(
        `::error::"${version}" is not a version such as 1.2.3 or 1.2.3-beta.1`,
      );
      process.exit(1);
    }
  } else {
    setVersion(process.cwd(), version, process.env.RELEASE_NOTES ?? "");
  }
}
