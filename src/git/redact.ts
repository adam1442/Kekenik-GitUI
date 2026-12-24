/** Removes credentials from text before it is shown or logged. */
export function redact(text: string): string {
  return text
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, "$1***@")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|glpat-[\w-]{16,})/g, "***")
    .replace(/(authorization:\s*(?:basic|bearer|token)\s+)\S+/gi, "$1***");
}
