/** A branch keeps the same dot colour wherever it is listed. */
const DOTS = [
  "bg-branch-main",
  "bg-branch-develop",
  "bg-branch-feat-a",
  "bg-branch-feat-b",
  "bg-branch-feat-c",
];
export const dotColor = (name: string) =>
  DOTS[[...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % DOTS.length];
