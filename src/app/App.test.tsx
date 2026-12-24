// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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
    expect(screen.getByRole("radiogroup")).toBeTruthy();
  });

  it("hides desktop-only controls in a web preview", async () => {
    render(<App platform={createMemoryPlatform()} />);
    await screen.findByText("Welcome to Kekenik");
    expect(screen.queryByRole("button", { name: "Close window" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Browse folder" })).toBeNull();
  });

  it("keeps native window buttons on macOS", async () => {
    render(<App platform={createMemoryPlatform({ isDesktop: true, isMac: true })} />);
    await screen.findByText("Welcome to Kekenik");
    expect(screen.queryByRole("button", { name: "Close window" })).toBeNull();
  });
});
