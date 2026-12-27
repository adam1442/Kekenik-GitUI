import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ComponentProps, ReactNode } from "react";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;

export function DropdownMenuContent(props: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={6}
        collisionPadding={8}
        className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-72 animate-enter overflow-y-auto rounded-md border border-outline-variant bg-surface-high p-1 shadow-2xl"
        {...props}
      />
    </Menu.Portal>
  );
}

export function DropdownMenuItem({
  label,
  hint,
  icon,
  ...props
}: ComponentProps<typeof Menu.Item> & {
  label: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <Menu.Item
      className="flex items-start gap-2 rounded-sm px-3 py-2 outline-none data-disabled:opacity-50 data-highlighted:bg-secondary-container data-highlighted:text-on-secondary-container"
      {...props}
    >
      {icon}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-label-md">{label}</span>
        {hint && <span className="truncate text-body-sm opacity-75">{hint}</span>}
      </span>
    </Menu.Item>
  );
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return (
    <Menu.Label className="px-3 pt-2 pb-1 text-label-sm text-on-surface-variant">
      {children}
    </Menu.Label>
  );
}
