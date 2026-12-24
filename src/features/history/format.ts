import { t } from "@/i18n/en";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const fullDate = (iso: string) =>
  new Date(iso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });

export function relativeTime(iso: string, now = Date.now()): string {
  const age = now - Date.parse(iso);
  const words = t.history.time;
  if (age < MINUTE) return words.now;
  if (age < HOUR) return words.minutes(Math.floor(age / MINUTE));
  if (age < DAY) return words.hours(Math.floor(age / HOUR));
  if (age < 2 * DAY) return words.yesterday;
  if (age < 7 * DAY) return words.days(Math.floor(age / DAY));
  if (age < 35 * DAY) return words.weeks(Math.floor(age / (7 * DAY)));
  return new Date(iso).toLocaleDateString("en", { dateStyle: "medium" });
}

/** First letters of the first and last name. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = [...(words[0] ?? "?")];
  const last = words.length > 1 ? [...words.at(-1)!] : first.slice(1);
  return ((first[0] ?? "?") + (last[0] ?? "")).toUpperCase();
}

export const shortHash = (oid: string) => oid.slice(0, 7);
