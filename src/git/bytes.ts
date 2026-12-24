/**
 * Git paths are bytes. Bytes that are not UTF-8 arrive as `U+10FF00 + byte`
 * (see `src-tauri/core/src/bytes.rs`), so they can be passed back unchanged.
 */
const ESCAPED = /[\u{10FF80}-\u{10FFFF}]+/gu;

/** For showing a path to people. Never pass the result back to git. */
export const displayPath = (path: string) => path.replace(ESCAPED, "\uFFFD");
