import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/exam/route";
import {
  createSessionFromScenario,
  DEMO_SCENARIOS,
} from "@/data/demo-scenarios";
import { runExamSolver } from "@/lib/ai/agents/exam-solver";
import {
  ExamApiResponseSchema,
  type ExamSolverPayload,
} from "@/lib/ai/agents/exam-solver-schemas";
import { runNaiveApprentice } from "@/lib/ai/agents/naive-apprentice";
import type { RawJsonInvoker } from "@/lib/ai/provider";
import type { ExamQuestion, KnowledgeGraph, TaughtRule } from "@/types";

afterEach(() => {
  vi.unstubAllEnvs();
});

function createJsonPostRequest(body: unknown): Request {
  return new Request("http://localhost/api/exam", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/exam — Constrained Exam Solver", () => {
  it("fails all 3 questions with 0% score and empty citedRuleIds when zero rules have been taught", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const response = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        attemptNumber: 1,
      }),
    );

    expect(response.status).toBe(200);
    const parsed = ExamApiResponseSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }

    const { examRun } = parsed.data;
    expect(examRun.attemptNumber).toBe(1);
    expect(examRun.passedCount).toBe(0);
    expect(examRun.totalCount).toBe(3);
    expect(examRun.scorePercent).toBe(0);

    for (const item of examRun.items) {
      expect(item.passed).toBe(false);
      expect(item.citedRuleIds).toEqual([]);
      expect(item.failureReason).toContain("Missing taught prerequisite rule");
    }
  });

  it("obediently fails questions linked to flawed taught rules in both Recursion and Newton scenarios", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    for (const scenario of DEMO_SCENARIOS) {
      const session = createSessionFromScenario(scenario.id);
      expect(session).not.toBeNull();
      if (!session) {
        continue;
      }

      const teachResult = await runNaiveApprentice({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        history: session.messages,
        studentMessage: scenario.sampleFlawedExplanation,
      });

      const examRes = await POST(
        createJsonPostRequest({
          topic: session.topic,
          graph: teachResult.updatedGraph,
          taughtRules: teachResult.newRules,
          examQuestions: session.examQuestions,
          attemptNumber: 1,
        }),
      );

      expect(examRes.status).toBe(200);
      const parsed = ExamApiResponseSchema.safeParse(await examRes.json());
      expect(parsed.success).toBe(true);
      if (!parsed.success) {
        continue;
      }

      const flawedItems = parsed.data.examRun.items.filter(
        (item) => !item.passed && item.citedRuleIds.length > 0,
      );
      expect(flawedItems.length).toBeGreaterThan(0);

      for (const item of flawedItems) {
        expect(item.failureReason).not.toBeNull();
        expect(item.failureReason?.length).toBeGreaterThan(5);
      }
      expect(parsed.data.examRun.scorePercent).toBeLessThan(100);
    }
  });

  it("ignores superseded flawed rules and passes 3/3 (100%) once solid active rules cover prerequisites", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    for (const scenario of DEMO_SCENARIOS) {
      const session = createSessionFromScenario(scenario.id);
      expect(session).not.toBeNull();
      if (!session) {
        continue;
      }

      const flawedTurn = await runNaiveApprentice({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        history: session.messages,
        studentMessage: scenario.sampleFlawedExplanation,
      });

      const patchTurn = await runNaiveApprentice({
        topic: session.topic,
        graph: flawedTurn.updatedGraph,
        taughtRules: flawedTurn.newRules,
        history: session.messages,
        studentMessage: scenario.samplePatchExplanation,
      });

      const supersededSet = new Set(patchTurn.supersededRuleIds);
      const combinedRules: TaughtRule[] = [
        ...flawedTurn.newRules.map((rule) =>
          supersededSet.has(rule.id)
            ? { ...rule, status: "superseded" as const }
            : rule,
        ),
        ...patchTurn.newRules,
      ];

      const examRes = await POST(
        createJsonPostRequest({
          topic: session.topic,
          graph: patchTurn.updatedGraph,
          taughtRules: combinedRules,
          examQuestions: session.examQuestions,
          attemptNumber: 2,
        }),
      );

      expect(examRes.status).toBe(200);
      const parsed = ExamApiResponseSchema.safeParse(await examRes.json());
      expect(parsed.success).toBe(true);
      if (!parsed.success) {
        continue;
      }

      expect(parsed.data.examRun.attemptNumber).toBe(2);
      expect(parsed.data.examRun.passedCount).toBe(3);
      expect(parsed.data.examRun.totalCount).toBe(3);
      expect(parsed.data.examRun.scorePercent).toBe(100);

      for (const item of parsed.data.examRun.items) {
        expect(item.passed).toBe(true);
        expect(item.failureReason).toBeNull();
        expect(item.citedRuleIds.length).toBeGreaterThan(0);
        for (const citedId of item.citedRuleIds) {
          expect(supersededSet.has(citedId)).toBe(false);
        }
      }
    }
  });

  it("returns HTTP 400 on malformed JSON, null/array bodies, cyclic graphs, dangling targetNodeIds, and attemptNumber 0", async () => {
    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const malformedReq = new Request("http://localhost/api/exam", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    expect((await POST(malformedReq)).status).toBe(400);

    expect((await POST(createJsonPostRequest(null))).status).toBe(400);
    expect((await POST(createJsonPostRequest(["bad"]))).status).toBe(400);

    const badAttemptRes = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        attemptNumber: 0,
      }),
    );
    expect(badAttemptRes.status).toBe(400);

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
        attemptNumber: 1,
      }),
    );
    expect(cyclicRes.status).toBe(400);

    const [firstQuestion, ...restQuestions] = session.examQuestions;
    expect(firstQuestion).toBeDefined();
    if (!firstQuestion) {
      return;
    }

    const danglingQuestion: ExamQuestion = {
      ...firstQuestion,
      targetNodeIds: ["missing-node-id"],
    };

    const danglingRes = await POST(
      createJsonPostRequest({
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: [danglingQuestion, ...restQuestions],
        attemptNumber: 1,
      }),
    );
    expect(danglingRes.status).toBe(400);
  });
});

