import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { log } from "@/git";
import { temporaryRepositories } from "./helpers";

const { create } = temporaryRepositories();

describe("graph order", () => {
  it("interleaves branches that advanced together", async () => {
    const f = create();
    let minute = 0;
    // Commits one minute apart, so the order does not depend on the clock.
    const commit = (name: string) => {
      const date = `2026-01-01T10:${String(minute++).padStart(2, "0")}:00Z`;
      execFileSync("git", ["commit", "--quiet", "--allow-empty", "-m", name], {
        cwd: f.repo.path,
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: "Test",
          GIT_AUTHOR_EMAIL: "test@example.com",
          GIT_COMMITTER_NAME: "Test",
          GIT_COMMITTER_EMAIL: "test@example.com",
          GIT_AUTHOR_DATE: date,
          GIT_COMMITTER_DATE: date,
        },
      });
    };
    commit("root");
    f.git("branch", "side");
    for (const n of [1, 2]) {
      f.git("switch", "--quiet", "main");
      commit(`main${n}`);
      f.git("switch", "--quiet", "side");
      commit(`side${n}`);
    }
    const { commits } = await log(f.repo, { all: true, byDate: true });
    expect(commits.map((c) => c.subject)).toEqual([
      "side2",
      "main2",
      "side1",
      "main1",
      "root",
    ]);
  });
});
