import type { Draft } from "@/stores/settings";

export const SUMMARY_GOOD = 50;
export const SUMMARY_MAX = 72;

export const EMPTY_DRAFT: Draft = { summary: "", description: "", coauthors: "" };

const PERSON = /^[^<>]+ <[^<>\s]+@[^<>\s]+>$/;
const TRAILER = /^Co-authored-by:\s*(.+)$/i;

export const coauthorLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const invalidCoauthors = (text: string) =>
  coauthorLines(text).filter((line) => !PERSON.test(line));

/** Summary, description and co-author trailers, as git expects them. */
export function composeMessage({ summary, description, coauthors }: Draft): string {
  const trailers = coauthorLines(coauthors).map((who) => `Co-authored-by: ${who}`);
  return [summary.trim(), description.trim(), trailers.join("\n")]
    .filter(Boolean)
    .join("\n\n");
}

/** The reverse, used to edit the last commit's message when amending. */
export function splitMessage(subject: string, body: string): Draft {
  const coauthors: string[] = [];
  const description = body
    .split("\n")
    .filter((line) => {
      const who = TRAILER.exec(line)?.[1];
      if (who) coauthors.push(who.trim());
      return !who;
    })
    .join("\n")
    .trim();
  return { summary: subject, description, coauthors: coauthors.join("\n") };
}
