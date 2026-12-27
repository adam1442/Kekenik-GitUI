/** Branch and tag labels of a commit, in the colour of its lane. */
import { Check, Cloud, Tag } from "lucide-react";
import { decorations, laneVar, mergedBranchName, type Decoration } from "@/git/graph";
import type { Commit } from "@/git";
import { t } from "@/i18n/en";
import { cn } from "@/utils/cn";

const PILL =
  "inline-flex min-w-0 items-center gap-1 rounded-sm border px-2 font-mono text-[11px] leading-5 whitespace-nowrap";

/** Only the last part of a branch name: `origin/doc/add-data` becomes `add-data`. */
export const shortRefName = (pill: Decoration) =>
  pill.kind === "branch" || pill.kind === "remote"
    ? (pill.name.split("/").at(-1) ?? pill.name)
    : pill.name;

export function RefPill({ pill, color }: { pill: Decoration; color: number }) {
  const tag = pill.kind === "tag";
  const Icon = tag ? Tag : pill.current ? Check : pill.kind === "remote" ? Cloud : null;
  return (
    <span
      title={pill.current ? `${pill.name} · ${t.history.head}` : pill.name}
      className={cn(
        PILL,
        tag
          ? "border-outline-variant bg-surface-highest text-on-surface"
          : "bg-surface-low",
        pill.current && "font-bold",
      )}
      style={tag ? undefined : { borderColor: laneVar(color), color: laneVar(color) }}
    >
      {Icon && <Icon className="size-3 shrink-0" aria-hidden />}
      <span className="truncate" dir="ltr">
        {shortRefName(pill)}
      </span>
    </span>
  );
}

/** At most two pills; the rest are counted and listed in a tooltip. */
export function Pills({ commit, color }: { commit: Commit; color: number }) {
  const all = decorations(commit.refs);
  if (!all.length) {
    const merged = commit.parents.length > 1 && mergedBranchName(commit.subject);
    return merged ? (
      <span
        className={cn(PILL, "border-outline-variant text-on-surface-variant")}
        title={t.history.merged(merged)}
      >
        <span className="truncate">{t.history.merged(merged)}</span>
      </span>
    ) : null;
  }
  return (
    <>
      {all.slice(0, 2).map((pill) => (
        <RefPill key={pill.fullName} pill={pill} color={color} />
      ))}
      {all.length > 2 && (
        <span
          className={cn(PILL, "shrink-0 border-outline-variant text-on-surface-variant")}
          title={all
            .slice(2)
            .map((d) => d.name)
            .join("\n")}
        >
          {t.history.moreRefs(all.length - 2)}
        </span>
      )}
    </>
  );
}

export const hasPills = (commit: Commit) =>
  decorations(commit.refs).length > 0 ||
  (commit.parents.length > 1 && mergedBranchName(commit.subject) !== null);
