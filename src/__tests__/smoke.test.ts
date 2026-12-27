import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";
import { Header } from "@/components/layout/Header";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { cn } from "@/lib/cn";

afterEach(() => {
  cleanup();
});

describe("cn utility", () => {
  it("merges conditional classes and drops falsy values", () => {
    const isActive = true;
    const isDisabled = false;

    expect(
      cn("px-3 py-2", isActive && "bg-slate-900", isDisabled && "opacity-50"),
    ).toBe("px-3 py-2 bg-slate-900");
  });

  it("resolves conflicting Tailwind utility classes in favor of later entries", () => {
    expect(cn("px-2 text-slate-500", "px-4 text-emerald-700")).toBe(
      "px-4 text-emerald-700",
    );
  });
});

describe("GET /api/health", () => {
  it("returns HTTP 200 with TeachBack status payload", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const payload: unknown = await response.json();
    expect(payload).toEqual({
      status: "ok",
      app: "TeachBack",
      version: "0.1.0",
    });
  });
});

describe("Layout smoke render", () => {
  it("renders Header brand, tagline, and Workspace Ready badge", () => {
    render(createElement(Header));

    expect(screen.getByText("TeachBack")).toBeDefined();
    expect(
      screen.getByText("Reverse AI Tutor & Misconception Engine"),
    ).toBeDefined();
    expect(screen.getByRole("status").textContent).toContain("Workspace Ready");
  });

  it("renders WorkspaceShell with top bar, left pane, and right pane slots", () => {
    render(
      createElement(WorkspaceShell, {
        topBar: createElement("div", null, "Launcher Slot"),
        leftPane: createElement("div", null, "Console Slot"),
        rightPane: createElement("div", null, "Graph Slot"),
      }),
    );

    expect(screen.getByText("Launcher Slot")).toBeDefined();
    expect(screen.getByText("Console Slot")).toBeDefined();
    expect(screen.getByText("Graph Slot")).toBeDefined();
  });
});
