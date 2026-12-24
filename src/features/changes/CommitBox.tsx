import { CircleCheck, UserPlus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  EMPTY_DRAFT,
  invalidCoauthors,
  splitMessage,
  SUMMARY_GOOD,
  SUMMARY_MAX,
} from "@/app/commit-message";
import { Button } from "@/components/ui/button";
import { getCommit, isPublished, type RepositorySnapshot } from "@/git";
import { t } from "@/i18n/en";
import { useChanges } from "@/stores/changes";
import { useSettings, type Draft } from "@/stores/settings";
import { cn } from "@/utils/cn";
import { commitStaged, currentRepo, errorToast, saveDraft } from "./operations";

const FIELD =
  "w-full rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 text-body-md placeholder:text-on-surface-variant";

let pending: ReturnType<typeof setTimeout> | undefined;

/** Shows the text at once and writes it to disk after a pause. */
function edit(path: string, draft: Draft) {
  useSettings.setState((s) => ({ drafts: { ...s.drafts, [path]: draft } }));
  clearTimeout(pending);
  pending = setTimeout(() => {
    const latest = useSettings.getState().drafts[path];
    if (latest) void saveDraft(path, latest);
  }, 500);
}

export function CommitBox({ repository }: { repository: RepositorySnapshot }) {
  const { path, changes, branch, head } = repository;
  const draft = useSettings((s) => s.drafts[path]) ?? EMPTY_DRAFT;
  const working = useChanges((s) => s.working > 0);
  const focus = useChanges((s) => s.focus);
  const [amend, setAmend] = useState<{ published: boolean; prefill: string } | null>(
    null,
  );
  const [showCoauthors, setShowCoauthors] = useState(false);
  const summary = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focus?.target !== "commit") return;
    summary.current?.focus();
    // Handled once, or every later visit would steal the focus again.
    useChanges.setState({ focus: null });
  }, [focus]);

  const staged = changes.filter((c) => c.staged).length;
  const conflicts = changes.some((c) => c.kind === "conflicted");
  const badCoauthors = invalidCoauthors(draft.coauthors).length > 0;
  const length = draft.summary.length;
  const ready =
    Boolean(draft.summary.trim()) &&
    (staged > 0 || amend !== null) &&
    !conflicts &&
    !badCoauthors &&
    !working;
  const set = (patch: Partial<Draft>) => edit(path, { ...draft, ...patch });

  async function toggleAmend(on: boolean) {
    if (!on) {
      // Take back the old message unless it was edited.
      if (amend?.prefill === JSON.stringify(draft)) edit(path, EMPTY_DRAFT);
      setAmend(null);
      return;
    }
    const repo = currentRepo();
    if (!repo) return;
    try {
      const last = await getCommit(repo, "HEAD");
      const published = await isPublished(repo);
      let prefill = "";
      if (!draft.summary && !draft.description) {
        const old = splitMessage(last.subject, last.body);
        prefill = JSON.stringify(old);
        edit(path, old);
      }
      setAmend({ published, prefill });
    } catch (error) {
      errorToast(error);
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!ready) return;
    clearTimeout(pending);
    if (await commitStaged(draft, amend !== null)) {
      setAmend(null);
      setShowCoauthors(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      onKeyDown={onKeyDown}
      className="island flex max-h-[65%] min-h-52 flex-initial flex-col gap-2 p-4 short:p-2 tiny:max-h-none tiny:min-h-44 tiny:gap-1"
    >
      <div>
        <h2 className="text-title-md tiny:sr-only">{t.commit.title}</h2>
        <p className="text-body-sm text-on-surface-variant short:hidden">
          {t.commit.subtitle}
        </p>
      </div>
      {/* Only the fields scroll, so the Commit button is always in view. */}
      <div className="-mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1">
        <label className="flex flex-col gap-1 text-label-md">
          <span className="flex justify-between gap-2">
            {t.commit.summary}
            <span
              className={cn(
                "tabular-nums",
                length > SUMMARY_MAX
                  ? "text-error"
                  : length > SUMMARY_GOOD
                    ? "text-git-modified"
                    : "text-on-surface-variant",
              )}
            >
              {t.commit.length(length)}
            </span>
          </span>
          <input
            ref={summary}
            className={FIELD}
            dir="auto"
            required
            value={draft.summary}
            placeholder={t.commit.summaryPlaceholder}
            onChange={(e) => set({ summary: e.target.value })}
          />
          {length > SUMMARY_GOOD && (
            <span className="text-body-sm text-on-surface-variant">
              {length > SUMMARY_MAX ? t.commit.tooLong : t.commit.long}
            </span>
          )}
        </label>
        <label className="flex flex-col gap-1 text-label-md">
          {t.commit.description}
          <textarea
            className={cn(
              FIELD,
              "min-h-16 resize-y short:min-h-12 tiny:h-9 tiny:min-h-9",
            )}
            dir="auto"
            rows={2}
            value={draft.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </label>
        {showCoauthors || draft.coauthors ? (
          <label className="flex flex-col gap-1 text-label-md">
            {t.commit.coauthors}
            <textarea
              className={FIELD}
              rows={2}
              value={draft.coauthors}
              onChange={(e) => set({ coauthors: e.target.value })}
            />
            {badCoauthors && <span className="text-error">{t.commit.badCoauthor}</span>}
          </label>
        ) : (
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => setShowCoauthors(true)}
          >
            <UserPlus className="size-3.5" aria-hidden />
            {t.commit.coauthor}
          </Button>
        )}
        {head !== null && (
          <label
            className="flex items-start gap-2 text-label-md"
            title={t.commit.amendHint}
          >
            <input
              type="checkbox"
              className="mt-0.5 accent-primary-container"
              checked={amend !== null}
              onChange={(e) => void toggleAmend(e.target.checked)}
            />
            <span className="flex flex-col">
              {t.commit.amend}
              {amend && (
                <span
                  className={cn(
                    "text-body-sm",
                    amend.published ? "text-error" : "text-on-surface-variant",
                  )}
                >
                  {amend.published ? t.commit.amendPublished : t.commit.amendHint}
                </span>
              )}
            </span>
          </label>
        )}
      </div>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={!ready}
        className="shrink-0"
      >
        <CircleCheck className="size-4" aria-hidden />
        <span className="truncate">
          {amend ? t.commit.amendSubmit : t.commit.submit(staged, branch ?? "HEAD")}
        </span>
      </Button>
      <p
        className={cn(
          "text-center text-body-sm text-on-surface-variant tiny:hidden",
          (staged > 0 || amend) && "short:hidden",
        )}
      >
        {!amend && staged === 0 ? t.commit.nothing : t.commit.footer}
      </p>
    </form>
  );
}
