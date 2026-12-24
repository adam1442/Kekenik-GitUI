// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createProject, publishProject } from "@/app/projects";
import { getUser, listRepositories, repositoryNameFor } from "@/github/api";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitHubTransport, GitRunner, Platform } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useClone } from "@/stores/clone";
import { useGitHub } from "@/stores/github";
import { temporaryRepositories } from "@/git/tests/helpers";
import { nodeFiles, nodeGitRunner } from "@/test/git-runner";

const temp = temporaryRepositories();

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
  // jsdom has no layout; the virtual list needs a height to show rows.
  for (const key of ["clientHeight", "clientWidth", "offsetHeight", "offsetWidth"]) {
    Object.defineProperty(HTMLElement.prototype, key, { get: () => 600 });
  }
});

afterEach(() => {
  cleanup();
  useApp.setState(useApp.getInitialState());
  useGitHub.setState(useGitHub.getInitialState());
  useClone.setState(useClone.getInitialState());
});

const json = (status: number, body: unknown, more = false) => ({
  status,
  body: JSON.stringify(body),
  more,
});
const repo = (name: string, cloneUrl = `https://github.com/ada/${name}.git`) => ({
  name,
  full_name: `ada/${name}`,
  owner: { login: "ada" },
  private: true,
  clone_url: cloneUrl,
  size: 0,
});

/** Real git on temporary folders, everything else in memory. */
function desktop(github?: GitHubTransport): Platform {
  const platform = createMemoryPlatform({ isDesktop: true, gitVersion: "git 2" });
  return {
    ...platform,
    git: nodeGitRunner,
    files: nodeFiles,
    github: github ?? platform.github,
    system: {
      ...platform.system,
      createFolder: async (parent, name) => {
        mkdirSync(path.join(parent, name));
        return path.join(parent, name);
      },
    },
  };
}

describe("projects", () => {
  it("creates a project with starter files and a first commit", async () => {
    const parent = temp.folder("new projects ");
    const created = await createProject(desktop(), {
      parent,
      name: "demo",
      readme: true,
      gitignore: "Node",
      license: "MIT",
      author: "Ada",
    });
    const log = await nodeGitRunner.run(created, ["log", "--format=%s"]);
    expect(log.stdout.trim()).toBe("Initial commit");
    expect(readFileSync(path.join(created, "LICENSE"), "utf8")).toContain("Ada");
    expect(readFileSync(path.join(created, ".gitignore"), "utf8")).toContain(
      "node_modules",
    );
  });

  it("publishes, and can be repeated after a failed upload", async () => {
    const local = temp.create();
    local.commit("first", { "a.txt": "1\n" });
    const server = temp.folder("server ");
    await nodeGitRunner.run(server, ["init", "--bare", "--quiet"]);
    let url = path.join(server, "missing");
    let created = false;
    const github: GitHubTransport = {
      async request(method) {
        if (method === "GET") return json(200, { ...repo("demo", url), size: 0 });
        if (created) return json(422, { message: "name already exists" });
        created = true;
        return json(201, repo("demo", url));
      },
    };
    const platform = desktop(github);
    const user = { login: "ada", name: null };
    const request = { name: "demo", description: "", private: true };
    await expect(
      publishProject(platform, local.root, user, request),
    ).rejects.toBeTruthy();
    expect(local.git("remote").trim()).toBe("");

    url = server;
    await publishProject(platform, local.root, user, request);
    expect(local.git("rev-parse", "--abbrev-ref", "main@{upstream}").trim()).toBe(
      "origin/main",
    );
  });
});

describe("github api", () => {
  it("maps refusals and follows the starred and owner lists", async () => {
    const paths: string[] = [];
    const github: GitHubTransport = {
      async request(_, path) {
        paths.push(path);
        return path === "/user"
          ? json(401, { message: "Bad credentials" })
          : json(200, [repo("one")], true);
      },
    };
    await expect(getUser(github)).rejects.toMatchObject({ code: "github-token" });
    expect((await listRepositories(github, "yours", 2)).more).toBe(true);
    await listRepositories(github, "starred", 1);
    expect(paths[1]).toContain("page=2&sort=updated&affiliation=owner");
    expect(paths[2]).toContain("/user/starred?");
    expect(repositoryNameFor(" My project! ")).toBe("My-project");
  });

  it("does not keep a refused token and forgets everything on sign out", async () => {
    let status = 401;
    const platform = desktop({
      request: async () => json(status, { login: "ada", name: "Ada" }),
    });
    const github = useGitHub.getState();
    await github.signIn(platform, "bad", "memory", "");
    expect(useGitHub.getState().error?.code).toBe("github-token");
    expect((await platform.system.token.status()).mode).toBeNull();

    status = 200;
    await useGitHub.getState().signIn(platform, "good", "memory", "");
    expect(useGitHub.getState().user?.login).toBe("ada");
    await useGitHub.getState().signOut(platform);
    expect(useGitHub.getState()).toMatchObject({ user: null, lists: {} });
    expect((await platform.system.token.status()).mode).toBeNull();
  });
});

