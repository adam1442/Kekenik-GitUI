// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AboutCard } from "@/features/settings/AboutCard";
import { t } from "@/i18n/en";
import { createMemoryPlatform } from "@/platform/memory";
import type { Updater } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useUpdate } from "@/stores/update";

const release = { version: "9.0.0", notes: "- A better thing", size: 2_000_000 };
const initial = useUpdate.getState();

async function show(updater: Partial<Updater>) {
  const platform = createMemoryPlatform({
    isDesktop: true,
    updater: {
      check: async () => ({ supported: true, available: release }),
      download: async () => {},
      cancel: async () => {},
      install: async () => {},
      ...updater,
    },
  });
  useApp.setState({ platform, info: await platform.system.info() });
  render(<AboutCard />);
}

const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

beforeEach(() => useUpdate.setState(initial, true));
afterEach(cleanup);

describe("updating", () => {
  it("checks, shows notes and progress, then restarts", async () => {
    let finish = () => {};
    const install = vi.fn(async () => {});
    await show({
      install,
      download: (progress) => {
        progress(1_000_000);
        return new Promise<void>((resolve) => (finish = resolve));
      },
    });
    await click(t.update.check);
    expect(screen.getByText("A better thing")).toBeTruthy();
    await click(t.update.download);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    await act(async () => finish());
    await click(t.update.restart);
    expect(install).toHaveBeenCalledOnce();
  });

  it("explains a failed security check and offers no restart", async () => {
    await show({
      download: async () => {
        throw { code: "update-untrusted", detail: "the checksum does not match" };
      },
    });
    await click(t.update.check);
    await click(t.update.download);
    expect(screen.getByText(t.update.errors.untrusted.what)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.update.restart })).toBeNull();
  });

  it("only links to the downloads when it cannot replace itself", async () => {
    await show({ check: async () => ({ supported: false, available: release }) });
    await click(t.update.check);
    expect(screen.queryByRole("button", { name: t.update.download })).toBeNull();
    expect(screen.getByRole("button", { name: t.update.openReleases })).toBeTruthy();
  });
});