describe("runExamSolver live mode & anti-cheating guardrails", () => {
  it("returns mode 'live' and computes server score when live invoker cites valid active rules (excluding superseded rules from prompt)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const activeRule: TaughtRule = {
      id: "rule-active-1",
      ruleText:
        "An explicit base case stops recursion and converging steps unwind the stack.",
      sourceQuote: "explicit base case stops recursion",
      nodeIds: ["call-stack", "base-case", "state-convergence", "stack-unwinding", "overflow-boundary"],
      status: "active",
      createdAt: "2026-12-25T12:00:00.000Z",
    };

    const supersededRule: TaughtRule = {
      id: "rule-old-superseded",
      ruleText: "SUPERSEDED_MARKER_SHOULD_NOT_BE_IN_PROMPT",
      sourceQuote: "old quote",
      nodeIds: ["base-case"],
      status: "superseded",
      createdAt: "2026-12-25T11:55:00.000Z",
    };

    let capturedUserPrompt = "";

    const liveInvoker: RawJsonInvoker = async ({ userPrompt }) => {
      capturedUserPrompt = userPrompt;
      const payload: ExamSolverPayload = {
        items: session.examQuestions.map((question) => ({
          questionId: question.id,
          apprenticeAnswer: `Derived from rule-active-1: ${question.expectedPrinciple}`,
          reasoningSteps: ["Cited active rule-active-1."],
          citedRuleIds: ["rule-active-1"],
          passed: true,
          failureReason: null,
        })),
      };
      return JSON.stringify(payload);
    };

    const result = await runExamSolver(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [supersededRule, activeRule],
        examQuestions: session.examQuestions,
        attemptNumber: 2,
      },
      { rawInvoker: liveInvoker },
    );

    expect(result.mode).toBe("live");
    expect(capturedUserPrompt).toContain("rule-active-1");
    expect(capturedUserPrompt).not.toContain("SUPERSEDED_MARKER_SHOULD_NOT_BE_IN_PROMPT");
    expect(result.examRun.passedCount).toBe(3);
    expect(result.examRun.scorePercent).toBe(100);
  });

  it("blocks cheating when live model marks passed=true without valid non-superseded citedRuleIds", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const supersededRule: TaughtRule = {
      id: "rule-superseded-only",
      ruleText: "Old superseded rule.",
      sourceQuote: "old quote",
      nodeIds: ["base-case"],
      status: "superseded",
      createdAt: "2026-12-25T11:55:00.000Z",
    };

    const cheatingInvoker: RawJsonInvoker = async () => {
      const [q1, q2, q3] = session.examQuestions;
      if (!q1 || !q2 || !q3) {
        throw new Error("Expected 3 demo questions.");
      }

      const payload: ExamSolverPayload = {
        items: [
          {
            questionId: q1.id,
            apprenticeAnswer: "Smuggled textbook answer without citing rules.",
            reasoningSteps: ["Used unstated textbook memory."],
            citedRuleIds: [],
            passed: true,
            failureReason: null,
          },
          {
            questionId: q2.id,
            apprenticeAnswer: "Cited hallucinated and superseded rule IDs.",
            reasoningSteps: ["Attempted invalid citation."],
            citedRuleIds: ["hallucinated-rule", "rule-superseded-only"],
            passed: true,
            failureReason: null,
          },
          {
            questionId: q3.id,
            apprenticeAnswer: "Also passed without taught rules.",
            reasoningSteps: ["Guessed answer."],
            citedRuleIds: [],
            passed: true,
            failureReason: null,
          },
        ],
      };
      return JSON.stringify(payload);
    };

    const result = await runExamSolver(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [supersededRule],
        examQuestions: session.examQuestions,
        attemptNumber: 1,
      },
      { rawInvoker: cheatingInvoker },
    );

    expect(result.mode).toBe("live");
    expect(result.examRun.passedCount).toBe(0);
    expect(result.examRun.scorePercent).toBe(0);

    for (const item of result.examRun.items) {
      expect(item.passed).toBe(false);
      expect(item.citedRuleIds).toEqual([]);
      expect(item.failureReason).toBe(
        "Apprentice had no valid taught rule to justify this answer.",
      );
    }
  });

  it("falls back deterministically when live output omits a questionId", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const session = createSessionFromScenario("recursion-base-cases");
    expect(session).not.toBeNull();
    if (!session) {
      return;
    }

    const missingQuestionInvoker: RawJsonInvoker = async () => {
      const firstQ = session.examQuestions[0];
      if (!firstQ) {
        throw new Error("Expected first question.");
      }

      const payload: ExamSolverPayload = {
        items: [
          {
            questionId: firstQ.id,
            apprenticeAnswer: "Only answered one of three questions.",
            reasoningSteps: ["Partial output."],
            citedRuleIds: [],
            passed: false,
            failureReason: "No rule taught.",
          },
        ],
      };
      return JSON.stringify(payload);
    };

    const result = await runExamSolver(
      {
        topic: session.topic,
        graph: session.graph,
        taughtRules: [],
        examQuestions: session.examQuestions,
        attemptNumber: 1,
      },
      { rawInvoker: missingQuestionInvoker },
    );

    expect(result.mode).toBe("deterministic");
    expect(result.modelUsed).toBe("deterministic-engine");
    expect(result.fallbackReason).toBe("AI output failed exam question alignment");
    expect(result.examRun.items).toHaveLength(3);
  });
});
