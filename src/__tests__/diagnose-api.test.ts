import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/diagnose/route";
import {
  createSessionFromScenario,
  DEMO_SCENARIOS,
} from "@/data/demo-scenarios";
import { runExamSolver } from "@/lib/ai/agents/exam-solver";
import { runMisconceptionDiagnostician } from "@/lib/ai/agents/misconception-diagnostician";
import {
  DiagnoseApiResponseSchema,
  type DiagnosticianPayload,
} from "@/lib/ai/agents/misconception-diagnostician-schemas";
import { runNaiveApprentice } from "@/lib/ai/agents/naive-apprentice";
import type { RawJsonInvoker } from "@/lib/ai/provider";
import type { ExamRun, KnowledgeGraph, TaughtRule } from "@/types";

afterEach(() => {
  vi.unstubAllEnvs();
});

function createJsonPostRequest(body: unknown): Request {
  return new Request("http://localhost/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/diagnose — Misconception Diagnostician", () => {
  it("diagnoses failed Recursion exam, maps to base-case/boundary node, preserves input graph immutability, and updates metrics", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const scenario = DEMO_SCENARIOS.find(
      (item) => item.id === "recursion-base-cases",
    );
    const session = createSessionFromScenario("recursion-base-cases");
    expect(scenario).toBeDefined();
    expect(session).not.toBeNull();
    if (!scenario || !session) {
      return;
    }

    const teachResult = await runNaiveApprentice({
      topic: session.topic,
      graph: session.graph,
      taughtRules: [],
      history: session.messages,
      studentMessage: scenario.sampleFlawedExplanation,
    });

    const examResult = await runExamSolver({
      topic: session.topic,
      graph: teachResult.updatedGraph,
      taughtRules: teachResult.newRules,
      examQuestions: session.examQuestions,
      attemptNumber: 1,
    });

    const inputMasterySnapshot = teachResult.updatedGraph.nodes.map(
      (node) => node.mastery,
    );

    const response = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: teachResult.updatedGraph,
        taughtRules: teachResult.newRules,
        examQuestions: session.examQuestions,
        examRun: examResult.examRun,
        previousExamRuns: [],
        existingMisconceptions: [],
      }),
    );

    expect(response.status).toBe(200);
    const parsed = DiagnoseApiResponseSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }

    expect(parsed.data.mode).toBe("deterministic");
    expect(parsed.data.newMisconceptions.length).toBeGreaterThan(0);

    const baseCaseDiff = parsed.data.newMisconceptions.find(
      (diff) => diff.brokenNodeId === "base-case",
    );
    expect(baseCaseDiff).toBeDefined();
    expect(["boundary_blindness", "missing_prerequisite"]).toContain(
      baseCaseDiff?.category,
    );
    expect(baseCaseDiff?.studentQuote.length).toBeGreaterThan(5);
    expect(baseCaseDiff?.resolved).toBe(false);

    // Input graph must remain unmutated
    expect(
      teachResult.updatedGraph.nodes.map((node) => node.mastery),
    ).toEqual(inputMasterySnapshot);

    const brokenNode = parsed.data.updatedGraph.nodes.find(
      (node) => node.id === baseCaseDiff?.brokenNodeId,
    );
    expect(brokenNode?.mastery).toBe("flawed");
    expect(parsed.data.metrics.flawedNodesCount).toBeGreaterThan(0);
    expect(parsed.data.metrics.surfaceAccuracyPercent).toBe(
      examResult.examRun.scorePercent,
    );
  });

  it("classifies Newton's 3rd Law cancellation misconception as causal_reversal with actionable patch prompt", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const scenario = DEMO_SCENARIOS.find(
      (item) => item.id === "newtons-third-law",
    );
    const session = createSessionFromScenario("newtons-third-law");
    expect(scenario).toBeDefined();
    expect(session).not.toBeNull();
    if (!scenario || !session) {
      return;
    }

    const teachResult = await runNaiveApprentice({
      topic: session.topic,
      graph: session.graph,
      taughtRules: [],
      history: session.messages,
      studentMessage: scenario.sampleFlawedExplanation,
    });

    const examResult = await runExamSolver({
      topic: session.topic,
      graph: teachResult.updatedGraph,
      taughtRules: teachResult.newRules,
      examQuestions: session.examQuestions,
      attemptNumber: 1,
    });

    const response = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: teachResult.updatedGraph,
        taughtRules: teachResult.newRules,
        examQuestions: session.examQuestions,
        examRun: examResult.examRun,
      }),
    );

    expect(response.status).toBe(200);
    const parsed = DiagnoseApiResponseSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }

    const causalDiff = parsed.data.newMisconceptions.find(
      (diff) => diff.category === "causal_reversal",
    );
    expect(causalDiff).toBeDefined();
    expect(causalDiff?.studentQuote).toContain("balance out");
    expect(causalDiff?.targetedPatchPrompt.length).toBeGreaterThan(15);
  });

  it("resolves prior misconceptions, upgrades resolved flawed node, skips LLM, and computes +67 masteryDeltaPercent on 100% re-test", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    // Graph before diagnosis resolution: base-case still marked flawed with evidenceQuotes, remaining nodes solid
    const preResolutionGraph: KnowledgeGraph = {
      ...session.graph,
      nodes: session.graph.nodes.map((node) =>
        node.id === "base-case"
          ? {
              ...node,
              mastery: "flawed",
              evidenceQuotes: ["explicit base case returns immediately"],
            }
          : {
              ...node,
              mastery: "solid",
              evidenceQuotes: ["solid explanation"],
            },
      ),
    };

    const attempt1: ExamRun = {
      id: "exam-attempt-1",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: session.examQuestions.map((question, idx) => ({
        questionId: question.id,
        apprenticeAnswer: idx === 0 ? "Correct trace" : "Missed base case",
        reasoningSteps: ["Step 1"],
        citedRuleIds: idx === 0 ? ["rule-1"] : [],
        passed: idx === 0,
        failureReason: idx === 0 ? null : "Missing base case",
      })),
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };

    const attempt2: ExamRun = {
      id: "exam-attempt-2",
      attemptNumber: 2,
      timestamp: "2026-12-25T12:20:00.000Z",
      items: session.examQuestions.map((question) => ({
        questionId: question.id,
        apprenticeAnswer: question.expectedPrinciple,
        reasoningSteps: ["Cited active rule"],
        citedRuleIds: ["rule-patch"],
        passed: true,
        failureReason: null,
      })),
      passedCount: 3,
      totalCount: 3,
      scorePercent: 100,
    };

    const activeRule: TaughtRule = {
      id: "rule-patch",
      ruleText: "Explicit base case + converging input guarantees termination.",
      sourceQuote: "explicit base case returns immediately",
      nodeIds: ["base-case", "state-convergence", "overflow-boundary"],
      status: "active",
      createdAt: "2026-12-25T12:15:00.000Z",
    };

    const priorMisconceptions = [
      {
        id: "misc-prior-1",
        questionId: session.examQuestions[1]!.id,
        brokenNodeId: "base-case",
        category: "boundary_blindness" as const,
        studentQuote: "Naturally shrinks until JavaScript finishes.",
        apprenticeFlawedLogic: "Omitted base case check.",
        correctMentalModel: "Explicit base case terminates recursion.",
        targetedPatchPrompt: "Teach your apprentice an explicit base case.",
        resolved: false,
      },
    ];

    const spyInvoker = vi.fn<RawJsonInvoker>(async () => "{}");

    const result = await runMisconceptionDiagnostician(
      {
        topic: session.topic,
        graph: preResolutionGraph,
        taughtRules: [activeRule],
        examQuestions: session.examQuestions,
        examRun: attempt2,
        previousExamRuns: [attempt1],
        existingMisconceptions: priorMisconceptions,
      },
      { rawInvoker: spyInvoker },
    );

    expect(spyInvoker).not.toHaveBeenCalled();
    expect(result.newMisconceptions).toEqual([]);
    expect(result.resolvedMisconceptionIds).toEqual(["misc-prior-1"]);
    expect(result.allMisconceptions[0]?.resolved).toBe(true);

    const upgradedBaseCase = result.updatedGraph.nodes.find(
      (node) => node.id === "base-case",
    );
    expect(upgradedBaseCase?.mastery).toBe("solid");
    expect(result.metrics.surfaceAccuracyPercent).toBe(100);
    expect(result.metrics.masteryDeltaPercent).toBe(67);
    expect(result.metrics.trueUnderstandingPercent).toBe(100);
  });

  it("returns HTTP 400 on malformed JSON, null/array bodies, cyclic graphs, and unknown examRun questionId", async () => {
    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const validExamRun: ExamRun = {
      id: "exam-1",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: session.examQuestions.map((q) => ({
        questionId: q.id,
        apprenticeAnswer: "Cannot answer.",
        reasoningSteps: ["No rules."],
        citedRuleIds: [],
        passed: false,
        failureReason: "Missing rule.",
      })),
      passedCount: 0,
      totalCount: 3,
      scorePercent: 0,
    };

    const malformedReq = new Request("http://localhost/api/diagnose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    expect((await POST(malformedReq)).status).toBe(400);
    expect((await POST(createJsonPostRequest(null))).status).toBe(400);
    expect((await POST(createJsonPostRequest(["invalid"]))).status).toBe(400);

    const cyclicGraph: KnowledgeGraph = {
      ...session.graph,
      edges: [
        ...session.graph.edges,
        {
          id: "cycle-edge",
          source: "overflow-boundary",
          target: "call-stack",
          relationLabel: "cycles",
        },
      ],
    };
    const cyclicRes = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: cyclicGraph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        examRun: validExamRun,
      }),
    );
    expect(cyclicRes.status).toBe(400);

    const unknownQuestionRun: ExamRun = {
      ...validExamRun,
      items: [
        {
          questionId: "unknown-question-id",
          apprenticeAnswer: "Answer",
          reasoningSteps: ["Step"],
          citedRuleIds: [],
          passed: false,
          failureReason: "Unknown",
        },
      ],
      totalCount: 1,
    };
    const unknownQuestionRes = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        examRun: unknownQuestionRun,
      }),
    );
    expect(unknownQuestionRes.status).toBe(400);
  });
});

