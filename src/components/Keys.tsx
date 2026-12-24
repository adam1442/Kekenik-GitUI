/** A key combination drawn as separate key caps. */
export function Keys({ shortcut, isMac }: { shortcut: string; isMac: boolean }) {
  return (
    <span className="flex shrink-0 gap-1" dir="ltr">
      {shortcut.split("+").map((key) => (
        <kbd
          key={key}
          className="rounded-sm border border-outline-variant bg-surface-high px-2 font-mono text-mono-sm"
        >
          {key === "Mod" ? (isMac ? "⌘" : "Ctrl") : key}
        </kbd>
      ))}
    </span>
  );
}
