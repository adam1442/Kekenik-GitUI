/**
 * Git paths are bytes. Bytes that are not UTF-8 arrive as `U+10FF00 + byte`
 * (see `src-tauri/core/src/bytes.rs`), so they can be passed back unchanged.
 */
const ESCAPED = /[\u{10FF80}-\u{10FFFF}]+/gu;

// Direction overrides and isolates can make text read differently from what it
// does ("Trojan Source"). Plain right-to-left marks are left alone.
const DIRECTION_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;

/** Makes hidden direction controls visible. For display only. */
export const revealHidden = (text: string) =>
  text.replace(
    DIRECTION_CONTROLS,
    (char) => `[U+${char.codePointAt(0)!.toString(16).toUpperCase()}]`,
  );

/** For showing a path to people. Never pass the result back to git. */
export const displayPath = (path: string) =>
  revealHidden(path.replace(ESCAPED, "\uFFFD"));

/** The original bytes of text decoded from git or a file. */
export function encodeBytes(text: string): Uint8Array {
  const encoder = new TextEncoder();
  const out: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code >= 0x10ff80 && code <= 0x10ffff) out.push(code - 0x10ff00);
    else out.push(...encoder.encode(char));
  }
  return new Uint8Array(out);
}
