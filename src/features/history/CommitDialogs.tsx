import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { isValidRefName, type Commit } from "@/git";
import { leftRightCountArgs } from "@/git/args";
import { output } from "@/git/exec";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";
import {
  branchFrom,
  cherryPickCommit,
  resetTo,
  revertCommit,
  tagCommit,
} from "./actions";
import type { ResetMode } from "./actions";
import { shortHash } from "./format";
import { useCommitDialog, type CommitDialog } from "./menu";

const words = t.commitActions;
const INPUT =
  "h-9 w-full rounded-sm border border-outline-variant bg-surface-lowest px-3 outline-none focus:border-primary";
const DANGER =
  "border-error bg-error-container text-on-error-container hover:bg-error-container hover:brightness-110";

const close = () => useCommitDialog.getState().close();

function Form({
  confirm,
  disabled,
  danger,
  onConfirm,
  children,
}: {
  confirm: string;
  disabled?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (disabled) return;
    close();
    onConfirm();
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      {children}
      <div className="flex justify-end gap-2">
        <Button size="lg" onClick={close}>
          {t.common.cancel}
        </Button>
        <Button
          type="submit"
          size="lg"
          variant="primary"
          disabled={disabled}
          className={cn(danger && DANGER)}
        >
          {confirm}
        </Button>
      </div>
    </form>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1 text-label-md">
    {label}
    {children}
  </label>
);

function NameForm({ commit, tag }: { commit: Commit; tag: boolean }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [switchTo, setSwitchTo] = useState(true);
  return (
    <Form
      confirm={tag ? words.createTag : words.create}
      disabled={!isValidRefName(name)}
      onConfirm={() =>
        void (tag
          ? tagCommit(commit.oid, name, message)
          : branchFrom(commit.oid, name, switchTo))
      }
    >
      <Field label={tag ? words.tagName : words.branchName}>
        <input
          autoFocus
          dir="ltr"
          className={cn(INPUT, "font-mono")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      {tag ? (
        <Field label={words.tagMessage}>
          <input
            className={INPUT}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
      ) : (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={switchTo}
            onChange={(e) => setSwitchTo(e.target.checked)}
          />
          {words.switchNow}
        </label>
      )}
    </Form>
  );
}

function ResetForm({ commit }: { commit: Commit }) {
  const [mode, setMode] = useState<ResetMode>("mixed");
  const [leaving, setLeaving] = useState<number | null>(null);
  const repository = useApp((s) => s.repository)!;
  const platform = useApp((s) => s.platform)!;
  const edited = repository.changes.filter((c) => c.kind !== "untracked").length;

  useEffect(() => {
    let current = true;
    const repo = { git: platform.git, path: repository.path };
    void output(repo, leftRightCountArgs(commit.oid, "HEAD")).then(
      (out) => current && setLeaving(Number(out.split("\t")[1])),
      () => current && setLeaving(0),
    );
    return () => {
      current = false;
    };
  }, [commit.oid, platform, repository.path]);

  return (
    <Form
      confirm={words.resetConfirm}
      danger={mode === "hard"}
      disabled={leaving === null}
      onConfirm={() => void resetTo(commit.oid, mode)}
    >
      {leaving !== null && <p>{words.resetBody(leaving)}</p>}
      <fieldset className="flex flex-col gap-2">
        {(["soft", "mixed", "hard"] as const).map((value) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer gap-3 rounded-sm border p-3",
              mode === value
                ? "border-primary bg-surface-high"
                : "border-outline-variant",
            )}
          >
            <input
              type="radio"
              name="mode"
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            <span className="flex flex-col">
              <span className="text-label-lg">{words.resetModes[value].label}</span>
              <span className="text-body-sm text-on-surface-variant">
                {words.resetModes[value].hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {mode === "hard" && edited > 0 && (
        <p
          role="alert"
          className="rounded-sm bg-error-container p-3 text-on-error-container"
        >
          {words.resetLoses(edited)}
        </p>
      )}
    </Form>
  );
}

function Body({ kind, commit }: { kind: CommitDialog; commit: Commit }) {
  const merge = commit.parents.length > 1;
  if (kind === "branch" || kind === "tag") {
    return <NameForm commit={commit} tag={kind === "tag"} />;
  }
  if (kind === "reset") return <ResetForm commit={commit} />;
  return (
    <Form
      confirm={kind === "revert" ? words.revert : words.cherryPick}
      onConfirm={() =>
        void (kind === "revert" ? revertCommit : cherryPickCommit)(commit.oid, merge)
      }
    >
      {kind === "revert" && merge && <p>{words.revertMerge}</p>}
    </Form>
  );
}

export function CommitDialogs() {
  const dialog = useCommitDialog((s) => s.dialog);
  const branch = useApp((s) => s.repository?.branch) ?? words.detached;
  if (!dialog) return null;
  const { kind, commit } = dialog;
  const header = {
    branch: [words.branch, words.branchHint],
    tag: [words.tag, words.tagHint],
    revert: [words.revertTitle, words.revertBody],
    "cherry-pick": [words.cherryTitle, words.cherryBody(branch)],
    reset: [words.resetTitle(branch), words.resetHint],
  }[kind];
  return (
    <Dialog title={header[0]!} description={header[1]} onClose={close}>
      <p className="truncate rounded-sm bg-surface-lowest px-3 py-2">
        <code className="me-2 font-mono text-primary">{shortHash(commit.oid)}</code>
        {commit.subject}
      </p>
      <Body kind={kind} commit={commit} />
    </Dialog>
  );
}
