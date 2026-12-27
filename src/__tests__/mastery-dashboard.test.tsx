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
import { TeachBackProvider } from "@/components/workspace/TeachBackProvider";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { createSessionFromScenario } from "@/data/demo-scenarios";
import { clearAllSessions, saveSession } from "@/lib/session-store";
import {
  buildSafeExportFilename,
  buildSessionAuditJson,
  buildSessionAuditMarkdown,
  computeSessionAnalytics,
  type SessionAuditSnapshot,
} from "@/lib/session-report";
import type { ExamRun, MisconceptionDiff, TaughtRule, TeachBackSession } from "@/types";

function installStatusFetchMock(): void {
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
      throw new Error(`Unexpected fetch path in test: ${path}`);
    },
  );
}

function createRecoveredSessionFixture(): TeachBackSession {
  const base = createSessionFromScenario("recursion-base-cases");
  if (!base) {
    throw new Error("Expected recursion-base-cases scenario to exist");
  }

  const q0 = base.examQuestions[0];
  const q1 = base.examQuestions[1];
  const q2 = base.examQuestions[2];
  if (!q0 || !q1 || !q2) {
    throw new Error("Expected 3 exam questions on recursion scenario");
  }

  const ruleFlawed: TaughtRule = {
    id: "rule-1-flawed",
    ruleText: "Recursion stops automatically without a base case.",
    sourceQuote: "It naturally shrinks until JavaScript finishes.",
    nodeIds: ["base-case"],
    status: "superseded",
    createdAt: "2026-12-26T12:00:00.000Z",
  };

  const ruleActive: TaughtRule = {
    id: "rule-2-active",
    ruleText:
      "Always define an explicit base case and strictly advance state toward it.",
    sourceQuote: "First define if (n <= 0) return 1 and shrink n toward it.",
    nodeIds: ["base-case", "state-convergence", "overflow-boundary"],
    status: "active",
    createdAt: "2026-12-26T12:05:00.000Z",
  };

  const run1: ExamRun = {
    id: "exam-run-1",
    attemptNumber: 1,
    timestamp: "2026-12-26T12:02:00.000Z",
    items: [
      {
        questionId: q0.id,
        apprenticeAnswer: q0.expectedPrinciple,
        reasoningSteps: ["Traced call stack."],
        citedRuleIds: [ruleFlawed.id],
        passed: true,
        failureReason: null,
      },
      {
        questionId: q1.id,
        apprenticeAnswer: "Recurses forever on negative inputs.",
        reasoningSteps: ["No negative boundary guard."],
        citedRuleIds: [ruleFlawed.id],
        passed: false,
        failureReason: "Missing negative boundary check.",
      },
      {
        questionId: q2.id,
        apprenticeAnswer: "Null check missing on tree traversal.",
        reasoningSteps: ["Missing null base case."],
        citedRuleIds: [ruleFlawed.id],
        passed: false,
        failureReason: "Missing leaf base case.",
      },
    ],
    passedCount: 1,
    totalCount: 3,
    scorePercent: 33,
  };

  const run2: ExamRun = {
    id: "exam-run-2",
    attemptNumber: 2,
    timestamp: "2026-12-26T12:06:00.000Z",
    items: [q0, q1, q2].map((q) => ({
      questionId: q.id,
      apprenticeAnswer: q.expectedPrinciple,
      reasoningSteps: ["Applied explicit base case and convergence rules."],
      citedRuleIds: [ruleActive.id],
      passed: true,
      failureReason: null,
    })),
    passedCount: 3,
    totalCount: 3,
    scorePercent: 100,
  };

  const resolvedDiff: MisconceptionDiff = {
    id: "misc-boundary-1",
    questionId: q1.id,
    brokenNodeId: "base-case",
    category: "boundary_blindness",
    studentQuote: "It naturally shrinks until JavaScript finishes.",
    apprenticeFlawedLogic:
      "Assumed n - 1 reaches termination even when n <= 0.",
    correctMentalModel:
      "Must define an explicit non-recursive guard such as if (n <= 0) return 1.",
    targetedPatchPrompt: "Clarify how base cases guard zero and negative inputs.",
    resolved: true,
  };

  return {
    ...base,
    graph: {
      ...base.graph,
      nodes: base.graph.nodes.map((node) => ({
        ...node,
        mastery: "solid",
        evidenceQuotes: ["explicit base case returns without recursing"],
      })),
    },
    taughtRules: [ruleFlawed, ruleActive],
    examRuns: [run1, run2],
    misconceptions: [resolvedDiff],
  };
}

