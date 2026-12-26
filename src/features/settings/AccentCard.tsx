import { Check, Pipette } from "lucide-react";
import { ACCENTS } from "@/app/accent";
import { t } from "@/i18n/en";
import { useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";
import { card } from "./card";

const words = t.settings.accent;
const SWATCH =
  "grid size-9 cursor-pointer place-items-center rounded-full border-2 border-transparent text-white aria-pressed:border-on-surface";

export function AccentCard() {
  const accent = useSettings((s) => s.accent);
  const choose = (value: string) => void useSettings.getState().update({ accent: value });
  const presets = Object.entries(ACCENTS) as [keyof typeof ACCENTS, string][];
  const custom = !presets.some(([, value]) => value === accent);

  return (
    <section className={card}>
      <h2 className="text-headline-md">{words.title}</h2>
      <p className="text-body-sm text-on-surface-variant">{words.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {presets.map(([name, value]) => (
          <button
            key={name}
            type="button"
            aria-label={words.names[name]}
            title={words.names[name]}
            aria-pressed={accent === value}
            onClick={() => choose(value)}
            className={SWATCH}
            style={{ background: value || "#2e65d8" }}
          >
            {accent === value && <Check className="size-4" aria-hidden />}
          </button>
        ))}
        {/* The system's colour picker, behind a swatch of its own. */}
        <label
          title={words.custom}
          className={cn(SWATCH, "relative", custom && "border-on-surface")}
          style={{
            background: custom
              ? accent
              : "conic-gradient(#ef4444, #f97316, #22c55e, #14b8a6, #8b5cf6, #ef4444)",
          }}
        >
          <Pipette className="size-4" aria-hidden />
          <input
            type="color"
            aria-label={words.custom}
            className="absolute inset-0 cursor-pointer opacity-0"
            value={accent || "#2e65d8"}
            onChange={(e) => choose(e.target.value)}
          />
        </label>
      </div>
    </section>
  );
}
