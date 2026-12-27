import { describe, expect, it } from "vitest";
import {
  computeMasteryMetrics,
  validateGraphIsDAG,
} from "@/lib/domain-utils";
import {
  MasteryMetricsSchema,
  TeachBackSessionSchema,
  type ExamRun,
  type KnowledgeGraph,
  type KnowledgeNode,
  type MasteryState,
  type MisconceptionDiff,
  type TeachBackSession,
} from "@/types";

function withMasteries(
  nodes: KnowledgeNode[],
  updates: Readonly<Record<string, MasteryState>>,
): KnowledgeNode[] {
  return nodes.map((node) => ({
    ...node,
    mastery: updates[node.id] ?? node.mastery,
  }));
}

function createSampleGraph(
  overrides?: Partial<KnowledgeGraph>,
): KnowledgeGraph {
  return {
    topic: "JavaScript Event Loop",
    summary: "Execution order across call stack, Web APIs, microtasks, and macrotasks.",
    nodes: [
      {
        id: "call-stack",
        label: "Call Stack",
        description: "LIFO execution frame stack for synchronous JavaScript.",
        mastery: "unverified",
        tier: 0,
        evidenceQuotes: [],
      },
      {
        id: "task-queue",
        label: "Macrotask Queue",
        description: "Queue holding timer, I/O, and UI callbacks.",
        mastery: "unverified",
        tier: 1,
        evidenceQuotes: [],
      },
      {
        id: "microtask-queue",
        label: "Microtask Queue",
        description: "High-priority queue drained completely after each task.",
        mastery: "unverified",
        tier: 1,
        evidenceQuotes: [],
      },
      {
        id: "event-loop-tick",
        label: "Event Loop Scheduling",
        description: "Coordinates stack emptiness, microtask drain, and next macrotask.",
        mastery: "unverified",
        tier: 2,
        evidenceQuotes: [],
      },
    ],
    edges: [
      {
        id: "e1",
        source: "call-stack",
        target: "task-queue",
        relationLabel: "enables",
      },
      {
        id: "e2",
        source: "call-stack",
        target: "microtask-queue",
        relationLabel: "enables",
      },
      {
        id: "e3",
        source: "task-queue",
        target: "event-loop-tick",
        relationLabel: "requires",
      },
      {
        id: "e4",
        source: "microtask-queue",
        target: "event-loop-tick",
        relationLabel: "requires",
      },
    ],
    ...overrides,
  };
}

function createSampleSession(
  overrides?: Partial<TeachBackSession>,
): TeachBackSession {
  const graph = createSampleGraph();
  const metrics = computeMasteryMetrics(graph, [], []);

  return {
    id: "session-001",
    topic: "JavaScript Event Loop",
    sourceText: null,
    mode: "demo",
    graph,
    taughtRules: [
      {
        id: "rule-1",
        ruleText: "Synchronous functions run to completion on the call stack.",
        sourceQuote: "Sync code stays on the call stack until it finishes.",
        nodeIds: ["call-stack"],
        status: "active",
        createdAt: "2026-12-25T12:00:00.000Z",
      },
    ],
    messages: [
      {
        id: "msg-1",
        role: "student",
        content: "Sync code stays on the call stack until it finishes.",
        timestamp: "2026-12-25T12:00:00.000Z",
        affectedNodeIds: ["call-stack"],
      },
    ],
    examQuestions: [
      {
        id: "q-1",
        type: "edge_case",
        prompt: "If a Promise resolves inside a setTimeout callback, when does .then run?",
        expectedPrinciple: "Microtasks drain completely before the next macrotask begins.",
        targetNodeIds: ["microtask-queue", "event-loop-tick"],
      },
    ],
    examRuns: [],
    misconceptions: [],
    metrics,
    createdAt: "2026-12-25T12:00:00.000Z",
    updatedAt: "2026-12-25T12:00:00.000Z",
    ...overrides,
  };
}

