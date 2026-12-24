/** Syntax colouring, loaded only when a diff is first shown. */
import type { LanguageFn } from "highlight.js";
import type { Range } from "./words";

export interface Token {
  text: string;
  className?: string;
}

export type Highlighter = (line: string) => Token[];

type Loader = () => Promise<{ default: LanguageFn }>;

const javascript: Loader = () => import("highlight.js/lib/languages/javascript");
const typescript: Loader = () => import("highlight.js/lib/languages/typescript");
const xml: Loader = () => import("highlight.js/lib/languages/xml");
const c: Loader = () => import("highlight.js/lib/languages/cpp");
const bash: Loader = () => import("highlight.js/lib/languages/bash");
const yaml: Loader = () => import("highlight.js/lib/languages/yaml");
const ini: Loader = () => import("highlight.js/lib/languages/ini");

const LANGUAGES: Record<string, Loader> = {
  js: javascript,
  jsx: javascript,
  mjs: javascript,
  cjs: javascript,
  ts: typescript,
  tsx: typescript,
  json: () => import("highlight.js/lib/languages/json"),
  html: xml,
  xml,
  svg: xml,
  vue: xml,
  css: () => import("highlight.js/lib/languages/css"),
  scss: () => import("highlight.js/lib/languages/scss"),
  md: () => import("highlight.js/lib/languages/markdown"),
  py: () => import("highlight.js/lib/languages/python"),
  rs: () => import("highlight.js/lib/languages/rust"),
  go: () => import("highlight.js/lib/languages/go"),
  java: () => import("highlight.js/lib/languages/java"),
  kt: () => import("highlight.js/lib/languages/kotlin"),
  cs: () => import("highlight.js/lib/languages/csharp"),
  c,
  h: c,
  cpp: c,
  hpp: c,
  php: () => import("highlight.js/lib/languages/php"),
  rb: () => import("highlight.js/lib/languages/ruby"),
  swift: () => import("highlight.js/lib/languages/swift"),
  sql: () => import("highlight.js/lib/languages/sql"),
  sh: bash,
  bash,
  yml: yaml,
  yaml,
  toml: ini,
  ini,
};

/** Longer lines (minified code) stay plain. */
const MAX_LINE = 1000;

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
};

/** Reads highlight.js output, which only has spans and these entities. */
export function parseTokens(html: string): Token[] {
  const tokens: Token[] = [];
  const classes: string[] = [];
  for (const part of html.split(/(<span class="[^"]*">|<\/span>)/)) {
    if (!part) continue;
    if (part === "</span>") classes.pop();
    else if (part.startsWith("<span ")) classes.push(part.slice(13, -2));
    else {
      tokens.push({
        text: part.replace(/&(amp|lt|gt|quot|#x27);/g, (e) => ENTITIES[e]!),
        className: classes.at(-1),
      });
    }
  }
  return tokens;
}

export async function loadHighlighter(path: string): Promise<Highlighter | null> {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const loader = LANGUAGES[extension];
  if (!loader) return null;
  const [{ default: hljs }, { default: language }] = await Promise.all([
    import("highlight.js/lib/core"),
    loader(),
  ]);
  hljs.registerLanguage(extension, language);
  return (line) =>
    line.length > MAX_LINE
      ? [{ text: line }]
      : parseTokens(
          hljs.highlight(line, { language: extension, ignoreIllegals: true }).value,
        );
}

/** Cuts tokens at the borders of changed words and marks those parts. */
export function markTokens(
  tokens: Token[],
  ranges: Range[] = [],
): (Token & { changed?: boolean })[] {
  if (!ranges.length) return tokens;
  const out: (Token & { changed?: boolean })[] = [];
  let at = 0;
  for (const token of tokens) {
    const end = at + token.text.length;
    const cuts = [at, ...ranges.flat().filter((p) => p > at && p < end), end];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const from = cuts[i]!;
      out.push({
        text: token.text.slice(from - at, cuts[i + 1]! - at),
        className: token.className,
        changed: ranges.some(([a, b]) => from >= a && from < b),
      });
    }
    at = end;
  }
  return out;
}
