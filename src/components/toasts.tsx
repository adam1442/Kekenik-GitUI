import { CircleAlert, CircleCheck, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/i18n/en";
import { cn } from "@/utils/cn";
import { Button } from "./ui/button";

export interface ToastAction {
  label: string;
  run: () => void;
  icon?: LucideIcon;
}

interface Content {
  kind: "success" | "error" | "progress" | "info";
  title: string;
  body?: string;
  icon?: LucideIcon;
  percent?: number;
  actions?: ToastAction[];
}

const ICONS = {
  success: CircleCheck,
  error: CircleAlert,
  progress: LoaderCircle,
  info: CircleCheck,
};
const TONES = {
  success: "bg-git-added/20 text-git-added",
  error: "bg-error-container text-error",
  progress: "bg-secondary-container text-primary",
  info: "bg-surface-high text-primary",
};
const DURATION = { success: 6000, info: 12_000, error: 30_000, progress: Infinity };

/** One notification in the style of the design. Reuse `id` to update it. */
export function notify(content: Content, id?: string | number) {
  const { kind, title, body, percent, actions = [] } = content;
  const Icon = content.icon ?? ICONS[kind];
  return toast.custom(
    (toastId) => (
      <div
        className={cn(
          "flex w-(--width) items-start gap-3 rounded-md border bg-surface-low p-4 text-on-surface shadow-2xl",
          kind === "error" ? "border-error/60" : "border-outline-variant",
        )}
      >
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-sm",
            TONES[kind],
          )}
        >
          <Icon
            className={cn("size-4", kind === "progress" && "motion-safe:animate-spin")}
            aria-hidden
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-title-md">{title}</p>
          {body && (
            <p className="text-body-sm break-words text-on-surface-variant">{body}</p>
          )}
          {actions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {actions.map((action) => (
                <Button
                  key={action.label}
                  onClick={() => {
                    toast.dismiss(toastId);
                    action.run();
                  }}
                >
                  {action.icon && <action.icon className="size-3.5" aria-hidden />}
                  {action.label}
                </Button>
              ))}
            </div>
          )}
        </div>
        {percent !== undefined && (
          <span className="text-mono-sm font-mono text-primary tabular-nums">
            {percent}%
          </span>
        )}
        {kind !== "progress" && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.common.close}
            onClick={() => toast.dismiss(toastId)}
          >
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    ),
    {
      id,
      duration: DURATION[kind],
      // The card above is the whole notification; drop Sonner's own frame.
      unstyled: true,
      style: { background: "transparent", border: "none", padding: 0 },
    },
  );
}
