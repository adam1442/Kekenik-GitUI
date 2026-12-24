// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { preloadViews } from "@/features/Workspace";
import { App } from "@/App";
import { createMemoryPlatform } from "@/platform/memory";
import { useApp } from "@/stores/app";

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
});

afterEach(() => {
  cleanup();
  useApp.setState(useApp.getInitialState());
});

// Screens load on first use in the app; tests load them up front.
beforeAll(preloadViews);

describe("app shell", () => {
  it("navigates between views and opens the palette with Ctrl+K", async () => {
    render(
      <App platform={createMemoryPlatform({ isDesktop: true, gitVersion: "git 2" })} />,
    );
    expect(await screen.findByText("Welcome to Kekenik")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close window" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    expect(screen.getByText("No project open", { selector: "h2" })).toBeTruthy();

    fireEvent.keyDown(window, { code: "KeyK", key: "ن", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByText("Show Settings"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeTruthy();
  });

  it("hides desktop-only controls in a web preview", async () => {
    render(<App platform={createMemoryPlatform()} />);
    await screen.findByText("Welcome to Kekenik");
    expect(screen.queryByRole("button", { name: "Close window" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Browse folder" })).toBeNull();
  });

  it("keeps native window buttons on macOS", async () => {
    render(
      <App
        platform={createMemoryPlatform({
          isDesktop: true,
          gitVersion: "git 2",
          isMac: true,
        })}
      />,
    );
    await screen.findByText("Welcome to Kekenik");
    expect(screen.queryByRole("button", { name: "Close window" })).toBeNull();
  });

  it("explains how to get Git when it is missing", async () => {
    render(<App platform={createMemoryPlatform({ isDesktop: true })} />);
    expect(await screen.findByText("Git is needed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check again" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close window" })).toBeTruthy();
  });

  it("warns about project automation until the project is trusted", async () => {
    const git = { run: async () => ({ code: 0, stderr: "", stdout: "" }) };
    render(
      <App
        platform={createMemoryPlatform({
          git,
          isDesktop: true,
          gitVersion: "git 2",
          recent: ["/work/demo"],
          security: { trusted: false, blocked: ["filter.x.clean"] },
        })}
      />,
    );
    expect(await screen.findByText("filter.x.clean")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Trust this project…" }));
    await waitFor(() => expect(screen.queryByText("filter.x.clean")).toBeNull());
  });
});
