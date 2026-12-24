import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import type { GitInfo, System } from "@/platform/types";
import { useApp } from "@/stores/app";

export function GitMissing({ git, system }: { git: GitInfo; system: System }) {
  const busy = useApp((s) => s.busy);
  const windows = navigator.userAgent.includes("Windows");
  const steps = system.isMac
    ? t.gitSetup.mac
    : windows
      ? t.gitSetup.windows
      : t.gitSetup.linux;
  return (
    <main className="island flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <section className="flex max-w-xl flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6">
        <TriangleAlert className="size-8 text-git-modified" aria-hidden />
        <div>
          <h1 className="text-headline-lg">
            {git.version ? t.gitSetup.oldTitle : t.gitSetup.missingTitle}
          </h1>
          <p className="text-body-md text-on-surface-variant">
            {git.version
              ? t.gitSetup.oldBody(git.version, git.minimum)
              : t.gitSetup.missingBody}
          </p>
        </div>
        <div>
          <h2 className="text-title-md">{t.gitSetup.howTitle}</h2>
          <ul className="list-disc ps-5 text-body-md select-text">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-3">
          <Button disabled={busy} onClick={() => void useApp.getState().detectGit()}>
            {t.gitSetup.retry}
          </Button>
          <span className="text-body-sm text-on-surface-variant">
            {t.gitSetup.retryHint}
          </span>
        </div>
      </section>
    </main>
  );
}
