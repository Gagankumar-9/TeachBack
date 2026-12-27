// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as diagnosePost } from "@/app/api/diagnose/route";
import { POST as examPost } from "@/app/api/exam/route";
import { GET as statusGet } from "@/app/api/status/route";
import { POST as teachPost } from "@/app/api/teach/route";
import { TeachBackProvider } from "@/components/workspace/TeachBackProvider";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { createSessionFromScenario } from "@/data/demo-scenarios";
import { clearAllSessions, getActiveSession, saveSession } from "@/lib/session-store";

function routeUrlPath(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.pathname;
  }
  return input.url;
}

function createPostNextRequest(path: string, body: string): NextRequest {
  return new NextRequest(new URL(path, "http://localhost"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

function installLiveRouteFetchMock(): void {
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const path = routeUrlPath(input);
      const body = typeof init?.body === "string" ? init.body : "{}";

      if (path.endsWith("/api/status")) {
        return statusGet();
      }
      if (path.endsWith("/api/teach")) {
        return teachPost(createPostNextRequest("/api/teach", body));
      }
      if (path.endsWith("/api/exam")) {
        return examPost(createPostNextRequest("/api/exam", body));
      }
      if (path.endsWith("/api/diagnose")) {
        return diagnosePost(createPostNextRequest("/api/diagnose", body));
      }

      throw new Error(`Unexpected fetch path in test: ${path}`);
    },
  );
}

async function renderWorkspaceWithSession(): Promise<void> {
  await act(async () => {
    render(
      <TeachBackProvider>
        <TeachBackWorkspace />
      </TeachBackProvider>,
    );
  });
}

describe("MisconceptionAutopsyPanel & Patch-to-Mastery Loop (Prompt 13)", () => {
  beforeEach(() => {
    clearAllSessions();
    vi.stubEnv("GEMINI_API_KEY", "");
    installLiveRouteFetchMock();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    clearAllSessions();
  });

  it("renders pre-exam empty state and navigates to Exam tab via CTA", async () => {
    await renderWorkspaceWithSession();

    const demoButton = await screen.findByRole("button", {
      name: /^Start Recursion & Base Cases$/i,
    });
    fireEvent.click(demoButton);

    const autopsyTab = await screen.findByRole("tab", { name: /Autopsy/i });
    fireEvent.click(autopsyTab);

    expect(
      await screen.findByRole("heading", { name: "Misconception Autopsy" }),
    ).toBeDefined();
    expect(screen.getByText("No Exam Autopsy Recorded Yet")).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: /Run Constrained Exam/i }),
    );

    const examTab = screen.getByRole("tab", { name: /Exam/i });
    expect(examTab.getAttribute("aria-selected")).toBe("true");
    expect(
      screen.getByRole("button", { name: /Run Constrained Exam \(Attempt #1\)/i }),
    ).toBeDefined();
  });

  it("renders clean-pass empty state when exam runs passed with zero misconceptions", async () => {
    const session = createSessionFromScenario("recursion-base-cases");
    if (!session) {
      throw new Error("Expected recursion scenario to exist");
    }

    saveSession({
      ...session,
      examRuns: [
        {
          id: "run-clean-1",
          attemptNumber: 1,
          timestamp: new Date().toISOString(),
          items: session.examQuestions.map((question) => ({
            questionId: question.id,
            apprenticeAnswer: "Verified answer grounded in taught rules.",
            reasoningSteps: ["Retrieved active rule.", "Derived answer cleanly."],
            citedRuleIds: ["rule-1"],
            passed: true,
            failureReason: null,
          })),
          passedCount: 3,
          totalCount: 3,
          scorePercent: 100,
        },
      ],
      misconceptions: [],
    });

    await renderWorkspaceWithSession();

    fireEvent.click(await screen.findByRole("tab", { name: /Autopsy/i }));

    expect(
      await screen.findByText(
        "Zero Misconceptions Detected — Apprentice Passed Cleanly",
      ),
    ).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: /View Mastery Dashboard/i }),
    );
    expect(
      screen.getByRole("tab", { name: /Dashboard/i }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("filters active vs resolved diffs, renders taxonomy metadata & quotes, and inspects broken node on graph", async () => {
    const session = createSessionFromScenario("recursion-base-cases");
    if (!session) {
      throw new Error("Expected recursion scenario to exist");
    }

    const updatedNodes = session.graph.nodes.map((node) =>
      node.id === "base-case"
        ? { ...node, mastery: "flawed" as const }
        : node.id === "self-reference"
          ? { ...node, mastery: "solid" as const }
          : node,
    );

    saveSession({
      ...session,
      graph: { ...session.graph, nodes: updatedNodes },
      examRuns: [
        {
          id: "run-mixed-1",
          attemptNumber: 1,
          timestamp: new Date().toISOString(),
          items: session.examQuestions.map((question, idx) => ({
            questionId: question.id,
            apprenticeAnswer:
              idx === 0 ? "Verified conceptual trace." : "Broke on negative input.",
            reasoningSteps: ["Applied current rules."],
            citedRuleIds: ["rule-a"],
            passed: idx === 0,
            failureReason:
              idx === 0 ? null : "Missing negative-input base case guard.",
          })),
          passedCount: 1,
          totalCount: 3,
          scorePercent: 33,
        },
      ],
      misconceptions: [
        {
          id: "diff-active-1",
          questionId: "rec-q-edge",
          brokenNodeId: "base-case",
          category: "boundary_blindness",
          studentQuote: "It naturally shrinks until JavaScript finishes.",
          apprenticeFlawedLogic:
            "Apprentice assumed n - 1 terminates at 0 without guarding n <= 0.",
          correctMentalModel:
            "Must define an explicit base case such as if (n <= 0) return 1.",
          targetedPatchPrompt:
            "Teach how an explicit base case handles zero and negative inputs.",
          resolved: false,
        },
        {
          id: "diff-resolved-2",
          questionId: "rec-q-conceptual",
          brokenNodeId: "self-reference",
          category: "causal_reversal",
          studentQuote: "Results return before recursive frames push.",
          apprenticeFlawedLogic: "Inverted call push and unwind sequence.",
          correctMentalModel:
            "Frames push until the base case returns, then unwind in LIFO order.",
          targetedPatchPrompt: "Clarify call stack push vs unwind order.",
          resolved: true,
        },
      ],
    });

    await renderWorkspaceWithSession();

    fireEvent.click(await screen.findByRole("tab", { name: /Autopsy/i }));

    // Defaults to Active filter when unresolved misconceptions exist
    const activeFilterBtn = await screen.findByRole("button", {
      name: /Active/i,
    });
    expect(activeFilterBtn.getAttribute("aria-pressed")).toBe("true");

    const activeCard = screen.getByTestId("autopsy-card-diff-active-1");
    expect(activeCard.getAttribute("data-resolved")).toBe("false");
    expect(within(activeCard).getByText("Boundary Blindness")).toBeDefined();
    expect(
      within(activeCard).getByText(/It naturally shrinks until JavaScript finishes/),
    ).toBeDefined();
    expect(
      within(activeCard).getByText(
        "Apprentice assumed n - 1 terminates at 0 without guarding n <= 0.",
      ),
    ).toBeDefined();
    expect(
      within(activeCard).getByText(
        "Must define an explicit base case such as if (n <= 0) return 1.",
      ),
    ).toBeDefined();
    expect(
      within(activeCard).getByText(
        "Teach how an explicit base case handles zero and negative inputs.",
      ),
    ).toBeDefined();
    expect(screen.queryByTestId("autopsy-card-diff-resolved-2")).toBeNull();

    // Inspect on Graph opens NodeInspectorPanel for brokenNodeId ("Base Case Condition")
    fireEvent.click(
      within(activeCard).getByRole("button", { name: /Inspect on Graph/i }),
    );
    const inspector = await screen.findByTestId("node-inspector-panel");
    expect(within(inspector).getByText("Base Case Condition")).toBeDefined();

    // Filter -> Resolved
    fireEvent.click(screen.getByRole("button", { name: /Resolved/i }));
    const resolvedCard = await screen.findByTestId(
      "autopsy-card-diff-resolved-2",
    );
    expect(resolvedCard.getAttribute("data-resolved")).toBe("true");
    expect(within(resolvedCard).getByText("Causal Reversal")).toBeDefined();
    expect(
      within(resolvedCard).getByText(/Patched & Verified on Re-Test/i),
    ).toBeDefined();
    expect(screen.queryByTestId("autopsy-card-diff-active-1")).toBeNull();

    // Filter -> All
    fireEvent.click(screen.getByRole("button", { name: /^All/i }));
    expect(screen.getByTestId("autopsy-card-diff-active-1")).toBeDefined();
    expect(screen.getByTestId("autopsy-card-diff-resolved-2")).toBeDefined();
  });

  it("completes full circular Autopsy -> Patch This Gap -> Teach Patch -> Re-Test -> Resolved flow", async () => {
    await renderWorkspaceWithSession();

    // Step 1: Launch Recursion demo & teach flawed explanation
    fireEvent.click(
      await screen.findByRole("button", {
        name: /^Start Recursion & Base Cases$/i,
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /Fill Flawed Explanation/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Teach Apprentice/i }));

    await within(screen.getByTestId("taught-rules-ledger")).findByText(
      "1 Flawed",
    );

    // Step 2: Run Attempt #1 Constrained Exam -> fails and generates misconceptions
    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Run Constrained Exam \(Attempt #1\)/i,
      }),
    );

    const autopsyCallout = await screen.findByTestId("exam-next-step-callout");
    expect(autopsyCallout.textContent).toContain("Misconception Autopsy Ready");
    fireEvent.click(
      within(autopsyCallout).getByRole("button", {
        name: /Open Misconception Autopsy/i,
      }),
    );

    // Step 3: Click "Patch This Gap" -> jumps to Teach with Focus Banner + Node Inspector open
    const patchButtons = await screen.findAllByRole("button", {
      name: /Patch This Gap/i,
    });
    expect(patchButtons.length).toBeGreaterThan(0);
    const firstPatchButton = patchButtons[0];
    if (!firstPatchButton) {
      throw new Error("Expected at least one Patch This Gap button");
    }
    fireEvent.click(firstPatchButton);

    expect(
      screen.getByRole("tab", { name: /^Teach/i }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      await screen.findByText(/Patching Prerequisite:/i),
    ).toBeDefined();
    expect(await screen.findByTestId("node-inspector-panel")).toBeDefined();

    // Submit crisp patch explanation -> renders "Patch Recorded — Re-Test Your Apprentice"
    fireEvent.click(
      screen.getByRole("button", { name: /Fill Patch Explanation/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Teach Apprentice/i }));

    const patchRecordedCallout = await screen.findByTestId(
      "patch-recorded-callout",
    );
    expect(patchRecordedCallout.textContent).toContain(
      "Patch Recorded — Re-Test Your Apprentice",
    );

    // Click "Re-Test Apprentice Now" -> switches back to Exam tab
    fireEvent.click(
      within(patchRecordedCallout).getByRole("button", {
        name: /Re-Test Apprentice Now/i,
      }),
    );
    expect(
      screen.getByRole("tab", { name: /Exam/i }).getAttribute("aria-selected"),
    ).toBe("true");

    // Step 4: Run Re-Test Attempt #2 -> 100% Pass -> resolves all misconceptions
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Re-Test Apprentice \(Attempt #2\)/i,
      }),
    );

    const passedCallout = await screen.findByText(
      /Apprentice Passed 100% — Mental Model Verified/i,
    );
    expect(passedCallout).toBeDefined();

    const persisted = getActiveSession();
    expect(persisted?.examRuns).toHaveLength(2);
    expect(persisted?.examRuns[1]?.scorePercent).toBe(100);
    expect(persisted?.misconceptions.length).toBeGreaterThan(0);
    expect(persisted?.misconceptions.every((m) => m.resolved)).toBe(true);
    expect(persisted?.metrics.masteryDeltaPercent).toBeGreaterThan(0);

    // Return to Autopsy tab -> verifies Unresolved: 0 and celebratory banner + resolved cards
    fireEvent.click(screen.getByRole("tab", { name: /Autopsy/i }));
    expect(
      await screen.findByTestId("all-misconceptions-resolved-banner"),
    ).toBeDefined();
    expect(
      screen.getByText("All Diagnosed Misconceptions Patched & Verified"),
    ).toBeDefined();
    expect(
      screen.getAllByText(/Patched & Verified on Re-Test/i).length,
    ).toBeGreaterThan(0);
  });
});
