// Signs the packages and writes latest.json, latest.json.sig and SHA256SUMS.
//   node scripts/release/manifest.mjs <assets folder>
// Needs RELEASE_VERSION, RELEASE_NOTES and the TAURI_SIGNING_PRIVATE_KEY pair.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isVersion, noteLines } from "./set-version.mjs";

export const REPOSITORY = "adam1442/Kekenik-GitUI";

export const packageNames = (version) => ({
  "windows-x86_64": `Kekenik-${version}-windows-x64-portable.zip`,
  "linux-x86_64": `Kekenik-${version}-linux-x64.AppImage`,
  "darwin-universal": `Kekenik-${version}-macos-universal.zip`,
});

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

function tauriSign(file) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  execFileSync(
    process.execPath,
    [path.join(root, "node_modules/@tauri-apps/cli/tauri.js"), "signer", "sign", file],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
}

/** `sign` writes `<file>.sig`. Every platform's package must be present. */
export function writeManifest(assets, version, notes, sign = tauriSign) {
  if (!isVersion(version)) throw new Error(`Not a semantic version: "${version}"`);
  const signature = (file) => {
    sign(file);
    return readFileSync(`${file}.sig`, "utf8").trim();
  };
  const platforms = {};
  for (const [platform, name] of Object.entries(packageNames(version))) {
    const file = path.join(assets, name);
    platforms[platform] = {
      url: `https://github.com/${REPOSITORY}/releases/download/v${version}/${name}`,
      size: statSync(file).size,
      sha256: sha256(file),
      signature: signature(file),
    };
    rmSync(`${file}.sig`);
  }
  const manifest = {
    version,
    notes: noteLines(notes).join("\n"),
    pub_date: new Date().toISOString(),
    platforms,
  };
  const latest = path.join(assets, "latest.json");
  writeFileSync(latest, `${JSON.stringify(manifest, null, 2)}\n`);
  signature(latest);
  const sums = readdirSync(assets)
    .filter((name) => name !== "SHA256SUMS")
    .sort()
    .map((name) => `${sha256(path.join(assets, name))}  ${name}\n`);
  writeFileSync(path.join(assets, "SHA256SUMS"), sums.join(""));
  return manifest;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const name of [
    "TAURI_SIGNING_PRIVATE_KEY",
    "TAURI_SIGNING_PRIVATE_KEY_PASSWORD",
  ]) {
    if (!process.env[name]) {
      console.error(`::error::${name} is not set. See docs/RELEASING.md.`);
      process.exit(1);
    }
  }
  writeManifest(
    process.argv[2],
    process.env.RELEASE_VERSION ?? "",
    process.env.RELEASE_NOTES ?? "",
  );
}