describe("TeachBackSessionSchema validation", () => {
  it("parses a complete valid TeachBackSession payload", () => {
    const session = createSampleSession();
    const parsed = TeachBackSessionSchema.safeParse(session);

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.graph.nodes).toHaveLength(4);
      expect(parsed.data.mode).toBe("demo");
    }
  });

  it("rejects graphs with fewer than 3 prerequisite nodes", () => {
    const baseGraph = createSampleGraph();
    const invalidSession = createSampleSession({
      graph: {
        ...baseGraph,
        nodes: baseGraph.nodes.slice(0, 2),
        edges: [],
      },
    });

    const parsed = TeachBackSessionSchema.safeParse(invalidSession);
    expect(parsed.success).toBe(false);
  });

  it("rejects out-of-range node tiers and invalid mastery or misconception enums", () => {
    const baseGraph = createSampleGraph();
    const invalidTierSession = createSampleSession({
      graph: {
        ...baseGraph,
        nodes: baseGraph.nodes.map((node, index) =>
          index === 0 ? { ...node, tier: 5 } : node,
        ),
      },
    });

    expect(TeachBackSessionSchema.safeParse(invalidTierSession).success).toBe(
      false,
    );

    const invalidCategorySession = {
      ...createSampleSession(),
      misconceptions: [
        {
          id: "misc-1",
          questionId: "q-1",
          brokenNodeId: "microtask-queue",
          category: "unknown_category",
          studentQuote: "Promises wait in the regular queue.",
          apprenticeFlawedLogic: "Treated Promise callbacks as macrotasks.",
          correctMentalModel: "Microtasks drain before the next macrotask.",
          targetedPatchPrompt: "Explain when microtasks drain relative to timers.",
          resolved: false,
        },
      ],
    };

    expect(
      TeachBackSessionSchema.safeParse(invalidCategorySession).success,
    ).toBe(false);
  });
});

describe("validateGraphIsDAG", () => {
  it("accepts a valid multi-tier prerequisite DAG", () => {
    const result = validateGraphIsDAG(createSampleGraph());

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects self-loops where source equals target", () => {
    const base = createSampleGraph();
    const graphWithSelfLoop: KnowledgeGraph = {
      ...base,
      edges: [
        ...base.edges,
        {
          id: "e-self",
          source: "call-stack",
          target: "call-stack",
          relationLabel: "requires",
        },
      ],
    };

    const result = validateGraphIsDAG(graphWithSelfLoop);

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.includes("self-loop"))).toBe(true);
  });

  it("rejects edges referencing missing source or target node IDs", () => {
    const base = createSampleGraph();
    const graphWithDanglingEdge: KnowledgeGraph = {
      ...base,
      edges: [
        ...base.edges,
        {
          id: "e-dangling",
          source: "ghost-source",
          target: "ghost-target",
          relationLabel: "enables",
        },
      ],
    };

    const result = validateGraphIsDAG(graphWithDanglingEdge);

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.includes("ghost-source"))).toBe(true);
    expect(result.errors.some((err) => err.includes("ghost-target"))).toBe(true);
  });

  it("detects a 3-node cycle in the prerequisite graph", () => {
    const base = createSampleGraph();
    const graphWithCycle: KnowledgeGraph = {
      ...base,
      edges: [
        {
          id: "c1",
          source: "call-stack",
          target: "task-queue",
          relationLabel: "enables",
        },
        {
          id: "c2",
          source: "task-queue",
          target: "event-loop-tick",
          relationLabel: "requires",
        },
        {
          id: "c3",
          source: "event-loop-tick",
          target: "call-stack",
          relationLabel: "constrains",
        },
      ],
    };

    const result = validateGraphIsDAG(graphWithCycle);

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.includes("Cycle detected"))).toBe(
      true,
    );
  });
});

