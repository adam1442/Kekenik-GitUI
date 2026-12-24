import { appendFileSync } from "node:fs";
import { execFile, execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { GitRunner, RepoFiles } from "@/platform/types";
import type { Repo } from "@/git/types";

const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_EDITOR: ":",
  GIT_SEQUENCE_EDITOR: ":",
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
export function createNodeGitRunner(
  overrides: Record<string, string | undefined> = {},
): GitRunner {
  return {
    run: (repository, args, { stdin, signal, timeoutMs, onProgress } = {}) =>
      new Promise((resolve, reject) => {
        // Used to collect real command lines for the Rust allowlist.
        const record = process.env.KEKENIK_RECORD;
        if (record) appendFileSync(record, `${JSON.stringify({ args, stdin })}\n`);
        const child = execFile(
          "git",
          ["-c", "core.quotepath=false", ...args],
          {
            cwd: repository,
            env: { ...env, ...overrides },
            encoding: "buffer",
            maxBuffer: 16 * 1024 * 1024,
            signal,
            timeout: timeoutMs,
          },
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
        if (onProgress) {
          child.stderr?.on("data", (chunk: Buffer) => {
            chunk
              .toString()
              .split(/[\r\n]+/)
              .filter(Boolean)
              .forEach(onProgress);
          });
        }
        // Git may exit without reading all of its input.
        child.stdin?.on("error", () => {});
        child.stdin?.end(stdin === undefined ? undefined : encodeText(stdin));
      }),
  };
}

export const nodeGitRunner = createNodeGitRunner();

export const nodeFiles: RepoFiles = {
  async read(repository, file) {
    const data = readFileSync(path.join(repository, file));
    const binary = data.subarray(0, 8000).includes(0);
    return {
      text: binary || data.length > 2 * 1024 * 1024 ? null : decodeBytes(data),
      binary,
      size: data.length,
    };
  },
  async write(repository, file, text) {
    writeFileSync(path.join(repository, file), encodeText(text));
  },
  async readBase64(repository, file) {
    return readFileSync(path.join(repository, file)).toString("base64");
  },
  async stateExists(repository, name) {
    return existsSync(path.join(repository, ".git", name));
  },
};

export function temporaryFolder(prefix = "kekenik-") {
  // `native` expands Windows short names, so paths compare equal with git's.
  const root = realpathSync.native(mkdtempSync(path.join(tmpdir(), prefix)));
  return {
    root,
    remove: () => rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}

export function tempRepository(prefix?: string) {
  const { root, remove } = temporaryFolder(prefix);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, env, stdio: "pipe" }).toString();
  git("init", "--quiet", "--initial-branch=main");
  const write = (name: string, text: string | Uint8Array) => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  };
  const repo: Repo = { git: nodeGitRunner, files: nodeFiles, path: root };
  return {
    root,
    repo,
    git,
    write,
    read: (name: string) => readFileSync(path.join(root, name), "utf8"),
    exists: (name: string) => existsSync(path.join(root, name)),
    size: (name: string) => statSync(path.join(root, name)).size,
    /** Writes the files and commits everything. */
    commit(message: string, files: Record<string, string> = {}) {
      for (const [name, text] of Object.entries(files)) write(name, text);
      git("add", "--all");
      git("commit", "--quiet", "--allow-empty", "-m", message);
      return git("rev-parse", "HEAD").trim();
    },
    remove,
  };
}
