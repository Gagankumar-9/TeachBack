import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { runNaiveApprentice } from "@/lib/ai/agents/naive-apprentice";
import { TeachRequestSchema } from "@/lib/ai/agents/naive-apprentice-schemas";
import { clearAllSessions, getActiveSession } from "@/lib/session-store";

interface MockTeachOptions {
  teachHandler?: (body: unknown) => Promise<Response>;
}

function setupMockFetch(options?: MockTeachOptions) {
  const capturedBodies: unknown[] = [];

  const mockFn = vi.fn<typeof fetch>(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (url.endsWith("/api/status")) {
      return new Response(
        JSON.stringify({
          status: "ok",
          aiMode: "deterministic",
          model: "gemini-2.5-flash",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    if (url.endsWith("/api/teach")) {
      const parsedBody: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : null;
      capturedBodies.push(parsedBody);

      if (options?.teachHandler) {
        return options.teachHandler(parsedBody);
      }

      const parsedRequest = TeachRequestSchema.safeParse(parsedBody);
      if (!parsedRequest.success) {
        return new Response(JSON.stringify({ error: "Invalid teach request." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const result = await runNaiveApprentice(parsedRequest.data);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unhandled URL" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  });

  vi.stubGlobal("fetch", mockFn);
  return { mockFn, capturedBodies };
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "");
  window.localStorage.clear();
  clearAllSessions();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.localStorage.clear();
});

describe("TeachingConsole & TaughtRulesLedger integration", () => {
  it("shows opening apprentice prompt, blank ledger empty state, and Judge Demo quick-fills on Recursion launch", async () => {
    setupMockFetch();

    const recursionScenario = DEMO_SCENARIOS.find(
      (s) => s.id === "recursion-base-cases",
    );
    expect(recursionScenario).toBeDefined();
    if (!recursionScenario) {
      return;
    }

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    expect(
      await screen.findByText(recursionScenario.initialApprenticePrompt),
    ).toBeDefined();

    const ledger = screen.getByTestId("taught-rules-ledger");
    expect(ledger.textContent).toContain("What Your Apprentice Currently Believes");
    expect(ledger.textContent).toContain("memory is currently blank");

    expect(
      screen.getByRole("button", { name: "Fill Flawed Explanation" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Fill Patch Explanation" }),
    ).toBeDefined();
  });

  it("fills flawed explanation, submits to /api/teach, updates ledger, graph, and localStorage", async () => {
    const { capturedBodies } = setupMockFetch();

    const recursionScenario = DEMO_SCENARIOS.find(
      (s) => s.id === "recursion-base-cases",
    );
    expect(recursionScenario).toBeDefined();
    if (!recursionScenario) {
      return;
    }

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    const textarea = (await screen.findByLabelText(
      "Teach Your Apprentice",
    )) as HTMLTextAreaElement;
    fireEvent.click(
      screen.getByRole("button", { name: "Fill Flawed Explanation" }),
    );
    expect(textarea.value).toBe(recursionScenario.sampleFlawedExplanation);

    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    await waitFor(() => {
      expect(capturedBodies).toHaveLength(1);
    });

    expect(TeachRequestSchema.safeParse(capturedBodies[0]).success).toBe(true);

    // Student & Apprentice turns rendered
    expect(
      await screen.findByText(recursionScenario.sampleFlawedExplanation),
    ).toBeDefined();
    expect(textarea.value).toBe("");

    // Taught-Rules Ledger shows the flawed rule
    const ledger = screen.getByTestId("taught-rules-ledger");
    expect(within(ledger).getByText("1 Flawed")).toBeDefined();
    expect(
      within(ledger).getByText(/naturally finish computing/i),
    ).toBeDefined();

    // React Flow graph node & counts updated live
    const baseNodeEl = screen.getByTestId("graph-node-base-case");
    expect(baseNodeEl.getAttribute("data-mastery")).toBe("flawed");
    expect(screen.getAllByText("1 Flawed").length).toBeGreaterThanOrEqual(2);

    // Persisted in localStorage
    const persisted = getActiveSession();
    expect(persisted?.taughtRules).toHaveLength(1);
    expect(persisted?.taughtRules[0]?.status).toBe("flawed");
    expect(persisted?.messages.length).toBe(3);
  });

  it("supports patch-focus flow, supersedes flawed rule, upgrades node to solid, filters ledger, and navigates to Exam", async () => {
    const { capturedBodies } = setupMockFetch();

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    // Turn 1: Flawed explanation
    await screen.findByLabelText("Teach Your Apprentice");
    fireEvent.click(
      screen.getByRole("button", { name: "Fill Flawed Explanation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    await waitFor(() => {
      expect(screen.getByTestId("graph-node-base-case").getAttribute("data-mastery")).toBe(
        "flawed",
      );
    });

    // Click node chip inside Taught-Rules Ledger -> opens NodeInspectorPanel
    const ledger = screen.getByTestId("taught-rules-ledger");
    fireEvent.click(
      within(ledger).getByRole("button", { name: "Base Case Condition" }),
    );

    const inspector = await screen.findByTestId("node-inspector-panel");
    fireEvent.click(
      within(inspector).getByRole("button", {
        name: /Focus Teaching on This Node/i,
      }),
    );

    // Patch-Target Focus Banner appears in TeachingConsole
    const patchBanner = await screen.findByTestId("patch-target-banner");
    expect(patchBanner.textContent).toContain(
      "Patching Prerequisite: Base Case Condition",
    );

    // Turn 2: Fill Patch Explanation and submit
    fireEvent.click(
      screen.getByRole("button", { name: "Fill Patch Explanation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    await waitFor(() => {
      expect(capturedBodies).toHaveLength(2);
    });

    const secondReq = capturedBodies[1] as { targetPatchNodeId?: string };
    expect(secondReq.targetPatchNodeId).toBe("base-case");

    // Node upgraded to solid & patch banner cleared
    await waitFor(() => {
      expect(
        screen.getByTestId("graph-node-base-case").getAttribute("data-mastery"),
      ).toBe("solid");
    });
    expect(screen.queryByTestId("patch-target-banner")).toBeNull();

    // Ledger now shows 1 Active and 1 Superseded rule
    expect(within(ledger).getByText("1 Active")).toBeDefined();
    expect(within(ledger).getByText("1 Superseded")).toBeDefined();

    // Filter Ledger to Superseded -> shows only superseded rule with line-through
    fireEvent.click(
      within(ledger).getByRole("button", { name: /Superseded \(1\)/i }),
    );
    const supersededItem = ledger.querySelector('[data-rule-status="superseded"]');
    expect(supersededItem).not.toBeNull();
    expect(ledger.querySelector('[data-rule-status="active"]')).toBeNull();

    // Filter Ledger to Active -> shows only active rule
    fireEvent.click(
      within(ledger).getByRole("button", { name: /Active \(1\)/i }),
    );
    expect(ledger.querySelector('[data-rule-status="active"]')).not.toBeNull();
    expect(ledger.querySelector('[data-rule-status="superseded"]')).toBeNull();

    // Exam Readiness Callout appears when readyForExamHint is true and navigates to Exam tab
    const examCallout = screen.getByTestId("exam-ready-callout");
    expect(examCallout.textContent).toContain(
      "Your apprentice is ready for a stress test",
    );
    fireEvent.click(
      within(examCallout).getByRole("button", {
        name: /Take Constrained Exam/i,
      }),
    );

    expect(await screen.findByText("Constrained Exam Probes (3)")).toBeDefined();
  });

  it("blocks <2-char submissions without fetch and preserves draft on HTTP 500 failure", async () => {
    const { mockFn } = setupMockFetch({
      teachHandler: async () =>
        new Response(JSON.stringify({ error: "Failed to process teaching turn." }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    const textarea = (await screen.findByLabelText(
      "Teach Your Apprentice",
    )) as HTMLTextAreaElement;

    // Validation: 1 char does not call /api/teach
    fireEvent.change(textarea, { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    const validationAlert = await screen.findByRole("alert");
    expect(validationAlert.textContent).toContain("at least 2 characters");
    expect(mockFn).toHaveBeenCalledTimes(1); // Only /api/status

    // HTTP 500 failure keeps draft intact and shows dismissible alert
    const draftMessage =
      "A base case returns directly without recursing so the stack can unwind.";
    fireEvent.change(textarea, { target: { value: draftMessage } });
    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    const serverAlert = await screen.findByRole("alert");
    expect(serverAlert.textContent).toContain("Failed to process teaching turn.");
    expect(textarea.value).toBe(draftMessage);

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss teaching error" }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
