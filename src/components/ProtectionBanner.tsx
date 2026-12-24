import { ShieldAlert } from "lucide-react";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { Button } from "./ui/button";

export function ProtectionBanner() {
  const security = useApp((s) => s.security);
  const repository = useApp((s) => s.repository);
  if (!repository || !security || security.trusted || security.blocked.length === 0) {
    return null;
  }
  return (
    <section className="flex shrink-0 animate-enter items-start gap-3 rounded-md border border-git-modified/50 bg-surface-low p-3 short:py-2 tiny:py-1">
      <ShieldAlert className="size-5 shrink-0 text-git-modified" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="text-title-md">{t.protection.title}</h2>
        <p
          className="text-body-md text-on-surface-variant short:line-clamp-1 tiny:sr-only"
          title={t.protection.body}
        >
          {t.protection.body}
        </p>
        <details className="mt-1 text-body-sm">
          <summary className="cursor-pointer">{t.protection.show}</summary>
          <ul className="mt-1 max-h-24 overflow-auto font-mono text-mono-sm select-text">
            {security.blocked.map((key) => (
              <li key={key}>{key}</li>
            ))}
          </ul>
        </details>
      </div>
      <Button onClick={() => void useApp.getState().setTrust(true)}>
        {t.protection.trust}
      </Button>
    </section>
  );
}
