import { ArrowRight, Folder, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

export function Welcome() {
  const isDesktop = useApp((s) => s.platform?.system.isDesktop ?? false);
  const busy = useApp((s) => s.busy);
  const copy = t.welcome;
  return (
    <div className="island h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div>
          <h1 className="text-headline-lg">{copy.title}</h1>
          <p className="mt-1 max-w-lg text-body-md text-on-surface-variant">
            {copy.subtitle}
          </p>
        </div>
        <section className="flex max-w-sm flex-col gap-3 rounded-md border border-primary/50 bg-surface-container p-5">
          <span className="flex size-11 items-center justify-center rounded-md border border-outline-variant bg-surface-high text-branch-develop">
            <FolderOpen className="size-5" aria-hidden />
          </span>
          <h2 className="text-headline-md">{copy.openTitle}</h2>
          <p className="text-body-md text-on-surface-variant">{copy.openBody}</p>
          <p className="border-t border-outline-variant pt-3 text-body-sm text-on-surface-variant">
            {isDesktop ? copy.openHint : copy.desktopOnly}
          </p>
          {isDesktop && (
            <Button
              variant="primary"
              size="lg"
              disabled={busy}
              onClick={() => void useApp.getState().pickRepository()}
            >
              <Folder className="size-4" aria-hidden />
              {copy.openAction}
            </Button>
          )}
        </section>
        <section className="rounded-md border border-outline-variant bg-surface-lowest p-5">
          <h2 className="text-title-md">{copy.stepsTitle}</h2>
          <p className="text-body-sm text-on-surface-variant">{copy.stepsSubtitle}</p>
          <ol className="mt-4 grid grid-cols-3 gap-4">
            {copy.steps.map((step, index) => (
              <li
                key={step.name}
                className="rounded-sm border border-outline-variant bg-surface-low p-4"
              >
                <p className="flex items-center gap-2 text-title-md">
                  <span className="flex size-6 items-center justify-center rounded-full bg-secondary-container text-label-sm text-on-secondary-container">
                    {index + 1}
                  </span>
                  {step.name}
                </p>
                <p className="mt-2 flex items-center gap-1 text-body-sm text-primary">
                  <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden />
                  {step.where}
                </p>
                <p className="mt-2 text-body-sm text-on-surface-variant">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>
        {isDesktop && (
          <p className="border-t border-outline-variant pt-3 text-body-sm text-on-surface-variant">
            {copy.nextStep}
          </p>
        )}
      </div>
    </div>
  );
}
