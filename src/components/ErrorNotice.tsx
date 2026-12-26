import { TriangleAlert, X } from "lucide-react";
import { redact } from "@/git/redact";
import { t } from "@/i18n/en";
import type { PlatformError } from "@/platform/types";
import { useApp } from "@/stores/app";
import { Button } from "./ui/button";

/** Title and remedy of an error code. */
export function errorCopy(code: string): typeof t.errors.io {
  const entry: unknown = t.errors[code as keyof typeof t.errors];
  // Only entries with a title describe an error; the rest are labels.
  return typeof entry === "object" && entry !== null && "title" in entry
    ? (entry as typeof t.errors.io)
    : t.errors.io;
}

/** The explanation of an error: title, how to fix, redacted raw output. */
export function ErrorText({ error }: { error: PlatformError }) {
  const copy = errorCopy(error.code);
  return (
    <div className="min-w-0 flex-1">
      <h2 className="text-title-md">{copy.title}</h2>
      <p className="text-body-md">
        <strong>{t.errors.howToFix}:</strong> {copy.fix}
      </p>
      {error.code === "unsafe-directory" && (
        <Button className="mt-2" onClick={() => void useApp.getState().trustFolder()}>
          {t.protection.trustFolder}
        </Button>
      )}
      {error.detail && (
        <details className="mt-1 text-body-sm">
          <summary className="cursor-pointer">{t.errors.details}</summary>
          <pre className="mt-1 max-h-32 overflow-auto rounded-sm bg-surface-lowest p-2 font-mono text-mono-sm whitespace-pre-wrap text-on-surface select-text">
            {redact(error.detail)}
          </pre>
        </details>
      )}
    </div>
  );
}

/** For errors inside dialogs and forms. */
export function InlineError({ error }: { error: PlatformError | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex rounded-sm border border-error/50 bg-error-container p-3 text-on-error-container"
    >
      <ErrorText error={error} />
    </div>
  );
}

export function ErrorNotice() {
  const error = useApp((s) => s.error);
  const { clearError, refresh, repository } = useApp.getState();
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex shrink-0 animate-enter items-start gap-3 rounded-md border border-error/50 bg-error-container p-4 text-on-error-container"
    >
      <TriangleAlert className="size-5 shrink-0" aria-hidden />
      <ErrorText error={error} />
      {repository && (
        <Button
          onClick={() => {
            clearError();
            void refresh();
          }}
        >
          {t.changes.refresh}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.errors.dismiss}
        onClick={clearError}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
