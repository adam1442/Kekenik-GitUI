import { Download, ExternalLink, RefreshCw, RotateCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import release from "@/release-notes.json";
import { toPlatformError, useApp } from "@/stores/app";
import { useUpdate } from "@/stores/update";
import { card } from "./card";

const RELEASES_PAGE = "https://github.com/adam1442/Kekenik-GitUI/releases";
const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);
const box = "mt-3 rounded-sm border border-outline-variant bg-surface-lowest p-3";

const errorText = (code: string) =>
  code === "network"
    ? t.update.errors.network
    : code === "update-untrusted"
      ? t.update.errors.untrusted
      : code === "update-busy"
        ? t.update.errors.busy
        : code === "update-install"
          ? t.update.errors.install
          : t.update.errors.other;

/** Version, the portable updater and release notes. */
export function AboutCard() {
  const info = useApp((s) => s.info);
  const system = useApp((s) => s.platform?.system);
  const { phase, release: next, supported, received, error } = useUpdate();
  const updater = system?.isDesktop ? system.updater : null;
  const percent = next ? Math.min(100, Math.floor((received / next.size) * 100)) : 0;
  const notes = next
    ? next.notes.split("\n").filter((line) => line.trim())
    : release.notes;
  const openReleases = () =>
    void system?.openWeb(RELEASES_PAGE).catch((failure) => {
      useApp.setState({ error: toPlatformError(failure) });
    });

  const status =
    phase === "current"
      ? t.update.current
      : next && phase === "ready"
        ? t.update.ready(next.version)
        : next
          ? t.update.available(next.version, megabytes(next.size))
          : null;

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <h2 className="text-headline-md">{t.settings.aboutTitle}</h2>
            <p className="text-body-sm text-on-surface-variant">
              {info && t.settings.version(info.version)}
              {info?.git.version && ` · ${info.git.version}`}
              {info?.git.bundled && ` (${t.settings.bundledGit})`}
              {info && updater && !info.git.version && ` · ${t.settings.gitMissing}`}
            </p>
            <p className="text-body-sm text-on-surface-variant" role="status">
              {status}
            </p>
          </div>
        </div>
        {updater && phase !== "downloading" && phase !== "installing" && (
          <Button
            variant={next ? "secondary" : "primary"}
            title={t.update.checkHint}
            disabled={phase === "checking"}
            onClick={() => void useUpdate.getState().check(updater)}
          >
            <RefreshCw className="size-4" aria-hidden />
            {phase === "checking" ? t.update.checking : t.update.check}
          </Button>
        )}
      </div>

      {updater && next && phase === "available" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {supported ? (
            <>
              <Button
                variant="primary"
                onClick={() => void useUpdate.getState().download(updater)}
              >
                <Download className="size-4" aria-hidden />
                {t.update.download}
              </Button>
              <span className="text-body-sm text-on-surface-variant">
                {t.update.downloadHint} {t.update.next.available}
              </span>
            </>
          ) : (
            <>
              <Button onClick={openReleases}>
                <ExternalLink className="size-4" aria-hidden />
                {t.update.openReleases}
              </Button>
              <span className="text-body-sm text-on-surface-variant">
                {t.update.unsupported}
              </span>
            </>
          )}
        </div>
      )}

      {updater && next && phase === "downloading" && (
        <div className={box}>
          <div className="flex justify-between gap-3 text-label-md">
            <span>{t.update.downloading(next.version)}</span>
            <span dir="ltr" className="font-mono text-mono-sm text-primary">
              {t.update.progress(percent, megabytes(received), megabytes(next.size))}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t.update.progressLabel}
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2 overflow-hidden rounded-sm bg-surface-container-high"
          >
            <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
          <Button variant="ghost" className="mt-2" onClick={() => void updater.cancel()}>
            {t.update.cancel}
          </Button>
        </div>
      )}

      {updater && (phase === "ready" || phase === "installing") && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={phase === "installing"}
            onClick={() => void useUpdate.getState().install(updater)}
          >
            <RotateCw className="size-4" aria-hidden />
            {t.update.restart}
          </Button>
          <span className="text-body-sm text-on-surface-variant">
            {phase === "installing"
              ? t.update.installing
              : `${t.update.restartHint} ${t.update.next.ready}`}
          </span>
        </div>
      )}

      {error && (
        <div className={box} role="alert">
          <p className="text-label-lg">{errorText(error.code).what}</p>
          <p className="text-body-sm text-on-surface-variant">
            {errorText(error.code).fix}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button variant="ghost" onClick={openReleases}>
              {t.update.openReleases}
            </Button>
            {error.detail && (
              <details className="text-body-sm">
                <summary>{t.update.raw}</summary>
                <pre
                  dir="ltr"
                  className="mt-1 whitespace-pre-wrap font-mono text-mono-sm select-text"
                >
                  {error.detail}
                </pre>
              </details>
            )}
          </div>
        </div>
      )}

      {info && notes.length > 0 && (
        <div className={box}>
          <h3 className="text-label-md">
            {t.settings.notesTitle(next?.version ?? info.version)}
          </h3>
          <ul className="mt-1 list-disc ps-4 text-body-sm text-on-surface-variant select-text">
            {notes.map((note, index) => (
              <li key={index}>{note.replace(/^\s*[-*•]\s*/, "")}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