describe("computeMasteryMetrics", () => {
  it("computes zeroed initial metrics when all nodes are unverified and no exams exist", () => {
    const graph = createSampleGraph();
    const metrics = computeMasteryMetrics(graph, [], []);

    expect(metrics).toEqual({
      surfaceAccuracyPercent: 0,
      trueUnderstandingPercent: 0,
      masteryDeltaPercent: 0,
      solidNodesCount: 0,
      shakyNodesCount: 0,
      flawedNodesCount: 0,
      unverifiedNodesCount: 4,
      totalNodesCount: 4,
    });
    expect(MasteryMetricsSchema.safeParse(metrics).success).toBe(true);
  });

  it("penalizes true understanding when exam failures and unresolved misconceptions exist", () => {
    const base = createSampleGraph();
    const postFailGraph: KnowledgeGraph = {
      ...base,
      nodes: withMasteries(base.nodes, {
        "call-stack": "solid",
        "task-queue": "shaky",
        "microtask-queue": "flawed",
        "event-loop-tick": "unverified",
      }),
    };

    const firstExamRun: ExamRun = {
      id: "run-1",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: [
        {
          questionId: "q-1",
          apprenticeAnswer: "The timer and promise run in FIFO order.",
          reasoningSteps: ["Placed .then at end of macrotask queue."],
          citedRuleIds: ["rule-1"],
          passed: false,
          failureReason: "Missed microtask queue priority.",
        },
      ],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };

    const unresolvedMisconceptions: MisconceptionDiff[] = [
      {
        id: "misc-1",
        questionId: "q-1",
        brokenNodeId: "microtask-queue",
        category: "missing_prerequisite",
        studentQuote: "Callbacks all wait in one queue.",
        apprenticeFlawedLogic: "Treated microtasks and macrotasks identically.",
        correctMentalModel: "Microtasks drain completely before the next macrotask.",
        targetedPatchPrompt: "Compare Promise.then ordering against setTimeout(fn, 0).",
        resolved: false,
      },
      {
        id: "misc-2",
        questionId: "q-1",
        brokenNodeId: "event-loop-tick",
        category: "boundary_blindness",
        studentQuote: "Event loop moves straight to the next timer.",
        apprenticeFlawedLogic: "Skipped microtask checkpoint after stack cleared.",
        correctMentalModel: "Each tick drains all microtasks before advancing macrotasks.",
        targetedPatchPrompt: "Explain what happens when microtasks enqueue more microtasks.",
        resolved: false,
      },
    ];

    const metrics = computeMasteryMetrics(
      postFailGraph,
      [firstExamRun],
      unresolvedMisconceptions,
    );

    // Weighted node score: (1.0 + 0.4 + 0 + 0) / 4 * 100 = 35; minus 20 penalty = 15
    expect(metrics.surfaceAccuracyPercent).toBe(33);
    expect(metrics.trueUnderstandingPercent).toBe(15);
    expect(metrics.masteryDeltaPercent).toBe(0);
    expect(metrics.solidNodesCount).toBe(1);
    expect(metrics.shakyNodesCount).toBe(1);
    expect(metrics.flawedNodesCount).toBe(1);
    expect(metrics.unverifiedNodesCount).toBe(1);
    expect(metrics.totalNodesCount).toBe(4);
    expect(MasteryMetricsSchema.safeParse(metrics).success).toBe(true);
  });

  it("prevents surface exam luck from inflating true understanding and captures positive mastery delta after patching", () => {
    const base = createSampleGraph();
    const luckyGraph: KnowledgeGraph = {
      ...base,
      nodes: withMasteries(base.nodes, {
        "call-stack": "solid",
        "task-queue": "unverified",
        "microtask-queue": "flawed",
        "event-loop-tick": "unverified",
      }),
    };

    const luckyRun: ExamRun = {
      id: "run-lucky",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:15:00.000Z",
      items: [],
      passedCount: 3,
      totalCount: 3,
      scorePercent: 100,
    };

    const unresolvedMisc: MisconceptionDiff = {
      id: "misc-1",
      questionId: "q-1",
      brokenNodeId: "microtask-queue",
      category: "surface_memorization",
      studentQuote: "Promises run faster.",
      apprenticeFlawedLogic: "Guessed priority without understanding checkpoint drain.",
      correctMentalModel: "Microtasks drain to empty after every synchronous task.",
      targetedPatchPrompt: "Explain what happens if a microtask schedules another microtask.",
      resolved: false,
    };

    const luckyMetrics = computeMasteryMetrics(
      luckyGraph,
      [luckyRun],
      [unresolvedMisc],
    );
    expect(luckyMetrics.surfaceAccuracyPercent).toBe(100);
    expect(luckyMetrics.trueUnderstandingPercent).toBe(15);

    // Now simulate recovery: student patches flawed node and resolves misconception
    const recoveredGraph: KnowledgeGraph = {
      ...base,
      nodes: withMasteries(base.nodes, {
        "call-stack": "solid",
        "task-queue": "solid",
        "microtask-queue": "solid",
        "event-loop-tick": "shaky",
      }),
    };

    const attempt1: ExamRun = {
      id: "run-1",
      attemptNumber: 1,
      timestamp: "2026-12-25T12:10:00.000Z",
      items: [],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    };
    const attempt2: ExamRun = {
      id: "run-2",
      attemptNumber: 2,
      timestamp: "2026-12-25T12:25:00.000Z",
      items: [],
      passedCount: 3,
      totalCount: 3,
      scorePercent: 100,
    };

    const recoveredMetrics = computeMasteryMetrics(
      recoveredGraph,
      [attempt1, attempt2],
      [{ ...unresolvedMisc, resolved: true }],
    );

    // Weighted node score: (3.0 + 0.4) / 4 * 100 = 85; 0 unresolved penalty = 85
    expect(recoveredMetrics.surfaceAccuracyPercent).toBe(100);
    expect(recoveredMetrics.trueUnderstandingPercent).toBe(85);
    expect(recoveredMetrics.masteryDeltaPercent).toBe(67);
    expect(recoveredMetrics.solidNodesCount).toBe(3);
    expect(recoveredMetrics.shakyNodesCount).toBe(1);
    expect(recoveredMetrics.flawedNodesCount).toBe(0);
    expect(recoveredMetrics.unverifiedNodesCount).toBe(0);
    expect(MasteryMetricsSchema.safeParse(recoveredMetrics).success).toBe(true);
  });
});