describe("runMisconceptionDiagnostician live mode & safety gates", () => {
  it("accepts valid live diffs matching all failed questionIds and valid brokenNodeIds", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const [q1, q2, q3] = session.examQuestions;
    if (!q1 || !q2 || !q3) {
      throw new Error("Expected 3 demo questions.");
    }

    const mixedExamRun: ExamRun = {
      id: "exam-mixed",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: [
        {
          questionId: q1.id,
          apprenticeAnswer: q1.expectedPrinciple,
          reasoningSteps: ["Derived via active call-stack rule."],
          citedRuleIds: ["rule-1"],
          passed: true,
          failureReason: null,
        },
        {
          questionId: q2.id,
          apprenticeAnswer: "Decrements past zero forever.",
          reasoningSteps: ["No negative guard taught."],
          citedRuleIds: ["rule-flawed"],
          passed: false,
          failureReason: "Missed negative domain guard.",
        },
        {
          questionId: q3.id,
          apprenticeAnswer: "Skipped null node base case.",
          reasoningSteps: ["No base case rule taught."],
          citedRuleIds: ["rule-flawed"],
          passed: false,
          failureReason: "Missing base case for tree leaves.",
        },
      ],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };

    const validLivePayload: DiagnosticianPayload = {
      diffs: [
        {
          questionId: q2.id,
          brokenNodeId: "overflow-boundary",
          category: "boundary_blindness",
          studentQuote: "Each call subtracts 1 from n.",
          apprenticeFlawedLogic:
            "Assumed decrementing n stops automatically without negative bounds.",
          correctMentalModel: q2.expectedPrinciple,
          targetedPatchPrompt:
            "Explain how negative inputs should be stopped before overflowing the stack.",
        },
        {
          questionId: q3.id,
          brokenNodeId: "base-case",
          category: "missing_prerequisite",
          studentQuote: "Naturally shrinks until finished.",
          apprenticeFlawedLogic:
            "Did not specify a null-node base case for binary tree leaves.",
          correctMentalModel: q3.expectedPrinciple,
          targetedPatchPrompt:
            "Define the explicit base case condition when node is null.",
        },
      ],
    };

    const liveInvoker: RawJsonInvoker = async () =>
      JSON.stringify(validLivePayload);

    const result = await runMisconceptionDiagnostician(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        examRun: mixedExamRun,
      },
      { rawInvoker: liveInvoker },
    );

    expect(result.mode).toBe("live");
    expect(result.newMisconceptions).toHaveLength(2);
    expect(
      result.updatedGraph.nodes.find((n) => n.id === "overflow-boundary")
        ?.mastery,
    ).toBe("flawed");
    expect(
      result.updatedGraph.nodes.find((n) => n.id === "base-case")?.mastery,
    ).toBe("flawed");
  });

  it("falls back deterministically when live output hallucinates brokenNodeId or omits a failed questionId", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const [q1, q2, q3] = session.examQuestions;
    if (!q1 || !q2 || !q3) {
      throw new Error("Expected 3 demo questions.");
    }

    const failedRun: ExamRun = {
      id: "exam-fail",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: [
        {
          questionId: q1.id,
          apprenticeAnswer: q1.expectedPrinciple,
          reasoningSteps: ["Passed"],
          citedRuleIds: ["rule-1"],
          passed: true,
          failureReason: null,
        },
        {
          questionId: q2.id,
          apprenticeAnswer: "Overflowed on -2.",
          reasoningSteps: ["No guard."],
          citedRuleIds: [],
          passed: false,
          failureReason: "Missing base case guard.",
        },
        {
          questionId: q3.id,
          apprenticeAnswer: "Could not terminate.",
          reasoningSteps: ["No base case."],
          citedRuleIds: [],
          passed: false,
          failureReason: "Missing base case.",
        },
      ],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };

    const hallucinatedNodeInvoker: RawJsonInvoker = async () =>
      JSON.stringify({
        diffs: [
          {
            questionId: q2.id,
            brokenNodeId: "hallucinated-node-id",
            category: "boundary_blindness",
            studentQuote: "Subtract 1",
            apprenticeFlawedLogic: "Bad logic on missing node.",
            correctMentalModel: q2.expectedPrinciple,
            targetedPatchPrompt: "Fix the missing base case check.",
          },
          {
            questionId: q3.id,
            brokenNodeId: "base-case",
            category: "missing_prerequisite",
            studentQuote: "No rule",
            apprenticeFlawedLogic: "Missing base case.",
            correctMentalModel: q3.expectedPrinciple,
            targetedPatchPrompt: "Add a base case.",
          },
        ],
      });

    const hallucinatedResult = await runMisconceptionDiagnostician(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        examRun: failedRun,
      },
      { rawInvoker: hallucinatedNodeInvoker },
    );

    expect(hallucinatedResult.mode).toBe("deterministic");
    expect(hallucinatedResult.modelUsed).toBe("deterministic-engine");
    expect(hallucinatedResult.fallbackReason).toBe(
      "AI output failed misconception alignment",
    );

    const omittedFailedQuestionInvoker: RawJsonInvoker = async () =>
      JSON.stringify({
        diffs: [
          {
            questionId: q2.id,
            brokenNodeId: "base-case",
            category: "boundary_blindness",
            studentQuote: "Subtract 1",
            apprenticeFlawedLogic: "Only diagnosed one of two failed items.",
            correctMentalModel: q2.expectedPrinciple,
            targetedPatchPrompt: "Fix the base case check.",
          },
        ],
      });

    const omittedResult = await runMisconceptionDiagnostician(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        examRun: failedRun,
      },
      { rawInvoker: omittedFailedQuestionInvoker },
    );

    expect(omittedResult.mode).toBe("deterministic");
    expect(omittedResult.fallbackReason).toBe(
      "AI output failed misconception alignment",
    );
    expect(omittedResult.newMisconceptions).toHaveLength(2);
  });
});
