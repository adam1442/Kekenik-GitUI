// A whole first day with the engine, against real git: save work, branch,
// collide, resolve, publish and get a discarded file back.
import { describe, expect, it } from "vitest";
import { createBranch } from "../branches";
import { commit, discard } from "../changes";
import { parseConflicts, applyChoice } from "../conflicts";
import { continueOperation, currentOperation, merge, resolveWithText } from "../merge";
import { listRecoveryPoints, restoreRecoveryPoint } from "../recovery";
import { push } from "../sync";
import { loadSnapshot } from "../workflows";
import { temporaryRepositories } from "./helpers";

const temp = temporaryRepositories();

describe("a whole journey", () => {
  it("commits, branches, resolves a conflict, publishes and recovers", async () => {
    const { server, local } = temp.withServer();
    const { repo } = local;
    const save = async (text: string, message: string) => {
      local.write("a.txt", text);
      local.git("add", "a.txt");
      return commit(repo, message);
    };

    await createBranch(repo, "idea");
    await save("idea\n", "Try an idea");
    local.git("switch", "--quiet", "main");
    await save("main\n", "Change main");

    await merge(repo, "idea");
    expect(await currentOperation(repo)).toBe("merge");

    const conflicted = local.read("a.txt");
    expect(parseConflicts(conflicted).length).toBeGreaterThan(0);
    await resolveWithText(repo, "a.txt", applyChoice(conflicted, 0, "theirs"));
    await continueOperation(repo);
    expect(await currentOperation(repo)).toBeNull();
    expect(local.read("a.txt").trim()).toBe("idea");

    await push(repo);
    expect(local.git("--git-dir", server, "rev-parse", "main")).toBe(
      local.git("rev-parse", "HEAD"),
    );

    local.write("a.txt", "precious\n");
    const { changes } = await loadSnapshot(repo.git, repo.path);
    await discard(
      repo,
      changes.map((change) => change.path),
    );
    expect(local.read("a.txt").trim()).toBe("idea");
    const [latest] = await listRecoveryPoints(repo);
    await restoreRecoveryPoint(repo, latest!);
    expect(local.read("a.txt").trim()).toBe("precious");
  });
});
