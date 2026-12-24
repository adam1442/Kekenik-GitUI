// Collects Kekenik's licence and those of what it is built with.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const texts = (folder) =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter((e) => e.isFile() && /^(licen[cs]e|copying|notice)/i.test(e.name))
        .map((e) => readFileSync(path.join(folder, e.name), "utf8").trim())
    : [];

const entry = (name, version, licence, folder) =>
  [`=== ${name} ${version} (${licence ?? "see package"})`, ...texts(folder), ""].join(
    "\n\n",
  );

export function writeLicenses(root, output, mingit) {
  mkdirSync(output, { recursive: true });
  copyFileSync(path.join(root, "LICENSE"), path.join(output, "Kekenik-LICENSE.txt"));
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  const npm = Object.entries(lock.packages)
    .filter(([key, value]) => key && !value.dev)
    .map(([key, value]) =>
      entry(
        key.split("node_modules/").pop(),
        value.version,
        value.license,
        path.join(root, key),
      ),
    );
  const metadata = JSON.parse(
    execFileSync("cargo", ["metadata", "--format-version", "1", "--locked"], {
      cwd: path.join(root, "src-tauri"),
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    }),
  );
  const crates = metadata.packages
    .filter((p) => p.source)
    .map((p) => entry(p.name, p.version, p.license, path.dirname(p.manifest_path)));
  writeFileSync(
    path.join(output, "THIRD-PARTY-LICENSES.txt"),
    [...npm, ...crates].join("\n"),
  );
  writeFileSync(
    path.join(output, "GIT-NOTICE.txt"),
    `The git folder is MinGit ${mingit.version}, an unmodified part of Git for Windows,\n` +
      `licensed under the GNU GPL version 2 (see git/LICENSE.txt).\n` +
      `Source code: ${mingit.source}\n`,
  );
}
