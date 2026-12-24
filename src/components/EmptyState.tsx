import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  body,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="island flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-md border border-outline-variant bg-surface-high text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <h2 className="text-headline-md">{title}</h2>
      <p className="max-w-sm text-body-md text-on-surface-variant">{body}</p>
      {children}
    </div>
  );
}
