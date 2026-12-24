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

const ESCAPE = 0x10ff00;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Mirrors `bytes::decode` in Rust. */
export function decodeBytes(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length;) {
    const lead = bytes[i];
    const length = lead < 0x80 ? 1 : lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
    let text: string | null = null;
    try {
      text = utf8.decode(bytes.subarray(i, i + length));
    } catch {
      // Not UTF-8: escape this byte and continue with the next.
    }
    const code = text?.codePointAt(0) ?? 0;
    if (text !== null && !(code >= ESCAPE + 0x80 && code <= ESCAPE + 0xff)) {
      out += text;
      i += length;
    } else {
      out += String.fromCodePoint(ESCAPE + lead);
      i += 1;
    }
  }
  return out;
}

export function encodeText(text: string): Buffer {
  return Buffer.concat(
    Array.from(text, (char) => {
      const code = char.codePointAt(0)!;
      return code >= ESCAPE + 0x80 && code <= ESCAPE + 0xff
        ? Buffer.from([code - ESCAPE])
        : Buffer.from(char, "utf8");
    }),
  );
}

/** Spawns the real `git`, mirroring what the Rust runner does. */
export const nodeGitRunner: GitRunner = {
  run: (repository, args, { stdin, signal, timeoutMs } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        "git",
        ["-c", "core.quotepath=false", ...args],
        { cwd: repository, env, encoding: "buffer", signal, timeout: timeoutMs },
        (error, stdout, stderr) => {
          if (signal?.aborted) return reject({ code: "cancelled", detail: "" });
          if (error?.killed) return reject({ code: "timed-out", detail: "" });
          if (error && typeof error.code !== "number") return reject(error);
          resolve({
            code: error ? Number(error.code) : 0,
            stdout: decodeBytes(stdout),
            stderr: stderr.toString(),
          });
        },
      );
      child.stdin?.end(stdin === undefined ? undefined : encodeText(stdin));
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
