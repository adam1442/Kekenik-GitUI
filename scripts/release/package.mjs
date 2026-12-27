// Turns this system's build into its release package in release-assets/.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { writeLicenses } from "./licenses.mjs";
import { packageNames } from "./manifest.mjs";

const root = process.cwd();
const names = packageNames(process.env.RELEASE_VERSION);
const assets = path.join(root, "release-assets");
const target = path.join(root, "src-tauri/target");
const run = (command, args, cwd = root) =>
  execFileSync(command, args, { cwd, stdio: "inherit" });
mkdirSync(assets, { recursive: true });

function windows() {
  const staging = path.join(root, "release-staging");
  const folder = path.join(staging, "Kekenik");
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  const executable = path.join(folder, "Kekenik.exe");
  copyFileSync(path.join(target, "release/kekenik.exe"), executable);
  // A portable program cannot rely on an installed Visual C++ runtime.
  if (readFileSync(executable).includes("VCRUNTIME140")) {
    throw new Error("Kekenik.exe needs VCRUNTIME140.dll; link the C runtime statically");
  }
  writeLicenses(root, path.join(folder, "licenses"));
  writeFileSync(
    path.join(folder, "READ ME - Kekenik.txt"),
    "Start Kekenik.exe. No installation is needed.\r\n" +
      "Git 2.35 or newer must be installed: https://git-scm.com/download/win\r\n" +
      "Kekenik keeps everything it saves in the kekenik-data folder beside it.\r\n" +
      'If Windows shows "Windows protected your PC", choose More info, then Run anyway.\r\n',
  );
  run(
    "7z",
    ["a", "-bso0", "-tzip", path.join(assets, names["windows-x86_64"]), "Kekenik"],
    staging,
  );
}

function linux() {
  const folder = path.join(target, "release/bundle/appimage");
  const image = readdirSync(folder).find((name) => name.endsWith(".AppImage"));
  if (!image) throw new Error("No AppImage was built");
  copyFileSync(path.join(folder, image), path.join(assets, names["linux-x86_64"]));
}

if (process.platform === "win32") windows();
else linux();
