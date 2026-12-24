import { IdCard } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { card, input } from "@/features/settings/card";
import { t } from "@/i18n/en";
import type { Identity, System } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";

const complete = ({ name, email }: Identity) => Boolean(name.trim() && email.trim());

/** Asks for name and email until Git has both. `onReady` reports the author. */
export function FirstRunIdentity({
  system,
  onReady,
}: {
  system: System;
  onReady?: (identity: Identity) => void;
}) {
  const [draft, setDraft] = useState<Identity | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const current = await system.identity.load();
        if (!active) return;
        if (complete(current)) return onReady?.(current);
        // Offer what this computer's own Git already uses.
        const found = await system.identity.detect();
        if (active) {
          setDraft({
            name: current.name || found.name,
            email: current.email || found.email,
          });
        }
      } catch (error) {
        useApp.setState({ error: toPlatformError(error) });
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system]);

  if (!draft) return null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !complete(draft)) return;
    try {
      await system.identity.save(draft);
      onReady?.(draft);
      setDraft(null);
    } catch (error) {
      useApp.setState({ error: toPlatformError(error) });
    }
  }

  return (
    <form className={card} onSubmit={(event) => void save(event)}>
      <h2 className="flex items-center gap-2 text-title-md">
        <IdCard className="size-4 text-primary" aria-hidden />
        {t.firstRun.title}
      </h2>
      <p className="text-body-sm text-on-surface-variant">{t.firstRun.body}</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        {(["name", "email"] as const).map((field) => (
          <label
            key={field}
            className="flex min-w-40 flex-1 flex-col gap-1 text-label-md"
          >
            {t.identity[field]}
            <input
              type={field === "email" ? "email" : "text"}
              required
              className={input}
              value={draft[field]}
              onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
            />
          </label>
        ))}
        <Button type="submit" variant="primary" size="lg" disabled={!complete(draft)}>
          {t.firstRun.save}
        </Button>
      </div>
    </form>
  );
}
