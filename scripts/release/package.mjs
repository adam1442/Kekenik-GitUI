// Turns this system's build into its release package in release-assets/.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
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

async function windows() {
  const mingit = JSON.parse(readFileSync("scripts/release/mingit.json", "utf8"));
  const staging = path.join(root, "release-staging");
  const folder = path.join(staging, "Kekenik");
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  const response = await fetch(mingit.url);
  if (!response.ok) throw new Error(`MinGit download failed: ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha256").update(archive).digest("hex");
  if (digest !== mingit.sha256) throw new Error(`MinGit checksum mismatch: ${digest}`);
  const zip = path.join(staging, "mingit.zip");
  writeFileSync(zip, archive);
  run("7z", ["x", "-bso0", `-o${path.join(folder, "git")}`, zip]);
  // Tells the updater that this git folder is ours to replace.
  writeFileSync(path.join(folder, "git/KEKENIK-MINGIT.txt"), `${mingit.version}\n`);

  const executable = path.join(folder, "Kekenik.exe");
  copyFileSync(path.join(target, "release/kekenik.exe"), executable);
  // A portable program cannot rely on an installed Visual C++ runtime.
  if (readFileSync(executable).includes("VCRUNTIME140")) {
    throw new Error("Kekenik.exe needs VCRUNTIME140.dll; link the C runtime statically");
  }
  writeLicenses(root, path.join(folder, "licenses"), mingit);
  writeFileSync(
    path.join(folder, "READ ME - Kekenik.txt"),
    "Start Kekenik.exe. No installation is needed.\r\n" +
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

function macos() {
  const app = path.join(
    target,
    "universal-apple-darwin/release/bundle/macos/Kekenik.app",
  );
  if (!existsSync(app)) throw new Error("No Kekenik.app was built");
  run("codesign", ["--verify", "--deep", "--strict", app]);
  const binary = path.join(app, "Contents/MacOS/kekenik");
  run("lipo", [binary, "-verify_arch", "x86_64", "arm64"]);
  run("ditto", [
    "-c",
    "-k",
    "--keepParent",
    app,
    path.join(assets, names["darwin-universal"]),
  ]);
}

if (process.platform === "win32") await windows();
else if (process.platform === "darwin") macos();
else linux();