describe("onboarding screens", () => {
  const fake = (calls: string[][] = []): GitRunner => ({
    async run(_, args) {
      calls.push([...args]);
      return { code: 0, stdout: "", stderr: "" };
    },
  });

  it("asks a first-time user for name and email", async () => {
    const platform = createMemoryPlatform({
      isDesktop: true,
      gitVersion: "git 2",
      detected: { name: "Ada", email: "ada@example.com" },
    });
    render(<App platform={platform} />);
    fireEvent.click(await screen.findByRole("button", { name: "Save name and email" }));
    await waitFor(() =>
      expect(screen.queryByText("First, tell Git who you are")).toBeNull(),
    );
    expect((await platform.system.identity.load()).name).toBe("Ada");
  });

  it("signs in, lists repositories and clones the selected one", async () => {
    const calls: string[][] = [];
    const platform = createMemoryPlatform({
      git: fake(calls),
      isDesktop: true,
      gitVersion: "git 2",
      pick: "/work",
      github: {
        request: async (_, url) =>
          url === "/user"
            ? json(200, { login: "ada" })
            : json(200, [repo("engine"), repo("notes")]),
      },
    });
    render(<App platform={platform} />);
    fireEvent.click(await screen.findByRole("button", { name: /Sign in & clone/ }));
    fireEvent.change(await screen.findByLabelText("Personal access token"), {
      target: { value: "token" },
    });
    fireEvent.click(screen.getByLabelText(/Do not save/));
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    fireEvent.click(await screen.findByRole("radio", { name: /ada\/engine/ }));
    fireEvent.click(screen.getByRole("button", { name: "Choose folder…" }));
    const start = screen.getByRole("button", { name: "Clone" });
    await waitFor(() => expect(start).toHaveProperty("disabled", false));
    fireEvent.click(start);
    expect(await screen.findByText("engine is on your computer.")).toBeTruthy();
    expect(calls[0]).toEqual([
      "clone",
      "--progress",
      "--",
      "https://github.com/ada/engine.git",
      "engine",
    ]);
  });

  it("offers to set up Git in a plain folder, then removes it from the list", async () => {
    const folder = temp.folder("plain ");
    writeFileSync(path.join(folder, "a.txt"), "a");
    const platform = desktop();
    const { system } = platform;
    const adopt = system.adoptRepository;
    system.pickFolder = async () => folder;
    system.adoptRepository = async (chosen, name) => {
      const result = await nodeGitRunner.run(chosen, ["rev-parse", "--git-dir"]);
      if (result.code !== 0) throw { code: "not-a-repository", detail: "" };
      return adopt(chosen, name);
    };
    render(<App platform={platform} />);
    fireEvent.click(await screen.findByRole("button", { name: "Browse folder" }));
    fireEvent.click(await screen.findByRole("button", { name: "Set up Git here" }));
    await waitFor(() => expect(useApp.getState().repository?.path).toBe(folder));
    expect(
      screen.getAllByRole("button", { name: "Publish to GitHub" }).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByTitle("Switch project folder"));
    fireEvent.click(screen.getByRole("button", { name: /^Remove .* from this list$/ }));
    await waitFor(() => expect(useApp.getState().repository).toBeNull());
    expect(useApp.getState().recent).toEqual([]);
    expect(readFileSync(path.join(folder, "a.txt"), "utf8")).toBe("a");
  });

  it("asks before trusting a project seen for the first time", async () => {
    const platform = createMemoryPlatform({
      git: fake(),
      isDesktop: true,
      gitVersion: "git 2",
      pick: "/downloads/unknown",
      security: { trusted: false, blocked: ["filter.x.clean"] },
    });
    render(<App platform={platform} />);
    fireEvent.click(await screen.findByRole("button", { name: "Browse folder" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep protection" }));
    expect(useApp.getState().security?.trusted).toBe(false);
  });
});
