import { IdCard } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import type { Identity, System } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { card, input } from "./card";

const fail = (error: unknown) => useApp.setState({ error: toPlatformError(error) });
const complete = ({ name, email }: Identity) => Boolean(name.trim() && email.trim());

export function IdentityCard({ system }: { system: System }) {
  const [saved, setSaved] = useState<Identity | null>(null);
  const [draft, setDraft] = useState<Identity>({ name: "", email: "" });
  const [detected, setDetected] = useState<Identity | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const current = await system.identity.load();
        setSaved(current);
        setDraft(current);
        if (!complete(current)) {
          const found = await system.identity.detect();
          if (complete(found)) setDetected(found);
        }
      } catch (error) {
        fail(error);
      }
    })();
  }, [system]);

  async function save(next: Identity) {
    if (!complete(next)) return;
    if (next.name === saved?.name && next.email === saved.email) return;
    try {
      await system.identity.save(next);
      setSaved(next);
      setDraft(next);
      setDetected(null);
      toast.success(t.identity.saved);
    } catch (error) {
      fail(error);
    }
  }

  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-headline-md">
        <IdCard className="size-4 text-primary" aria-hidden />
        {t.identity.title}
      </h2>
      <p className="text-body-sm text-on-surface-variant">{t.identity.body}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(["name", "email"] as const).map((field) => (
          <label key={field} className="flex flex-col gap-1 text-label-md">
            {t.identity[field]}
            <input
              type={field === "email" ? "email" : "text"}
              className={input}
              value={draft[field]}
              disabled={!saved}
              onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
              onBlur={() => void save(draft)}
            />
          </label>
        ))}
      </div>
      {detected && (
        <Button className="mt-3" onClick={() => void save(detected)}>
          {t.identity.import(detected.name, detected.email)}
        </Button>
      )}
    </section>
  );
}
