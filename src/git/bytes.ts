/**
 * Git paths are bytes. Bytes that are not UTF-8 arrive as `U+10FF00 + byte`
 * (see `src-tauri/core/src/bytes.rs`), so they can be passed back unchanged.
 */
const ESCAPED = /[\u{10FF80}-\u{10FFFF}]+/gu;

/** For showing a path to people. Never pass the result back to git. */
export const displayPath = (path: string) => path.replace(ESCAPED, "\uFFFD");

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
