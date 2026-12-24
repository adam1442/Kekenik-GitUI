import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CloudDownload,
  Folder,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Plus,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FirstRunIdentity } from "@/features/onboarding/FirstRunIdentity";
import { repositoryName } from "@/git/workflows";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";

function Card({
  icon: Icon,
  tone,
  title,
  body,
  hint,
  badge,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  body: string;
  hint: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-3 rounded-md border bg-surface-container p-5",
        badge ? "border-primary/50" : "border-outline-variant",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex size-11 items-center justify-center rounded-md border border-outline-variant bg-surface-high",
            tone,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {badge && (
          <span className="rounded-full border border-primary/40 bg-secondary-container px-2 text-label-sm leading-5 text-on-secondary-container">
            {badge}
          </span>
        )}
      </div>
      <h2 className="text-headline-md">{title}</h2>
      <p className="text-body-md text-on-surface-variant">{body}</p>
      <p className="mt-auto border-t border-outline-variant pt-3 text-body-sm text-on-surface-variant">
        {hint}
      </p>
      {children}
    </section>
  );
}

const chip =
  "rounded-sm border border-outline-variant bg-surface-container px-2 py-1 font-mono text-mono-sm";
const STEP_ICONS = [ArrowRight, ArrowUp, ArrowDown];

export function Welcome() {
  const system = useApp((s) => s.platform?.system);
  const busy = useApp((s) => s.busy);
  const recent = useApp((s) => s.recent);
  const isDesktop = system?.isDesktop ?? false;
  const app = useApp.getState();
  const copy = t.welcome;
  return (
    <div className="island h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-headline-lg">{copy.title}</h1>
            <p className="mt-1 max-w-lg text-body-md text-on-surface-variant">
              {copy.subtitle}
            </p>
          </div>
          <p className="flex items-center gap-2 rounded-md border border-outline-variant bg-surface-container px-3 py-2 text-body-sm text-on-surface-variant">
            <GraduationCap className="size-4 text-primary" aria-hidden />
            {copy.badge}
          </p>
        </div>
        {isDesktop && system ? (
          <FirstRunIdentity system={system} />
        ) : (
          <p className="text-body-md">{copy.desktopOnly}</p>
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-4">
          <Card
            icon={CloudDownload}
            tone="text-primary"
            title={copy.cloneTitle}
            body={copy.cloneBody}
            hint={copy.cloneHint}
            badge={copy.common}
          >
            {isDesktop && (
              <Button variant="primary" size="lg" onClick={() => app.showScreen("clone")}>
                {copy.cloneAction}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Button>
            )}
          </Card>
          <Card
            icon={FolderOpen}
            tone="text-branch-develop"
            title={copy.openTitle}
            body={copy.openBody}
            hint={copy.openHint}
          >
            {isDesktop && (
              <Button size="lg" disabled={busy} onClick={() => void app.pickRepository()}>
                <Folder className="size-4 text-branch-develop" aria-hidden />
                {copy.openAction}
              </Button>
            )}
          </Card>
          <Card
            icon={FolderPlus}
            tone="text-git-added"
            title={copy.createTitle}
            body={copy.createBody}
            hint={copy.createHint}
          >
            {isDesktop && (
              <Button size="lg" onClick={() => app.showDialog({ kind: "create" })}>
                <Plus className="size-4 text-git-added" aria-hidden />
                {copy.createAction}
              </Button>
            )}
          </Card>
        </div>
        {isDesktop && recent.length > 0 && (
          <section>
            <h2 className="mb-2 text-title-md">{copy.recentTitle}</h2>
            <ul className="overflow-hidden rounded-md border border-outline-variant">
              {recent.slice(0, 5).map((path) => (
                <li key={path} className="border-b border-outline-variant last:border-0">
                  <button
                    type="button"
                    disabled={busy}
                    className="flex w-full items-center gap-3 bg-surface-lowest px-4 py-2 text-start hover:bg-surface-high"
                    onClick={() => void app.openRepository(path)}
                  >
                    <FolderGit2 className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="text-label-md">{repositoryName(path)}</span>
                    <span className="truncate font-mono text-mono-sm text-on-surface-variant">
                      {path}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="rounded-md border border-outline-variant bg-surface-lowest p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-title-md">{copy.stepsTitle}</h2>
              <p className="text-body-sm text-on-surface-variant">{copy.stepsSubtitle}</p>
            </div>
            <span className={cn(chip, "text-on-surface-variant")} dir="ltr">
              {copy.loop}
            </span>
          </div>
          <ol className="mt-4 grid grid-cols-3 gap-4">
            {copy.steps.map((step, index) => {
              const Arrow = STEP_ICONS[index]!;
              return (
                <li
                  key={step.name}
                  className="rounded-sm border border-outline-variant bg-surface-low p-4"
                >
                  <p className="flex flex-wrap items-center gap-2 text-title-md">
                    <span className="flex size-6 items-center justify-center rounded-full bg-secondary-container text-label-sm text-on-secondary-container">
                      {index + 1}
                    </span>
                    {step.name}
                    <span className="ms-auto text-body-sm text-primary">
                      {step.where}
                    </span>
                  </p>
                  <p
                    aria-hidden
                    className="mt-3 flex items-center justify-center gap-2 rounded-sm border border-outline-variant bg-surface-lowest p-3"
                  >
                    <span className={chip}>{step.from}</span>
                    <Arrow className="size-4 text-primary" />
                    <span
                      className={cn(chip, "border-primary/50 bg-secondary-container")}
                    >
                      {step.to}
                    </span>
                  </p>
                  <p className="mt-3 text-body-sm text-on-surface-variant">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </section>
        {isDesktop && (
          <p className="flex flex-wrap justify-between gap-2 border-t border-outline-variant pt-3 text-body-sm text-on-surface-variant">
            <span>{copy.nextStep}</span>
            <span>{copy.noAccount}</span>
          </p>
        )}
      </div>
    </div>
  );
}