function createIllusionWarningSessionFixture(): TeachBackSession {
  const base = createSessionFromScenario("newtons-third-law");
  if (!base) {
    throw new Error("Expected newtons-third-law scenario to exist");
  }

  const q0 = base.examQuestions[0];
  const q1 = base.examQuestions[1];
  const q2 = base.examQuestions[2];
  if (!q0 || !q1 || !q2) {
    throw new Error("Expected 3 exam questions");
  }

  const luckyRun: ExamRun = {
    id: "exam-lucky-1",
    attemptNumber: 1,
    timestamp: "2026-12-26T12:10:00.000Z",
    items: [q0, q1, q2].map((q) => ({
      questionId: q.id,
      apprenticeAnswer: q.expectedPrinciple,
      reasoningSteps: ["Memorized answer without full DAG depth."],
      citedRuleIds: [],
      passed: true,
      failureReason: null,
    })),
    passedCount: 3,
    totalCount: 3,
    scorePercent: 100,
  };

  const openMisconception: MisconceptionDiff = {
    id: "misc-causal-1",
    questionId: q0.id,
    brokenNodeId: base.graph.nodes[0]?.id ?? "force-interaction",
    category: "causal_reversal",
    studentQuote: "Equal and opposite forces cancel unless mass differs.",
    apprenticeFlawedLogic: "Canceled forces acting on two distinct bodies.",
    correctMentalModel:
      "Action and reaction forces always act on two distinct objects.",
    targetedPatchPrompt: "Distinguish action-reaction pairs from net force.",
    resolved: false,
  };

  return {
    ...base,
    graph: {
      ...base.graph,
      nodes: base.graph.nodes.map((node, index) => ({
        ...node,
        mastery: index === 0 ? "flawed" : index === 1 ? "solid" : "shaky",
      })),
    },
    examRuns: [luckyRun],
    misconceptions: [openMisconception],
  };
}

async function renderWorkspace(): Promise<void> {
  await act(async () => {
    render(
      <TeachBackProvider>
        <TeachBackWorkspace />
      </TeachBackProvider>,
    );
  });
}

