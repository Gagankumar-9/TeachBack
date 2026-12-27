// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as statusGet } from "@/app/api/status/route";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { clearAllSessions } from "@/lib/session-store";

function installStatusMock(): void {
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL): Promise<Response> => {
      const path =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.pathname
            : input.url;

      if (path.endsWith("/api/status")) {
        return statusGet();
      }
      throw new Error(`Unexpected fetch path in judge-tour test: ${path}`);
    },
  );
}

async function renderWorkspace(): Promise<void> {
  await act(async () => {
    render(<TeachBackWorkspace />);
  });
}

describe("JudgeTourModal & Header integration (Prompt 16)", () => {
  beforeEach(() => {
    clearAllSessions();
    vi.stubEnv("GEMINI_API_KEY", "");
    installStatusMock();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    clearAllSessions();
  });

  it("opens accessible dialog on Judge Tour (30s) click, traps Tab/Shift+Tab focus, and restores focus on Escape", async () => {
    await renderWorkspace();

    const triggerButton = await screen.findByRole("button", {
      name: /Judge Tour \(30s\)/i,
    });
    triggerButton.focus();
    expect(document.activeElement).toBe(triggerButton);

    fireEvent.click(triggerButton);

    const dialog = await screen.findByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBe("judge-tour-title");
    expect(dialog.getAttribute("aria-describedby")).toBe(
      "judge-tour-description",
    );
    expect(
      within(dialog).getByRole("heading", { name: "30-Second Judge Walkthrough" }),
    ).toBeDefined();

    // Focus moved inside dialog on open
    expect(dialog.contains(document.activeElement)).toBe(true);

    const buttonsInsideDialog = within(dialog).getAllByRole("button");
    const firstFocusable = buttonsInsideDialog[0];
    const lastFocusable = buttonsInsideDialog[buttonsInsideDialog.length - 1];
    if (!firstFocusable || !lastFocusable) {
      throw new Error("Expected focusable buttons inside JudgeTourModal");
    }

    // Forward Tab on last element wraps cleanly to first element
    lastFocusable.focus();
    expect(document.activeElement).toBe(lastFocusable);
    fireEvent.keyDown(lastFocusable, { key: "Tab" });
    expect(document.activeElement).toBe(firstFocusable);

    // Shift+Tab on first element wraps cleanly to last element
    firstFocusable.focus();
    expect(document.activeElement).toBe(firstFocusable);
    fireEvent.keyDown(firstFocusable, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(lastFocusable);

    // Escape closes modal and restores focus to trigger button
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(triggerButton);
  });

  it("closes modal via backdrop click and launches Recursion demo from CTA", async () => {
    await renderWorkspace();

    const triggerButton = await screen.findByRole("button", {
      name: /Judge Tour \(30s\)/i,
    });
    fireEvent.click(triggerButton);

    const backdrop = await screen.findByTestId("judge-tour-backdrop");
    fireEvent.click(backdrop);
    expect(screen.queryByRole("dialog")).toBeNull();

    // Re-open and launch 30-Second Recursion Demo
    fireEvent.click(triggerButton);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: /Start 30-Second Demo \(Recursion\)/i,
      }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      await screen.findByRole("button", { name: /Teach Apprentice/i }),
    ).toBeDefined();
    expect(document.querySelectorAll('[data-testid^="graph-node-"]')).toHaveLength(
      6,
    );
  });
});
