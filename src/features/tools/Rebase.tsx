/** Interactive rebase as a list: reorder, combine, rename and drop commits. */
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useRef, useState } from "react";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { perform } from "@/features/changes/operations";
import { resetTo } from "@/features/history/actions";
import {
  interactiveRebase,
  isOnServer,
  log,
  messageOf,
  planProblem,
  rebaseRange,
  type Commit,
  type RebaseAction,
  type RebaseStep,
} from "@/git";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useTools } from "@/stores/tools";
import { commitLabel, field, Note, Select, short, Status, useLoad } from "./shared";

const words = t.tools.rebase;

interface Row extends RebaseStep {
  commit: Commit;
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function Rebase() {
  const [base, setBase] = useState(useTools.getState().target.revision ?? "");
  const recent = useLoad((repo) => log(repo, { limit: 31 }), []);
  const range = useLoad(
    async (repo) => {
      const commits = await rebaseRange(repo, base);
      const published = commits[0] ? await isOnServer(repo, commits[0].oid) : false;
      return { commits, published };
    },
    base ? [base] : null,
  );
  // The newest commit cannot be a starting point: nothing comes after it.
  const bases = recent.data?.commits.slice(1) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Select
        label={words.base}
        value={base}
        onChange={setBase}
        options={bases.map((c) => ({ value: c.oid, label: commitLabel(c) }))}
      />
      <Note>{words.explain}</Note>
      <Status state={recent} />
      {base && <Status state={range} />}
      {range.data?.published && <Note warn>{t.tools.published}</Note>}
      {range.data && (
        <Plan
          // A changed history starts a new plan.
          key={range.data.commits.map((c) => c.oid).join()}
          base={base}
          commits={range.data.commits}
          onDone={() => setBase("")}
        />
      )}
    </div>
  );
}

function Plan({
  base,
  commits,
  onDone,
}: {
  base: string;
  commits: Commit[];
  onDone: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    commits.map((commit) => ({ oid: commit.oid, action: "pick", commit })),
  );
  // Pointer events: native drag and drop is taken over by the desktop window.
  const dragged = useRef<string | null>(null);
  const drop = (index: number) => {
    const from = rows.findIndex((row) => row.oid === dragged.current);
    if (from >= 0) setRows(move(rows, from, index));
  };
  const change = (oid: string, patch: Partial<Row>) =>
    setRows(rows.map((row) => (row.oid === oid ? { ...row, ...patch } : row)));

  // What the history will look like, with the messages that will be used.
  const result: { key: string; message: string }[] = [];
  const steps: RebaseStep[] = rows.map(({ oid, action, message, commit }) => {
    const own = message ?? messageOf(commit);
    const previous = result.at(-1);
    if (action === "squash" && previous) {
      previous.message = message ?? `${previous.message}\n\n${messageOf(commit)}`;
      return { oid, action, message };
    }
    if (action !== "drop") result.push({ key: oid, message: own });
    return { oid, action, message: action === "reword" ? own : undefined };
  });
  const problem = planProblem(steps);
  const changed = rows.some((r, i) => r.action !== "pick" || r.oid !== commits[i]!.oid);
  const dropped = rows.filter((row) => row.action === "drop").length;

  const apply = () =>
    void perform(async (repo) => {
      const point = await interactiveRebase(repo, base, steps);
      notify({
        kind: "success",
        title: point ? words.done : words.unchanged,
        actions: point
          ? [{ label: words.undo, run: () => void resetTo(point.oid, "hard") }]
          : [],
      });
      onDone();
    });

  return (
    <>
      <ul className="flex flex-col gap-2" onPointerLeave={() => (dragged.current = null)}>
        {rows.map((row, index) => (
          <li
            key={row.oid}
            data-testid="rebase-row"
            onPointerEnter={() => dragged.current && drop(index)}
            onPointerUp={() => (dragged.current = null)}
            className="flex flex-col gap-2 rounded-sm border border-outline-variant bg-surface-high p-2"
          >
            <div className="flex items-center gap-2">
              <span
                title={words.drag}
                className="cursor-grab touch-none p-1 select-none"
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.releasePointerCapture?.(event.pointerId);
                  dragged.current = row.oid;
                }}
              >
                <GripVertical className="size-4" aria-hidden />
              </span>
              <select
                aria-label={words.action(row.commit.subject)}
                className={`${field} w-48! shrink-0`}
                value={row.action}
                onChange={(event) => {
                  const action = event.target.value as RebaseAction;
                  change(row.oid, { action, message: undefined });
                }}
              >
                {(["pick", "reword", "squash", "drop"] as const).map((action) => (
                  <option key={action} value={action}>
                    {words.actions[action]}
                  </option>
                ))}
              </select>
              <span
                className={`min-w-0 flex-1 truncate ${row.action === "drop" ? "line-through opacity-60" : ""}`}
                dir="auto"
              >
                <code className="font-mono text-mono-sm">{short(row.oid)}</code>{" "}
                {row.commit.subject}
              </span>
              <Button
                size="icon"
                aria-label={words.up}
                disabled={index === 0}
                onClick={() => setRows(move(rows, index, index - 1))}
              >
                <ArrowUp className="size-4" aria-hidden />
              </Button>
              <Button
                size="icon"
                aria-label={words.down}
                disabled={index === rows.length - 1}
                onClick={() => setRows(move(rows, index, index + 1))}
              >
                <ArrowDown className="size-4" aria-hidden />
              </Button>
            </div>
            {(row.action === "reword" || row.action === "squash") && (
              <textarea
                aria-label={words.message}
                dir="auto"
                rows={3}
                className={field}
                value={
                  row.message ??
                  (row.action === "reword"
                    ? messageOf(row.commit)
                    : (result.find((r) => r.message.includes(messageOf(row.commit)))
                        ?.message ?? messageOf(row.commit)))
                }
                onChange={(event) => change(row.oid, { message: event.target.value })}
              />
            )}
          </li>
        ))}
      </ul>
      <section aria-label={words.result}>
        <h2 className="text-headline-md">{words.result}</h2>
        <ol className="mt-2 flex flex-col gap-1">
          {result.map((item) => (
            <li key={item.key} className="truncate rounded-sm bg-surface-low px-3 py-1">
              {item.message.split("\n")[0]}
            </li>
          ))}
        </ol>
      </section>
      {problem && <Note warn>{t.errors["rebase-plan"].fix}</Note>}
      <Button
        size="lg"
        variant="primary"
        className="self-start"
        disabled={!changed || problem !== null}
        onClick={() =>
          askToConfirm({
            title: words.confirmTitle,
            description: words.confirmBody(dropped),
            confirm: words.confirm,
            danger: true,
            onConfirm: apply,
          })
        }
      >
        {words.apply}
      </Button>
    </>
  );
}
