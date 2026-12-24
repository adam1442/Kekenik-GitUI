/** The "Advanced" screen: every power tool, each with its explanation. */
import { ArrowLeft, Terminal } from "lucide-react";
import { listActions, runAction, TOOL_ICONS } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useTools, type ToolId } from "@/stores/tools";
import { Compare } from "./Compare";
import { FileInsight } from "./FileInsight";
import { Ignore, Lfs, Submodules } from "./Files";
import { PullRequests } from "./PullRequest";
import { Rebase } from "./Rebase";
import { Remotes } from "./Remotes";
import { CherryPick, Reset } from "./Rewrite";
import { card } from "./shared";
import { TimeMachine } from "./TimeMachine";

const SCREENS: Record<ToolId, () => React.ReactNode> = {
  rebase: Rebase,
  reset: Reset,
  "cherry-pick": CherryPick,
  "time-machine": TimeMachine,
  file: FileInsight,
  compare: Compare,
  remotes: Remotes,
  ignore: Ignore,
  submodules: Submodules,
  lfs: Lfs,
  "pull-request": PullRequests,
};

const NEEDS_NO_COMMIT: ToolId[] = ["remotes", "ignore", "lfs"];

export function Tools() {
  const tool = useTools((s) => s.tool);
  const target = useTools((s) => s.target);
  const repository = useApp((s) => s.repository);
  if (!repository) return null;
  const ready = tool && (repository.head || NEEDS_NO_COMMIT.includes(tool));
  const Screen = ready ? SCREENS[tool] : null;
  const actions = listActions().filter((a) => a.group === "advanced");
  return (
    <div className="island h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        {tool && Screen ? (
          <>
            <header className="flex flex-col items-start gap-2 border-b border-outline-variant pb-4">
              <Button variant="ghost" onClick={() => useTools.setState({ tool: null })}>
                <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
                {t.tools.back}
              </Button>
              <h1 className="text-headline-lg">{t.tools.cards[tool].label}</h1>
              <p className="text-body-md text-on-surface-variant">
                {t.tools.cards[tool].hint}
              </p>
            </header>
            {/* A new target or project starts the tool afresh. */}
            <Screen key={`${repository.path} ${JSON.stringify(target)}`} />
          </>
        ) : (
          <>
            <header className="border-b border-outline-variant pb-4">
              <h1 className="text-headline-lg">{t.tools.title}</h1>
              <p className="text-body-md text-on-surface-variant">{t.tools.subtitle}</p>
              {!repository.head && <p role="status">{t.tools.needsCommit}</p>}
            </header>
            <ul className="grid grid-cols-2 gap-3">
              {actions.map((action) => {
                const Icon =
                  action.id === "terminal"
                    ? Terminal
                    : TOOL_ICONS[action.id.slice(5) as ToolId];
                return (
                  <li key={action.id}>
                    <button
                      type="button"
                      onClick={() => runAction(action)}
                      className={`${card} flex h-full w-full items-start gap-3 text-start hover:border-primary`}
                    >
                      <Icon className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                      <span className="flex flex-col">
                        <span className="text-label-lg">{action.label}</span>
                        <span className="text-body-sm text-on-surface-variant">
                          {action.hint}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
