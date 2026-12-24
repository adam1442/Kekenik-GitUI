import { CircleCheck, HardDrive, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Logo } from "@/components/Logo";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";

const THEMES = [
  { id: "dark", icon: Moon },
  { id: "light", icon: Sun },
  { id: "system", icon: Monitor },
] as const;

const card = "rounded-md border border-outline-variant bg-surface-container p-4";

export function Settings() {
  const theme = useSettings((s) => s.theme);
  const info = useApp((s) => s.info);
  const isDesktop = useApp((s) => s.platform?.system.isDesktop ?? false);
  return (
    <div className="island h-full overflow-y-auto p-6">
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
          >
            {THEMES.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={theme === id}
                onClick={() => void useSettings.getState().update({ theme: id })}
                className={cn(
                  "flex flex-col gap-2 rounded-sm border p-3 text-start text-label-md transition-colors",
                  theme === id
                    ? "border-primary bg-secondary-container text-on-secondary-container"
                    : "border-outline-variant bg-surface-high hover:bg-surface-highest",
                )}
              >
                <span className="flex w-full justify-between">
                  <Icon className="size-4" aria-hidden />
                  {theme === id && (
                    <CircleCheck className="size-4 text-primary" aria-hidden />
                  )}
                </span>
                {t.settings.themes[id]}
              </button>
            ))}
          </div>
        </section>
        <section className={card}>
          <h2 className="flex items-center gap-2 text-headline-md">
            <HardDrive className="size-4 text-primary" aria-hidden />
            {t.settings.dataTitle}
          </h2>
          <p className="text-body-sm text-on-surface-variant">{t.settings.dataBody}</p>
          <p className="mt-3 truncate rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-md select-text">
            {info?.dataDir ?? t.settings.dataPreview}
          </p>
        </section>
        <section className={cn(card, "flex items-center gap-3")}>
          <Logo />
          <div>
            <h2 className="text-headline-md">{t.settings.aboutTitle}</h2>
            <p className="text-body-sm text-on-surface-variant">
              {info && t.settings.version(info.version)}
              {info?.gitVersion && ` · ${t.settings.git(info.gitVersion)}`}
              {info && isDesktop && !info.gitVersion && ` · ${t.settings.gitMissing}`}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
