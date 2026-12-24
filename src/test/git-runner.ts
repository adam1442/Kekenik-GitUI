import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { GitRunner } from "@/platform/types";

const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  LC_ALL: "C",
};

/** Spawns the real `git`, mirroring what the Rust runner does. */
export const nodeGitRunner: GitRunner = {
  run: (repository, args) =>
    new Promise((resolve, reject) => {
      execFile(
        "git",
        ["-c", "core.quotepath=false", ...args],
        { cwd: repository, env },
        (error, stdout, stderr) => {
          if (error && typeof error.code !== "number") return reject(error);
          resolve({ code: error ? Number(error.code) : 0, stdout, stderr });
        },
      );
    }),
};

export function tempRepository() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kekenik-")));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env });
  git("init", "--quiet", "--initial-branch=main");
  return {
    root,
    git,
    write: (name: string, text: string) => writeFileSync(path.join(root, name), text),
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