describe("session-report analytics & export builders (Prompt 14)", () => {
  it("builds safe filenames for punctuation-heavy, long, and empty topics", () => {
    expect(buildSafeExportFilename("Newton's 3rd Law & Motion!", "md")).toBe(
      "teachback-newtons-3rd-law-motion-audit.md",
    );
    expect(buildSafeExportFilename("Recursion & Base Cases", "json")).toBe(
      "teachback-recursion-base-cases-audit.json",
    );
    expect(buildSafeExportFilename("!!! --- !!!", "md")).toBe(
      "teachback-session-audit.md",
    );

    const longFilename = buildSafeExportFilename(
      "Super Long Topic Name Explaining Distributed Consensus Raft Algorithm In Depth",
      "json",
    );
    expect(longFilename.startsWith("teachback-")).toBe(true);
    expect(longFilename.endsWith("-audit.json")).toBe(true);
    const slugPart = longFilename
      .replace(/^teachback-/, "")
      .replace(/-audit\.json$/, "");
    expect(slugPart.length).toBeLessThanOrEqual(48);
  });

  it("detects illusion_warning when surface accuracy outpaces true understanding by >= 15 pts and verified after recovery", () => {
    const illusionSession = createIllusionWarningSessionFixture();
    const illusionAnalytics = computeSessionAnalytics(illusionSession);

    expect(illusionAnalytics.metrics.surfaceAccuracyPercent).toBe(100);
    expect(illusionAnalytics.metrics.trueUnderstandingPercent).toBeLessThan(85);
    expect(illusionAnalytics.illusionGapPoints).toBeGreaterThanOrEqual(15);
    expect(illusionAnalytics.alignmentStatus).toBe("illusion_warning");

    const recoveredSession = createRecoveredSessionFixture();
    const recoveredAnalytics = computeSessionAnalytics(recoveredSession);

    expect(recoveredAnalytics.metrics.surfaceAccuracyPercent).toBe(100);
    expect(recoveredAnalytics.metrics.trueUnderstandingPercent).toBe(100);
    expect(recoveredAnalytics.metrics.masteryDeltaPercent).toBe(67);
    expect(recoveredAnalytics.illusionGapPoints).toBe(0);
    expect(recoveredAnalytics.alignmentStatus).toBe("verified");
    expect(recoveredAnalytics.attemptProgression).toHaveLength(2);
    expect(recoveredAnalytics.attemptProgression[0]?.deltaFromPrevious).toBeNull();
    expect(recoveredAnalytics.attemptProgression[1]?.deltaFromPrevious).toBe(67);
    expect(recoveredAnalytics.ruleLifecycle).toEqual({
      active: 1,
      flawed: 0,
      superseded: 1,
      total: 2,
    });
    expect(recoveredAnalytics.taxonomyBreakdown).toEqual([
      {
        category: "boundary_blindness",
        label: "Boundary Blindness",
        total: 1,
        resolved: 1,
        unresolved: 0,
      },
    ]);
  });

  it("generates complete Markdown and schemaVersion 1.0 JSON audit reports", () => {
    const recoveredSession = createRecoveredSessionFixture();
    const markdown = buildSessionAuditMarkdown(recoveredSession);

    expect(markdown).toContain(
      "# TeachBack Mastery Audit Report — Recursion & Base Cases",
    );
    expect(markdown).toContain("## Executive Evaluation Metrics");
    expect(markdown).toContain("**True Understanding:** 100%");
    expect(markdown).toContain("**Surface Accuracy:** 100%");
    expect(markdown).toContain("**Mastery Delta:** +67%");
    expect(markdown).toContain("## Prerequisite Knowledge Graph Mastery");
    expect(markdown).toContain("## Constrained Exam Progression");
    expect(markdown).toContain("| Attempt #1 | 33% | 1 / 3 | Baseline |");
    expect(markdown).toContain("| Attempt #2 | 100% | 3 / 3 | +67% |");
    expect(markdown).toContain("## Misconception Autopsy Ledger");
    expect(markdown).toContain("Boundary Blindness");
    expect(markdown).toContain("## Apprentice Taught Rules Ledger");

    const jsonText = buildSessionAuditJson(recoveredSession);
    const parsed = JSON.parse(jsonText) as SessionAuditSnapshot;
    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.session.id).toBe(recoveredSession.id);
    expect(parsed.analytics.metrics.masteryDeltaPercent).toBe(67);
    expect(parsed.analytics.alignmentStatus).toBe("verified");
  });
});

