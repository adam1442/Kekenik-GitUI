import { useActions, useShortcutsHelp } from "@/app/actions";
import { t } from "@/i18n/en";
import { Keys } from "./Keys";
import { Dialog } from "./ui/dialog";

const FIXED = [
  { label: t.shortcuts.palette, shortcut: "Mod+K" },
  { label: t.shortcuts.commit, shortcut: "Mod+Enter" },
  { label: t.shortcuts.find, shortcut: "Mod+F" },
  { label: t.shortcuts.escape, shortcut: "Esc" },
];

export function ShortcutsHelp({ isMac }: { isMac: boolean }) {
  const open = useShortcutsHelp((s) => s.open);
  const actions = useActions().filter((action) => action.shortcut);
  if (!open) return null;
  return (
    <Dialog
      title={t.shortcuts.title}
      description={t.shortcuts.body}
      onClose={() => useShortcutsHelp.setState({ open: false })}
    >
      <ul className="flex flex-col gap-1">
        {[...FIXED, ...actions].map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-3 py-1">
            <span>{item.label}</span>
            <Keys shortcut={item.shortcut!} isMac={isMac} />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
