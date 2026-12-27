// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GlobalErrorPage from "@/app/error";
import NotFoundPage from "@/app/not-found";
import { WorkspaceErrorBoundary } from "@/components/layout/WorkspaceErrorBoundary";
import { createSessionFromScenario } from "@/data/demo-scenarios";
import { clearAllSessions, loadAllSessions, saveSession } from "@/lib/session-store";

interface ThrowController {
  shouldThrow: boolean;
}

function FaultyChild({ controller }: { controller: ThrowController }) {
  if (controller.shouldThrow) {
    throw new Error("Secret internal stack leak detail");
  }
  return <div data-testid="recovered-panel-child">Panel operational</div>;
}

describe("WorkspaceErrorBoundary & fallback pages (Prompt 15)", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clearAllSessions();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    consoleErrorSpy.mockRestore();
    clearAllSessions();
  });

  it("isolates throwing children, hides internal error traces, preserves sibling panels, and recovers on Retry Panel", () => {
    const controller: ThrowController = { shouldThrow: true };
    const onReset = vi.fn();

    render(
      <div>
        <WorkspaceErrorBoundary
          panelName="Knowledge Graph"
          onReset={onReset}
        >
          <FaultyChild controller={controller} />
        </WorkspaceErrorBoundary>
        <div data-testid="healthy-sibling">Sibling console remains alive</div>
      </div>,
    );

    const alertCard = screen.getByRole("alert");
    expect(alertCard.textContent).toContain(
      "Knowledge Graph encountered an unexpected error",
    );
    expect(alertCard.textContent).not.toContain("Secret internal stack leak detail");
    expect(screen.getByTestId("healthy-sibling")).toBeDefined();

    // Clear fault condition and click Retry Panel
    controller.shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /Retry Panel/i }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("recovered-panel-child").textContent).toBe(
      "Panel operational",
    );
  });

  it("supports Try Again and Reset Saved Sessions recovery in error.tsx without exposing error details", () => {
    const sample = createSessionFromScenario("recursion-base-cases");
    if (!sample) {
      throw new Error("Expected recursion scenario");
    }
    saveSession(sample);
    expect(loadAllSessions()).toHaveLength(1);

    const resetSpy = vi.fn();
    render(
      <GlobalErrorPage
        error={new Error("Confidential DB connection string")}
        reset={resetSpy}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert.textContent).not.toContain("Confidential DB connection string");

    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(resetSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: /Reset Saved Sessions/i }),
    );
    expect(loadAllSessions()).toHaveLength(0);
    expect(resetSpy).toHaveBeenCalledTimes(2);
  });

  it("renders branded 404 heading and home workspace link in not-found.tsx", () => {
    render(<NotFoundPage />);

    expect(
      screen.getByRole("heading", { name: "404 — Concept Not Found" }),
    ).toBeDefined();
    const homeLink = screen.getByRole("link", {
      name: /Return to TeachBack Workspace/i,
    });
    expect(homeLink.getAttribute("href")).toBe("/");
  });
});
