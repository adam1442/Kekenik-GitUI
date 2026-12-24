import * as Primitive from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

export function Dialog({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <Primitive.Root open onOpenChange={(open) => !open && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Primitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className="fixed inset-x-0 top-[8vh] z-50 mx-auto flex max-h-[84vh] w-[min(32rem,92vw)] animate-enter flex-col gap-3 overflow-y-auto rounded-md border border-outline-variant bg-surface-container p-5 shadow-2xl"
        >
          <Primitive.Title className="text-headline-md">{title}</Primitive.Title>
          {description && (
            <Primitive.Description className="text-body-md text-on-surface-variant">
              {description}
            </Primitive.Description>
          )}
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
