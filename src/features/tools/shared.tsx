/** Small pieces used by every advanced tool. */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ErrorText } from "@/components/ErrorNotice";
import { currentRepo } from "@/features/changes/operations";
import type { Commit, Repo } from "@/git";
import { t } from "@/i18n/en";
import type { PlatformError } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { cn } from "@/utils/cn";

export const card = "rounded-md border border-outline-variant bg-surface-container p-4";
export const field =
  "w-full rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 text-body-md select-text focus:border-primary focus:outline-none";

/**
 * Reads something from the project again whenever the project changes or one of
 * `keys` does. A `null` key list means "not yet".
 */
export function useLoad<T>(load: (repo: Repo) => Promise<T>, keys: unknown[] | null) {
  const repository = useApp((s) => s.repository);
  const [state, setState] = useState<{
    key?: string;
    data?: T;
    error?: PlatformError;
  }>({});
  const [again, setAgain] = useState(0);
  const key = keys && JSON.stringify([repository?.path, ...keys]);
  useEffect(() => {
    const repo = currentRepo();
    if (!repo || key === null) return;
    let stale = false;
    load(repo).then(
      (data) => !stale && setState({ key, data }),
      (error: unknown) => !stale && setState({ key, error: toPlatformError(error) }),
    );
    return () => {
      stale = true;
    };
    // `load` is recreated on every render; `keys` says when it matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, again, repository]);
  const reload = useCallback(() => setAgain((n) => n + 1), []);
  // Never show the answer to a previous question.
  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: key !== null && !current,
    reload,
  };
}

export function Status({
  state,
}: {
  state: { loading: boolean; error?: PlatformError };
}) {
  if (state.error) {
    return (
      <div role="alert" className={card}>
        <ErrorText error={state.error} />
      </div>
    );
  }
  return state.loading ? <p role="status">{t.tools.loading}</p> : null;
}

export function Note({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return (
    <p
      className={cn(
        "rounded-sm border px-3 py-2 text-body-sm",
        warn
          ? "border-error/50 bg-error-container"
          : "border-outline-variant bg-surface-low text-on-surface-variant",
      )}
    >
      {children}
    </p>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-label-md">
      {label}
      {children}
    </label>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Field label={label}>
      <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t.tools.choose}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export const short = (oid: string) => oid.slice(0, 7);
export const commitLabel = (commit: Commit) => `${short(commit.oid)} · ${commit.subject}`;
export const when = (date: string | Date) => new Date(date).toLocaleString("en");

export function CommitLine({ commit }: { commit: Commit }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate" dir="auto">
        {commit.subject}
      </span>
      <span className="truncate text-body-sm text-on-surface-variant">
        <code className="font-mono">{short(commit.oid)}</code> · {commit.authorName} ·{" "}
        {when(commit.authorDate)}
      </span>
    </span>
  );
}

export function CommitList({ commits }: { commits: Commit[] }) {
  if (!commits.length) {
    return <p className="text-body-sm text-on-surface-variant">{t.tools.none}</p>;
  }
  return (
    <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto select-text">
      {commits.map((commit) => (
        <li key={commit.oid} className="rounded-sm bg-surface-high px-3 py-2">
          <CommitLine commit={commit} />
        </li>
      ))}
    </ul>
  );
}