describe("MasteryDashboard integration inside TeachBackWorkspace (Prompt 14)", () => {
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    clearAllSessions();
    vi.stubEnv("GEMINI_API_KEY", "");
    installStatusFetchMock();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: originalCreateObjectUrl,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: originalRevokeObjectUrl,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: originalClipboard,
    });
    clearAllSessions();
  });

  it("renders truthful pre-exam state and switches to Exam tab via CTA", async () => {
    await renderWorkspace();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /^Start Recursion & Base Cases$/i,
      }),
    );

    fireEvent.click(await screen.findByRole("tab", { name: /Dashboard/i }));

    expect(
      await screen.findByRole("heading", { name: "Mastery Metrics Snapshot" }),
    ).toBeDefined();
    expect(screen.getByTestId("kpi-true-understanding").textContent).toContain(
      "0%",
    );
    expect(screen.getByTestId("kpi-surface-accuracy").textContent).toContain(
      "No Exam Yet",
    );
    expect(screen.getByTestId("kpi-verification-alignment").textContent).toContain(
      "Diagnosis In Progress",
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Run First Constrained Exam/i }),
    );
    expect(
      screen.getByRole("tab", { name: /Exam/i }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("renders recovery KPIs, dual progress bars, taxonomy resolution, and selects node on graph", async () => {
    const recoveredSession = createRecoveredSessionFixture();
    saveSession(recoveredSession);

    await renderWorkspace();

    fireEvent.click(await screen.findByRole("tab", { name: /Dashboard/i }));

    expect(
      await screen.findByRole("heading", { name: "Mastery Metrics Snapshot" }),
    ).toBeDefined();
    expect(screen.getByTestId("kpi-mastery-delta").textContent).toContain("+67%");
    expect(screen.getByTestId("kpi-verification-alignment").textContent).toContain(
      "Mental Model Verified",
    );

    expect(screen.getByRole("progressbar", { name: "Surface Accuracy" })).toBeDefined();
    expect(
      screen.getByRole("progressbar", { name: "True Understanding" }),
    ).toBeDefined();

    expect(screen.getByTestId("attempt-bar-1").textContent).toContain("33%");
    expect(screen.getByTestId("attempt-bar-2").textContent).toContain("+67%");
    expect(screen.getByText("Boundary Blindness")).toBeDefined();
    expect(screen.getByText("Resolved: 1")).toBeDefined();

    // Clicking a node chip inside Dashboard opens NodeInspectorPanel on the right pane
    const dashboardPanel = screen.getByRole("tabpanel", {
      name: "Mastery Dashboard",
    });
    fireEvent.click(
      within(dashboardPanel).getByRole("button", {
        name: /Base Case Condition/i,
      }),
    );
    const inspector = await screen.findByTestId("node-inspector-panel");
    expect(within(inspector).getByText("Base Case Condition")).toBeDefined();
  });

  it("renders Illusion of Competence warning and quick Patch action on flawed node", async () => {
    const illusionSession = createIllusionWarningSessionFixture();
    saveSession(illusionSession);

    await renderWorkspace();
    fireEvent.click(await screen.findByRole("tab", { name: /Dashboard/i }));

    const alignmentCard = await screen.findByTestId(
      "kpi-verification-alignment",
    );
    expect(alignmentCard.textContent).toContain("Illusion of Competence");

    const dashboardPanel = screen.getByRole("tabpanel", {
      name: "Mastery Dashboard",
    });
    const firstNode = illusionSession.graph.nodes[0];
    if (!firstNode) {
      throw new Error("Expected at least one node");
    }

    fireEvent.click(
      within(dashboardPanel).getByRole("button", {
        name: new RegExp(`^Patch ${firstNode.label}$`, "i"),
      }),
    );

    expect(
      screen.getByRole("tab", { name: /^Teach/i }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(await screen.findByTestId("node-inspector-panel")).toBeDefined();
  });

  it("downloads Markdown & JSON Blob reports safely and copies Markdown to clipboard with status feedback", async () => {
    const recoveredSession = createRecoveredSessionFixture();
    saveSession(recoveredSession);

    const capturedBlobs: Blob[] = [];
    const capturedFilenames: string[] = [];

    const createObjectUrlSpy = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return `blob:mock-${capturedBlobs.length}`;
    });
    const revokeObjectUrlSpy = vi.fn();

    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });

    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      capturedFilenames.push(this.download);
    });

    const clipboardWriteSpy = vi.fn<(data: string) => Promise<void>>(
      async () => undefined,
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: clipboardWriteSpy },
    });

    await renderWorkspace();
    fireEvent.click(await screen.findByRole("tab", { name: /Dashboard/i }));

    // 1. Download Markdown Audit (.md)
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Download Markdown Audit \(\.md\)/i,
      }),
    );

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-1");
    expect(capturedFilenames[0]).toBe(
      "teachback-recursion-base-cases-audit.md",
    );

    // 2. Download JSON Snapshot (.json)
    fireEvent.click(
      screen.getByRole("button", { name: /Download JSON Snapshot \(\.json\)/i }),
    );

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(2);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-2");
    expect(capturedFilenames[1]).toBe(
      "teachback-recursion-base-cases-audit.json",
    );

    // Verify JSON Blob payload parsed cleanly
    const jsonBlob = capturedBlobs[1];
    if (!jsonBlob) {
      throw new Error("Expected JSON blob to be created");
    }
    const blobText = await jsonBlob.text();
    const parsedBlob = JSON.parse(blobText) as SessionAuditSnapshot;
    expect(parsedBlob.schemaVersion).toBe("1.0");
    expect(parsedBlob.analytics.metrics.masteryDeltaPercent).toBe(67);

    // 3. Copy Markdown Report
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Copy Markdown Report/i }),
      );
    });

    expect(clipboardWriteSpy).toHaveBeenCalledTimes(1);
    const firstCopyArg = clipboardWriteSpy.mock.calls.at(0)?.at(0);
    expect(typeof firstCopyArg).toBe("string");
    expect(firstCopyArg).toContain("Recursion & Base Cases");
    expect(firstCopyArg).toContain("**Mastery Delta:** +67%");
    expect(await screen.findByText("Copied Audit Report")).toBeDefined();
  });
});
