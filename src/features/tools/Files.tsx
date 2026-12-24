/** Ignore rules, submodules and Git LFS. */
import { Terminal } from "lucide-react";
import { useState } from "react";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { perform } from "@/features/changes/operations";
import {
  isLfsPointer,
  lfsPatterns,
  listSubmodules,
  readOptional,
  type Repo,
} from "@/git";
import { stagedFilesArgs } from "@/git/args";
import { displayPath } from "@/git/bytes";
import { output } from "@/git/exec";
import { parseNul } from "@/git/parse";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { field, Note, short, Status, useLoad } from "./shared";

const lines = (text: string) => text.split(/\r?\n/).filter((line) => line.trim());

export function Ignore() {
  const file = useLoad((repo) => readOptional(repo, ".gitignore"), []);
  return (
    <div className="flex flex-col gap-3">
      <Note>{t.tools.ignore.explain}</Note>
      <Status state={file} />
      {typeof file.data === "string" && (
        <IgnoreEditor saved={file.data} onSaved={file.reload} />
      )}
    </div>
  );
}

function IgnoreEditor({ saved, onSaved }: { saved: string; onSaved: () => void }) {
  const words = t.tools.ignore;
  const [draft, setDraft] = useState<string | null>(null);
  // A text box only knows "\n"; keep the file's own line endings.
  const windows = saved.includes("\r\n");
  const text = draft ?? saved.replace(/\r\n/g, "\n");
  const before = lines(saved);
  const after = lines(text);
  const added = after.filter((line) => !before.includes(line)).length;
  const removed = before.filter((line) => !after.includes(line)).length;
  const write = (contents: string) =>
    perform((repo) => repo.files.write(repo.path, ".gitignore", contents)).then(() => {
      setDraft(null);
      onSaved();
    });
  const save = () => {
    const ended = text && !text.endsWith("\n") ? `${text}\n` : text;
    void write(windows ? ended.replace(/\n/g, "\r\n") : ended).then(() =>
      notify({
        kind: "success",
        title: words.saved,
        actions: [{ label: words.undo, run: () => void write(saved) }],
      }),
    );
  };
  return (
    <>
      <textarea
        aria-label={words.label}
        dir="ltr"
        rows={16}
        className={`${field} font-mono text-mono-md`}
        value={text}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex items-center gap-3">
        <Button variant="primary" size="lg" disabled={draft === null} onClick={save}>
          {words.save}
        </Button>
        {draft !== null && <span>{words.changes(added, removed)}</span>}
      </div>
    </>
  );
}

function TerminalButton() {
  const platform = useApp((s) => s.platform);
  const path = useApp((s) => s.repository?.path);
  if (!platform?.system.isDesktop || !path) return null;
  return (
    <Button
      className="self-start"
      onClick={() =>
        void platform.system
          .openTerminal(path)
          .catch((error) => useApp.setState({ error: toPlatformError(error) }))
      }
    >
      <Terminal className="size-4" aria-hidden />
      {t.palette.terminal.label}
    </Button>
  );
}

const Command = ({ text }: { text: string }) => (
  <pre
    dir="ltr"
    className="rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-md select-text"
  >
    {text}
  </pre>
);

export function Submodules() {
  const words = t.tools.submodules;
  const list = useLoad(listSubmodules, []);
  return (
    <div className="flex flex-col gap-3">
      <Note>{words.explain}</Note>
      <Status state={list} />
      {list.data?.length === 0 && <p>{words.none}</p>}
      <ul className="flex flex-col gap-2">
        {list.data?.map((module) => (
          <li
            key={module.path}
            className="flex justify-between gap-3 rounded-sm bg-surface-high px-3 py-2"
          >
            <span className="truncate font-mono">{displayPath(module.path)}</span>
            <span className="text-body-sm text-on-surface-variant">
              {short(module.oid)} ·{" "}
              {[
                module.commitChanged && words.moved,
                module.modified && words.modified,
                module.untracked && words.untracked,
              ]
                .filter(Boolean)
                .join(", ") || words.clean}
            </span>
          </li>
        ))}
      </ul>
      {!!list.data?.length && (
        <>
          <Command text={words.command} />
          <TerminalButton />
        </>
      )}
    </div>
  );
}

/** Looks for placeholders among a few files that a simple `*.ext` rule covers. */
async function detectLfs(repo: Repo) {
  const patterns = lfsPatterns((await readOptional(repo, ".gitattributes")) ?? "");
  const pointers: string[] = [];
  if (patterns.length) {
    const suffixes = patterns.filter((p) => p.startsWith("*.")).map((p) => p.slice(1));
    const tracked = parseNul(await output(repo, stagedFilesArgs()))
      .map((entry) => entry.slice(entry.indexOf("\t") + 1))
      .filter((path) => suffixes.some((suffix) => path.endsWith(suffix)))
      .slice(0, 30);
    for (const path of tracked) {
      // A deleted or unreadable file is simply not reported.
      const content = await repo.files.read(repo.path, path).catch(() => null);
      if (content?.text && isLfsPointer(content.text)) pointers.push(path);
    }
  }
  return { patterns, pointers };
}

export function Lfs() {
  const words = t.tools.lfs;
  const state = useLoad(detectLfs, []);
  return (
    <div className="flex flex-col gap-3">
      <Note>{words.explain}</Note>
      <Status state={state} />
      {state.data && !state.data.patterns.length && <p>{words.none}</p>}
      {!!state.data?.patterns.length && (
        <>
          <p>{words.uses}</p>
          <Command text={state.data.patterns.join("\n")} />
          {!!state.data.pointers.length && (
            <>
              <Note warn>{words.pointers}</Note>
              <Command text={state.data.pointers.map(displayPath).join("\n")} />
            </>
          )}
          <p>{words.guide}</p>
          <Command text={words.commands} />
          <TerminalButton />
        </>
      )}
    </div>
  );
}
