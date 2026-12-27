/** A key combination drawn as separate key caps. */
export function Keys({ shortcut }: { shortcut: string }) {
  return (
    <span className="flex shrink-0 gap-1" dir="ltr">
      {shortcut.split("+").map((key) => (
        <kbd
          key={key}
          className="rounded-sm border border-outline-variant bg-surface-high px-2 font-mono text-mono-sm"
        >
          {key === "Mod" ? "Ctrl" : key}
        </kbd>
      ))}
    </span>
  );
}
