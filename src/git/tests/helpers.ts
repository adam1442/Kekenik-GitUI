import { afterEach } from "vitest";
import { tempRepository, temporaryFolder } from "@/test/git-runner";

/** Temporary repositories that are removed after each test. */
export function temporaryRepositories() {
  const cleanup: (() => void)[] = [];
  afterEach(() => cleanup.splice(0).forEach((remove) => remove()));
  const create = (prefix?: string) => {
    const repository = tempRepository(prefix);
    cleanup.push(repository.remove);
    return repository;
  };
  const folder = (prefix?: string) => {
    const created = temporaryFolder(prefix);
    cleanup.push(created.remove);
    return created.root;
  };
  /** A bare "server" and a clone of it with one commit on `main`. */
  const withServer = () => {
    const server = folder("kekenik server ");
    const local = create();
    local.git("init", "--quiet", "--bare", "--initial-branch=main", server);
    local.git("remote", "add", "origin", server);
    local.commit("first", { "a.txt": "one\n" });
    local.git("push", "--quiet", "--set-upstream", "origin", "main");
    const other = create();
    other.git("remote", "add", "origin", server);
    other.git("fetch", "--quiet", "origin");
    other.git("reset", "--quiet", "--hard", "origin/main");
    other.git("branch", "--quiet", "--set-upstream-to=origin/main");
    return { server, local, other };
  };
  return { create, folder, withServer };
}
