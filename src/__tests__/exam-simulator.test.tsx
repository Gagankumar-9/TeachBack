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
import { createSessionFromScenario, DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { runExamSolver } from "@/lib/ai/agents/exam-solver";
import { ExamRequestSchema } from "@/lib/ai/agents/exam-solver-schemas";
import { runMisconceptionDiagnostician } from "@/lib/ai/agents/misconception-diagnostician";
import { DiagnoseRequestSchema } from "@/lib/ai/agents/misconception-diagnostician-schemas";
import { runNaiveApprentice } from "@/lib/ai/agents/naive-apprentice";
import { TeachRequestSchema } from "@/lib/ai/agents/naive-apprentice-schemas";
import { clearAllSessions, getActiveSession, saveSession } from "@/lib/session-store";
import type { ExamRun, TaughtRule } from "@/types";

interface MockPipelineOptions {
  examHandler?: (body: unknown) => Promise<Response>;
  diagnoseHandler?: (body: unknown) => Promise<Response>;
}

function setupMockPipeline(options?: MockPipelineOptions) {
  const callSequence: string[] = [];

  const mockFn = vi.fn<typeof fetch>(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const rawBody: unknown =
      typeof init?.body === "string" ? JSON.parse(init.body) : null;

    if (url.endsWith("/api/status")) {
      callSequence.push("status");
      return new Response(
        JSON.stringify({
          status: "ok",
          aiMode: "deterministic",
          model: "gemini-2.5-flash",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.endsWith("/api/teach")) {
      callSequence.push("teach");
      const parsedReq = TeachRequestSchema.parse(rawBody);
      const res = await runNaiveApprentice(parsedReq);
      return new Response(JSON.stringify(res), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/api/exam")) {
      callSequence.push("exam");
      if (options?.examHandler) {
        return options.examHandler(rawBody);
      }
      const parsedReq = ExamRequestSchema.parse(rawBody);
      const res = await runExamSolver(parsedReq);
      return new Response(JSON.stringify(res), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/api/diagnose")) {
      callSequence.push("diagnose");
      if (options?.diagnoseHandler) {
        return options.diagnoseHandler(rawBody);
      }
      const parsedReq = DiagnoseRequestSchema.parse(rawBody);
      const res = await runMisconceptionDiagnostician(parsedReq);
      return new Response(JSON.stringify(res), {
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
  return { mockFn, callSequence };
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

describe("ConstrainedExamSimulator integration", () => {
  it("renders Epistemic Isolation scope, all 3 questions, and blank-memory notice before teaching", async () => {
    setupMockPipeline();

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));

    expect(
      await screen.findByText(
        /Apprentice Memory Scope: 0 usable rules \(0 active, 0 flawed\)/i,
      ),
    ).toBeDefined();
    expect(
      screen.getByText(/Your apprentice currently has blank memory/i),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: "Run Constrained Exam (Attempt #1)",
      }),
    ).toBeDefined();

    expect(screen.getByText(/Q1 · Conceptual/i)).toBeDefined();
    expect(screen.getByText(/Q2 · Edge Case/i)).toBeDefined();
    expect(screen.getByText(/Q3 · Transfer/i)).toBeDefined();
  });

  it("chains POST /api/exam -> POST /api/diagnose, displays reasoning & cited rules, updates graph & Autopsy badge, and opens Autopsy tab", async () => {
    const { callSequence } = setupMockPipeline();

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    // Teach flawed explanation first
    fireEvent.click(
      screen.getByRole("button", { name: "Fill Flawed Explanation" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Teach Apprentice" }));

    await waitFor(() => {
      expect(callSequence).toContain("teach");
    });

    // Switch to Exam tab and run Attempt #1
    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));
    expect(
      await screen.findByText(/1 usable rules \(0 active, 1 flawed\)/i),
    ).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Constrained Exam (Attempt #1)",
      }),
    );

    const callout = await screen.findByTestId("exam-next-step-callout");
    expect(callout.textContent).toContain("Misconception Autopsy Ready");
    expect(callSequence.slice(-2)).toEqual(["exam", "diagnose"]);

    // Verify reasoning, cited rules, and failure diagnosis render on card
    const scenario = DEMO_SCENARIOS[0];
    expect(scenario).toBeDefined();
    if (!scenario) {
      return;
    }
    const q2Id = scenario.examQuestions[1]?.id ?? "rec-q-edge";
    const q2Card = screen.getByTestId(`exam-question-${q2Id}`);
    expect(within(q2Card).getByText("Failed")).toBeDefined();
    expect(within(q2Card).getByText("Apprentice Answer")).toBeDefined();
    expect(within(q2Card).getByText("Step-by-Step Reasoning")).toBeDefined();
    expect(within(q2Card).getByText("Cited Taught Rules")).toBeDefined();
    expect(within(q2Card).getByText("Failure Diagnosis")).toBeDefined();
    expect(within(q2Card).getByText("Flawed")).toBeDefined();

    // Live graph and Autopsy tab badge updated + localStorage persisted
    expect(
      screen.getByTestId("graph-node-base-case").getAttribute("data-mastery"),
    ).toBe("flawed");
    const autopsyTab = screen.getByRole("tab", { name: /Autopsy/i });
    expect(autopsyTab.textContent).toContain("3");

    const persisted = getActiveSession();
    expect(persisted?.examRuns).toHaveLength(1);
    expect(persisted?.misconceptions.length).toBeGreaterThan(0);

    // Navigate to Autopsy tab via callout button
    fireEvent.click(
      within(callout).getByRole("button", { name: /Open Misconception Autopsy/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Misconception Autopsy" }),
    ).toBeDefined();
  });

  it("supports Attempt #2 post-patch 100% pass with +67% delta, toggling attempts, and Dashboard navigation", async () => {
    const baseSession = createSessionFromScenario("recursion-base-cases");
    expect(baseSession).not.toBeNull();
    if (!baseSession) {
      return;
    }

    const [q1, q2, q3] = baseSession.examQuestions;
    if (!q1 || !q2 || !q3) {
      throw new Error("Expected 3 demo questions.");
    }

    const activeRule: TaughtRule = {
      id: "rule-active-patch",
      ruleText:
        "An explicit base case stops recursion and converging inputs unwind the call stack cleanly.",
      sourceQuote: "explicit base case stops recursion",
      nodeIds: [
        "call-stack",
        "self-reference",
        "base-case",
        "state-convergence",
        "stack-unwinding",
        "overflow-boundary",
      ],
      status: "active",
      createdAt: "2026-12-26T12:00:00.000Z",
    };

    const attempt1Run: ExamRun = {
      id: "exam-run-1",
      attemptNumber: 1,
      timestamp: "2026-12-26T12:05:00.000Z",
      items: [
        {
          questionId: q1.id,
          apprenticeAnswer: q1.expectedPrinciple,
          reasoningSteps: ["Traced call stack."],
          citedRuleIds: ["rule-active-patch"],
          passed: true,
          failureReason: null,
        },
        {
          questionId: q2.id,
          apprenticeAnswer: "Recurses forever on negative inputs.",
          reasoningSteps: ["No negative guard."],
          citedRuleIds: [],
          passed: false,
          failureReason: "Missing negative domain boundary.",
        },
        {
          questionId: q3.id,
          apprenticeAnswer: "Tree traversal did not terminate.",
          reasoningSteps: ["Missing null check."],
          citedRuleIds: [],
          passed: false,
          failureReason: "Missing null leaf base case.",
        },
      ],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };

    saveSession({
      ...baseSession,
      graph: {
        ...baseSession.graph,
        nodes: baseSession.graph.nodes.map((node) => ({
          ...node,
          mastery: "solid",
          evidenceQuotes: ["explicit base case stops recursion"],
        })),
      },
      taughtRules: [activeRule],
      examRuns: [attempt1Run],
    });

    setupMockPipeline();

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));

    // Re-test button for Attempt #2
    const retestBtn = await screen.findByRole("button", {
      name: "Re-Test Apprentice (Attempt #2)",
    });
    fireEvent.click(retestBtn);

    const callout = await screen.findByTestId("exam-next-step-callout");
    expect(callout.textContent).toContain(
      "Apprentice Passed 100% — Mental Model Verified",
    );

    const deltaBadge = screen.getByTestId("exam-mastery-delta");
    expect(deltaBadge.textContent).toContain("+67%");

    // Toggle back to Attempt #1 and inspect its 33% result
    fireEvent.click(
      screen.getByRole("button", { name: "Attempt #1 · 33%" }),
    );
    expect(screen.getByText("1/3 Passed · 33%")).toBeDefined();

    // Toggle back to Attempt #2
    fireEvent.click(
      screen.getByRole("button", { name: "Attempt #2 · 100%" }),
    );
    expect(screen.getByText("3/3 Passed · 100%")).toBeDefined();

    // Navigate to Dashboard via CTA
    fireEvent.click(
      within(callout).getByRole("button", { name: /View Mastery Dashboard/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Mastery Metrics Snapshot" }),
    ).toBeDefined();
  });

  it("preserves ExamRun and allows Retry Autopsy Diagnosis when Step 2 (/api/diagnose) fails", async () => {
    let diagCalls = 0;

    setupMockPipeline({
      diagnoseHandler: async (rawBody) => {
        diagCalls += 1;
        if (diagCalls === 1) {
          return new Response(
            JSON.stringify({ error: "Diagnose service temporarily unavailable." }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
        const parsedReq = DiagnoseRequestSchema.parse(rawBody);
        const res = await runMisconceptionDiagnostician(parsedReq);
        return new Response(JSON.stringify(res), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );
    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Constrained Exam (Attempt #1)",
      }),
    );

    const retryAlert = await screen.findByRole("alert");
    expect(retryAlert.textContent).toContain("Attempt #1 saved");
    expect(retryAlert.textContent).toContain(
      "Diagnose service temporarily unavailable.",
    );

    // Exam run is already persisted and rendered
    expect(getActiveSession()?.examRuns).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Attempt #1 · 0%" }),
    ).toBeDefined();

    // Retry diagnosis succeeds without re-running /api/exam
    fireEvent.click(
      screen.getByRole("button", { name: "Retry Autopsy Diagnosis" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(diagCalls).toBe(2);
    expect(getActiveSession()?.misconceptions.length).toBe(3);
  });

  it("shows dismissible alert on /api/exam HTTP 500 without mutating examRuns and selects node when clicking target chip", async () => {
    setupMockPipeline({
      examHandler: async () =>
        new Response(
          JSON.stringify({ error: "Failed to run constrained apprentice exam." }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );
    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Constrained Exam (Attempt #1)",
      }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Failed to run constrained apprentice exam.",
    );
    expect(getActiveSession()?.examRuns).toEqual([]);

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss exam error" }),
    );
    expect(screen.queryByRole("alert")).toBeNull();

    // Clicking target node chip selects that node in NodeInspectorPanel
    const q1Card = screen.getByTestId("exam-question-rec-q-conceptual");
    fireEvent.click(
      within(q1Card).getByRole("button", { name: "Function Call Stack" }),
    );

    const inspector = await screen.findByTestId("node-inspector-panel");
    expect(
      within(inspector).getByRole("heading", { name: "Function Call Stack" }),
    ).toBeDefined();
  });
});
