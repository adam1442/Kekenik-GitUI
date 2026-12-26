import {
  CircleCheck,
  FolderOpen,
  HardDrive,
  Monitor,
  Moon,
  Palette,
  Sun,
} from "lucide-react";
import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";
import { GitHubAccount } from "./onboarding/GitHubAccount";
import { AboutCard } from "./settings/AboutCard";
import { AccentCard } from "./settings/AccentCard";
import { card } from "./settings/card";
import { EditorCard } from "./settings/EditorCard";
import { IdentityCard } from "./settings/IdentityCard";

const THEMES = [
  { id: "dark", icon: Moon },
  { id: "light", icon: Sun },
  { id: "system", icon: Monitor },
] as const;

/** Arrow keys move and select within a group of radio buttons. */
function moveChoice(event: KeyboardEvent<HTMLElement>) {
  const forward = ["ArrowRight", "ArrowDown"].includes(event.key);
  if (!forward && !["ArrowLeft", "ArrowUp"].includes(event.key)) return;
  const choices = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const at = choices.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
  const step = forward !== (rtl && /Left|Right/.test(event.key)) ? 1 : -1;
  const next = choices[(at + step + choices.length) % choices.length];
  next?.focus();
  next?.click();
}

export function Settings() {
  const theme = useSettings((s) => s.theme);
  const density = useSettings((s) => s.density);
  const guides = useSettings((s) => s.guides);
  const pullMode = useSettings((s) => s.pullMode);
  const info = useApp((s) => s.info);
  const platform = useApp((s) => s.platform);
  const system = platform?.system;
  const isDesktop = system?.isDesktop ?? false;
  const security = useApp((s) => s.security);
  return (
    <div className="island h-full overflow-y-auto p-6 tiny:p-3">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header className="flex items-end justify-between gap-4 border-b border-outline-variant pb-4">
          <div>
            <h1 className="text-headline-lg">{t.settings.title}</h1>
            <p className="text-body-md text-on-surface-variant">{t.settings.subtitle}</p>
          </div>
          {isDesktop && (
            <p className="text-body-sm text-on-surface-variant">{t.settings.autosave}</p>
          )}
        </header>
        {/* Side by side on wide windows, as in the design. */}
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className={card}>
            <h2 className="flex items-center gap-2 text-headline-md">
              <Palette className="size-4 text-primary" aria-hidden />
              {t.settings.themeTitle}
            </h2>
            <p className="text-body-sm text-on-surface-variant">{t.settings.themeBody}</p>
            <div
              role="radiogroup"
              aria-label={t.settings.themeTitle}
              className="mt-3 grid grid-cols-3 gap-2"
              onKeyDown={moveChoice}
            >
              {THEMES.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={theme === id}
                  tabIndex={theme === id ? 0 : -1}
                  onClick={() => void useSettings.getState().update({ theme: id })}
                  className={cn(
                    "flex flex-col gap-2 rounded-sm border p-3 text-start text-label-md transition-colors",
                    theme === id
                      ? "border-primary bg-secondary-container text-on-secondary-container"
                      : "border-outline-variant bg-surface-high hover:bg-surface-highest",
                  )}
                >
                  <span className="flex w-full justify-between">
                    {id === "system" ? (
                      <Icon className="size-4" aria-hidden />
                    ) : (
                      <span
                        className={cn(
                          "size-4 rounded-full border border-outline-variant",
                          id === "dark" ? "bg-[#191a1c]" : "bg-[#ffffff]",
                        )}
                      />
                    )}
                    {theme === id && (
                      <CircleCheck className="size-4 text-primary" aria-hidden />
                    )}
                  </span>
                  {t.settings.themes[id]}
                </button>
              ))}
            </div>
            <h3 className="mt-4 text-label-lg">{t.settings.densityTitle}</h3>
            <div
              role="radiogroup"
              aria-label={t.settings.densityTitle}
              className="mt-2 grid grid-cols-2 gap-2"
              onKeyDown={moveChoice}
            >
              {(["comfortable", "compact"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={density === id}
                  tabIndex={density === id ? 0 : -1}
                  onClick={() => void useSettings.getState().update({ density: id })}
                  className={cn(
                    "rounded-sm border p-2 text-label-md transition-colors",
                    density === id
                      ? "border-primary bg-secondary-container text-on-secondary-container"
                      : "border-outline-variant bg-surface-high hover:bg-surface-highest",
                  )}
                >
                  {t.settings.densities[id]}
                </button>
              ))}
            </div>
          </section>
          <AccentCard />
          {system && isDesktop && (
            <section className={card}>
              <h2 className="mb-3 text-headline-md">{t.account.title}</h2>
              <GitHubAccount platform={platform} />
            </section>
          )}
        </div>
        {system && isDesktop && (
          <>
            <IdentityCard system={system} />
            <EditorCard system={system} />
          </>
        )}
        <section className={card}>
          <h2 className="text-headline-md">{t.settings.pullTitle}</h2>
          <p className="text-body-sm text-on-surface-variant">{t.settings.pullBody}</p>
          <div
            role="radiogroup"
            aria-label={t.settings.pullTitle}
            className="mt-3 flex flex-col gap-2"
          >
            {(["ff-only", "merge", "rebase"] as const).map((id) => (
              <label key={id} className="flex items-start gap-2">
                <input
                  type="radio"
                  name="pull-mode"
                  checked={pullMode === id}
                  onChange={() => void useSettings.getState().update({ pullMode: id })}
                />
                <span className="flex flex-col">
                  <span className="text-label-lg">{t.sync.modes[id].label}</span>
                  <span className="text-body-sm text-on-surface-variant">
                    {t.sync.modes[id].hint}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </section>
        <section className={card}>
          <h2 className="text-headline-md">{t.settings.guidesTitle}</h2>
          <p className="text-body-sm text-on-surface-variant">{t.settings.guidesBody}</p>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={guides}
              onChange={() => void useSettings.getState().update({ guides: !guides })}
            />
            {t.settings.guidesLabel}
          </label>
        </section>
        {security && (
          <section className={cn(card, "flex items-center justify-between gap-3")}>
            <div>
              <h2 className="text-headline-md">{t.protection.title2}</h2>
              <p className="text-body-sm text-on-surface-variant">
                {security.trusted
                  ? t.protection.trusted
                  : security.blocked.length
                    ? t.protection.body
                    : t.protection.nothingBlocked}
              </p>
            </div>
            {(security.trusted || security.blocked.length > 0) && (
              <Button onClick={() => void useApp.getState().setTrust(!security.trusted)}>
                {security.trusted ? t.protection.revoke : t.protection.trust}
              </Button>
            )}
          </section>
        )}
        <section className={card}>
          <h2 className="flex items-center gap-2 text-headline-md">
            <HardDrive className="size-4 text-primary" aria-hidden />
            {t.settings.dataTitle}
          </h2>
          <p className="text-body-sm text-on-surface-variant">{t.settings.dataBody}</p>
          <p className="mt-3 truncate rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-md select-text">
            {info?.dataDir ?? t.settings.dataPreview}
          </p>
          {system && info?.dataDir && (
            <div className="mt-3 flex items-center gap-3">
              <Button
                onClick={() =>
                  void system.openDataFolder().catch((error) => {
                    useApp.setState({ error: toPlatformError(error) });
                  })
                }
              >
                <FolderOpen className="size-4" aria-hidden />
                {t.settings.openData}
              </Button>
              <span className="text-body-sm text-on-surface-variant">
                {t.settings.dataMove}
              </span>
            </div>
          )}
        </section>
        <AboutCard />
      </div>
    </div>
  );
}
