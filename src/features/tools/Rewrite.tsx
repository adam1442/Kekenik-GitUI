/** Reset, and cherry-picking several commits. */
import { useState } from "react";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { perform } from "@/features/changes/operations";
import { resetTo, type ResetMode } from "@/features/history/actions";
import { abortOperation, cherryPick, isOnServer, log } from "@/git";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { askToConfirm } from "@/stores/confirm";
import { useTools } from "@/stores/tools";
import {
  card,
  CommitLine,
  CommitList,
  commitLabel,
  Note,
  Select,
  Status,
  useLoad,
} from "./shared";

const actions = t.commitActions;

export function Reset() {
  const repository = useApp((s) => s.repository)!;
  const wanted = useTools.getState().target.revision;
  const [target, setTarget] = useState(wanted ?? "");
  const [mode, setMode] = useState<ResetMode>("mixed");
  const recent = useLoad((repo) => log(repo, { limit: 50 }), []);
  const preview = useLoad(
    async (repo) => {
      const leaving = await log(repo, { revisions: [`${target}..HEAD`], limit: 100 });
      const oldest = leaving.commits.at(-1);
      const published = oldest ? await isOnServer(repo, oldest.oid) : false;
      return { leaving: leaving.commits, published };
    },
    target ? [target] : null,
  );
  const options = (recent.data?.commits.slice(1) ?? []).map((c) => ({
    value: c.oid,
    label: commitLabel(c),
  }));
  // A position from the reflog need not be among the recent commits.
  if (wanted && !options.some((option) => option.value === wanted)) {
    options.unshift({ value: wanted, label: wanted.slice(0, 7) });
  }
  const edited = repository.changes.length;
  return (
    <div className="flex flex-col gap-4">
      <Select
        label={t.tools.reset.target}
        value={target}
        onChange={setTarget}
        options={options}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label-md">{t.tools.reset.mode}</legend>
        {(["soft", "mixed", "hard"] as const).map((id) => (
          <label key={id} className={`${card} flex gap-2`}>
            <input
              type="radio"
              name="mode"
              checked={mode === id}
              onChange={() => setMode(id)}
            />
            <span className="flex flex-col">
              <span className="text-label-lg">{actions.resetModes[id].label}</span>
              <span className="text-body-sm text-on-surface-variant">
                {actions.resetModes[id].hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {target && <Status state={preview} />}
      {preview.data && (
        <section aria-label={t.tools.preview} className="flex flex-col gap-2">
          <h2 className="text-headline-md">
            {t.tools.reset.leaving(preview.data.leaving.length)}
          </h2>
          <CommitList commits={preview.data.leaving} />
          {edited > 0 && (
            <Note warn={mode === "hard"}>{t.tools.reset.edited(edited)}</Note>
          )}
          {preview.data.published && <Note warn>{t.tools.published}</Note>}
          <Note>{t.tools.reset.recovery}</Note>
        </section>
      )}
      <Button
        size="lg"
        variant="primary"
        className="self-start"
        disabled={!preview.data}
        onClick={() =>
          askToConfirm({
            title: actions.resetTitle(repository.branch ?? "HEAD"),
            description: `${actions.resetModes[mode].hint} ${t.tools.reset.recovery}`,
            confirm: actions.resetConfirm,
            danger: true,
            onConfirm: () => void resetTo(target, mode).then(() => setTarget("")),
          })
        }
      >
        {t.tools.reset.apply}
      </Button>
    </div>
  );
}

export function CherryPick() {
  const repository = useApp((s) => s.repository)!;
  const [source, setSource] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const commits = useLoad(
    (repo) =>
      log(repo, { revisions: [`HEAD..refs/heads/${source}`], limit: 100 }).then(
        (page) => page.commits,
      ),
    source ? [source] : null,
  );
  // Oldest first, the order in which they are applied.
  const chosen = (commits.data ?? []).filter((c) => picked.has(c.oid)).reverse();
  const apply = () =>
    void perform(async (repo) => {
      const merge = chosen.some((c) => c.parents.length > 1);
      const outcome = await cherryPick(
        repo,
        chosen.map((c) => c.oid),
        merge ? 1 : undefined,
      );
      if (outcome.result === "conflicts") {
        notify({
          kind: "error",
          title: actions.conflicts,
          body: actions.conflictsBody,
          actions: [
            { label: actions.abort, run: () => void perform(() => abortOperation(repo)) },
          ],
        });
        useApp.getState().setView("changes");
      } else {
        notify({ kind: "success", title: t.tools.pick.done });
      }
      setPicked(new Set());
    });
  return (
    <div className="flex flex-col gap-4">
      <Select
        label={t.tools.pick.source}
        value={source}
        onChange={(value) => {
          setSource(value);
          setPicked(new Set());
        }}
        options={repository.branches
          .filter((name) => name !== repository.branch)
          .map((name) => ({ value: name, label: name }))}
      />
      <Note>{t.tools.pick.explain}</Note>
      {source && <Status state={commits} />}
      {commits.data?.length === 0 && <p>{t.tools.none}</p>}
      <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {commits.data?.map((commit) => (
          <li key={commit.oid}>
            <label className="flex items-center gap-3 rounded-sm bg-surface-high px-3 py-2">
              <input
                type="checkbox"
                checked={picked.has(commit.oid)}
                onChange={() => {
                  const next = new Set(picked);
                  if (!next.delete(commit.oid)) next.add(commit.oid);
                  setPicked(next);
                }}
              />
              <CommitLine commit={commit} />
            </label>
          </li>
        ))}
      </ul>
      <Button
        size="lg"
        variant="primary"
        className="self-start"
        disabled={!chosen.length}
        onClick={() =>
          askToConfirm({
            title: t.tools.pick.confirmTitle,
            body: <CommitList commits={chosen} />,
            confirm: t.tools.pick.confirm,
            onConfirm: apply,
          })
        }
      >
        {t.tools.pick.apply(chosen.length)}
      </Button>
    </div>
  );
}
