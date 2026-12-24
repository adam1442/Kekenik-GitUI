import { SquarePen } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import type { System } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { card } from "./card";

const fail = (error: unknown) => useApp.setState({ error: toPlatformError(error) });

export function EditorCard({ system }: { system: System }) {
  const [editor, setEditor] = useState<string | null>(null);
  useEffect(() => {
    system.editor.get().then(setEditor, fail);
  }, [system]);
  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-headline-md">
        <SquarePen className="size-4 text-primary" aria-hidden />
        {t.settings.editorTitle}
      </h2>
      <p className="text-body-sm text-on-surface-variant">{t.settings.editorBody}</p>
      <div className="mt-3 flex items-center gap-2">
        <p
          dir="ltr"
          className="min-w-0 flex-1 truncate rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-md"
        >
          {editor ?? t.settings.editorAuto}
        </p>
        <Button onClick={() => void system.editor.pick().then(setEditor, fail)}>
          {t.settings.editorPick}
        </Button>
        {editor && (
          <Button
            variant="ghost"
            onClick={() => void system.editor.clear().then(() => setEditor(null), fail)}
          >
            {t.settings.editorReset}
          </Button>
        )}
      </div>
    </section>
  );
}
