import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { usePaletteActions, type PaletteAction } from "@/app/palette-actions";
import { t } from "@/i18n/en";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const actions = usePaletteActions();
  const groups = [...new Set(actions.map((a) => a.group))];
  const run = (action: PaletteAction) => {
    onOpenChange(false);
    action.run();
  };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-[12vh] z-50 mx-auto w-[640px] max-w-[92vw] animate-enter overflow-hidden rounded-md border border-outline-variant bg-surface-low shadow-2xl"
        >
          <Dialog.Title className="sr-only">{t.palette.title}</Dialog.Title>
          <Command loop>
            <div className="flex items-center gap-3 border-b border-outline-variant bg-surface-lowest px-4">
              <Search className="size-4 text-primary" aria-hidden />
              <Command.Input
                placeholder={t.palette.placeholder}
                className="h-12 flex-1 bg-transparent text-body-md outline-none"
              />
              <kbd className="rounded-sm bg-surface-high px-2 font-mono text-mono-sm">
                ESC
              </kbd>
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-2">
              <Command.Empty className="p-4 text-center text-on-surface-variant">
                {t.palette.empty}
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group}
                  heading={t.palette.groups[group]}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-label-sm [&_[cmdk-group-heading]]:text-on-surface-variant [&_[cmdk-group-heading]]:uppercase"
                >
                  {actions
                    .filter((a) => a.group === group)
                    .map((action) => (
                      <Command.Item
                        key={action.id}
                        value={`${action.label} ${action.hint}`}
                        onSelect={() => run(action)}
                        className="flex cursor-pointer items-center gap-3 rounded-sm border border-transparent px-3 py-2 data-[selected=true]:border-primary/40 data-[selected=true]:bg-secondary-container data-[selected=true]:text-on-secondary-container"
                      >
                        <action.icon className="size-4 shrink-0" aria-hidden />
                        <span className="flex min-w-0 flex-col">
                          <span className="text-label-lg">{action.label}</span>
                          <span className="truncate text-body-sm opacity-75">
                            {action.hint}
                          </span>
                        </span>
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
            <div className="flex items-center gap-4 border-t border-outline-variant bg-surface-container px-4 py-2 text-body-sm text-on-surface-variant">
              <span>↑↓ {t.palette.navigate}</span>
              <span>Enter {t.palette.run}</span>
              <span className="ms-auto">{t.palette.count(actions.length)}</span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
