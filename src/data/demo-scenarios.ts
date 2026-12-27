import { computeMasteryMetrics } from "@/lib/domain-utils";
import {
  TeachBackSessionSchema,
  type ExamQuestion,
  type KnowledgeGraph,
  type TeachBackSession,
} from "@/types";

export interface DemoScenario {
  id: string;
  title: string;
  domain: string;
  summary: string;
  initialApprenticePrompt: string;
  sampleFlawedExplanation: string;
  samplePatchExplanation: string;
  graph: KnowledgeGraph;
  examQuestions: ExamQuestion[];
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "recursion-base-cases",
    title: "Recursion & Base Cases",
    domain: "Computer Science",
    summary:
      "How recursive functions decompose work onto the call stack, stop at an explicit base case, and guarantee state convergence without overflowing memory.",
    initialApprenticePrompt:
      "I keep hearing that a function can just call itself to solve big problems, like factorial(n). How does it know when to stop instead of running forever? Teach me the core rules!",
    sampleFlawedExplanation:
      "Recursion is when a function calls itself over and over with a smaller input like factorial(n) = n * factorial(n - 1). Because each call subtracts 1 from n, it naturally shrinks until JavaScript finishes the math and multiplies everything together.",
    samplePatchExplanation:
      "A recursive function only terminates safely when two rules hold together: first, an explicit base case such as if (n <= 0) return 1 (or rejecting negative numbers) that returns immediately without recursing so frames can unwind off the call stack; second, every recursive call must move strictly toward that base case along a finite path so no boundary input overflows the stack.",
    graph: {
      topic: "Recursion & Base Cases",
      summary:
        "Prerequisite dependency graph connecting call stack execution, self-referential decomposition, termination conditions, and stack overflow bounds.",
      nodes: [
        {
          id: "call-stack",
          label: "Function Call Stack",
          description:
            "Each active invocation allocates its own LIFO stack frame holding local arguments and its return address.",
          mastery: "unverified",
          tier: 0,
          evidenceQuotes: [],
        },
        {
          id: "self-reference",
          label: "Self-Referential Call",
          description:
            "A function expresses the solution to an input in terms of the same function applied to a subproblem.",
          mastery: "unverified",
          tier: 1,
          evidenceQuotes: [],
        },
        {
          id: "base-case",
          label: "Base Case Condition",
          description:
            "An explicit non-recursive branch returning a concrete value directly for the smallest valid input.",
          mastery: "unverified",
          tier: 1,
          evidenceQuotes: [],
        },
        {
          id: "state-convergence",
          label: "State Convergence",
          description:
            "Every recursive transition strictly advances parameters toward the reachable base case.",
          mastery: "unverified",
          tier: 2,
          evidenceQuotes: [],
        },
        {
          id: "stack-unwinding",
          label: "Stack Unwinding & Composition",
          description:
            "Once the base case returns, paused frames pop off the stack in reverse order and combine partial results.",
          mastery: "unverified",
          tier: 2,
          evidenceQuotes: [],
        },
        {
          id: "overflow-boundary",
          label: "Stack Overflow & Domain Bounds",
          description:
            "Missing base cases, non-converging updates, or out-of-domain inputs cause unbounded frame growth and stack overflow.",
          mastery: "unverified",
          tier: 3,
          evidenceQuotes: [],
        },
      ],
      edges: [
        {
          id: "rec-edge-1",
          source: "call-stack",
          target: "self-reference",
          relationLabel: "enables",
        },
        {
          id: "rec-edge-2",
          source: "call-stack",
          target: "stack-unwinding",
          relationLabel: "enables",
        },
        {
          id: "rec-edge-3",
          source: "self-reference",
          target: "state-convergence",
          relationLabel: "requires",
        },
        {
          id: "rec-edge-4",
          source: "base-case",
          target: "state-convergence",
          relationLabel: "enables",
        },
        {
          id: "rec-edge-5",
          source: "base-case",
          target: "stack-unwinding",
          relationLabel: "triggers",
        },
        {
          id: "rec-edge-6",
          source: "state-convergence",
          target: "overflow-boundary",
          relationLabel: "prevents",
        },
        {
          id: "rec-edge-7",
          source: "base-case",
          target: "overflow-boundary",
          relationLabel: "prevents",
        },
      ],
    },
    examQuestions: [
      {
        id: "rec-q-conceptual",
        type: "conceptual",
        prompt:
          "Trace factorial(3) step by step: what happens on the call stack before and after reaching factorial(0)?",
        expectedPrinciple:
          "Each recursive call pushes a waiting frame onto the call stack until factorial(0) hits the base case and returns 1, allowing suspended frames to unwind and multiply 1 * 1 * 2 * 3 = 6.",
        targetNodeIds: ["call-stack", "base-case", "stack-unwinding"],
      },
      {
        id: "rec-q-edge",
        type: "edge_case",
        prompt:
          "Suppose factorial(n) uses `if (n === 0) return 1` and returns `n * factorial(n - 1)`. What happens when someone calls factorial(-2)?",
        expectedPrinciple:
          "Because -2 bypasses n === 0 and decrements indefinitely (-2, -3, -4...), state never converges to the base case and the call stack overflows unless negative inputs are explicitly guarded.",
        targetNodeIds: ["base-case", "state-convergence", "overflow-boundary"],
      },
      {
        id: "rec-q-transfer",
        type: "transfer",
        prompt:
          "Transfer this recursion model to finding maxDepth(node) of a binary tree: what serves as the base case and what ensures state convergence?",
        expectedPrinciple:
          "Returning 0 when node is null is the base case, and recursing onto node.left and node.right strictly reduces remaining tree height until every path terminates at null.",
        targetNodeIds: ["self-reference", "base-case", "state-convergence"],
      },
    ],
  },
  {
    id: "newtons-third-law",
    title: "Newton's 3rd Law & Motion",
    domain: "Physics",
    summary:
      "Why action-reaction forces share equal magnitude and opposite direction without canceling out, and how single-body net force and mass govern acceleration.",
    initialApprenticePrompt:
      "Wait—if every push creates an equal and opposite push back, shouldn't everything stay frozen in place because the two forces cancel out? Teach me how anything moves at all!",
    sampleFlawedExplanation:
      "Newton's 3rd law says every action has an equal and opposite reaction. That means when two things push against each other, their equal and opposite forces balance out to zero unless the heavier object pushes harder.",
    samplePatchExplanation:
      "Action and reaction forces never cancel each other because they always act on two different objects—Object A feels the force from B, while Object B feels the equal opposite force from A. You determine motion using only the forces acting ON one single object (F_net), and by a = F_net / m, equal force magnitudes produce much larger acceleration on the lighter body.",
    graph: {
      topic: "Newton's 3rd Law & Motion",
      summary:
        "Prerequisite dependency graph explaining mutual interactions, distinct-body force pairs, single-body free-body sums, and mass-dependent acceleration.",
      nodes: [
        {
          id: "force-interaction",
          label: "Force as Mutual Interaction",
          description:
            "A force is a mutual push or pull occurring simultaneously between two interacting bodies, never possessed by one object alone.",
          mastery: "unverified",
          tier: 0,
          evidenceQuotes: [],
        },
        {
          id: "equal-opposite",
          label: "Equal Magnitude & Opposite Direction",
          description:
            "Body A exerts F_AB on Body B while Body B simultaneously exerts F_BA = -F_AB of identical magnitude on Body A.",
          mastery: "unverified",
          tier: 1,
          evidenceQuotes: [],
        },
        {
          id: "distinct-bodies",
          label: "Distinct-Body Force Pairs",
          description:
            "Action and reaction forces always act on two separate bodies and therefore never appear together in the same object's net force sum.",
          mastery: "unverified",
          tier: 1,
          evidenceQuotes: [],
        },
        {
          id: "single-body-net-force",
          label: "Net Force on a Single Body",
          description:
            "Only the vector sum of external forces acting directly ON a given object determines whether that object accelerates.",
          mastery: "unverified",
          tier: 2,
          evidenceQuotes: [],
        },
        {
          id: "f-equals-ma",
          label: "Mass & Acceleration (a = F_net / m)",
          description:
            "Equal interaction force magnitudes cause inversely proportional accelerations depending on each body's mass.",
          mastery: "unverified",
          tier: 2,
          evidenceQuotes: [],
        },
        {
          id: "propulsion-paradox",
          label: "Propulsion & Motion Resolution",
          description:
            "A system accelerates when the forward external reaction force acting on it exceeds resistive forces acting on that same body.",
          mastery: "unverified",
          tier: 3,
          evidenceQuotes: [],
        },
      ],
      edges: [
        {
          id: "phy-edge-1",
          source: "force-interaction",
          target: "equal-opposite",
          relationLabel: "requires",
        },
        {
          id: "phy-edge-2",
          source: "force-interaction",
          target: "distinct-bodies",
          relationLabel: "requires",
        },
        {
          id: "phy-edge-3",
          source: "distinct-bodies",
          target: "single-body-net-force",
          relationLabel: "enables",
        },
        {
          id: "phy-edge-4",
          source: "equal-opposite",
          target: "f-equals-ma",
          relationLabel: "constrains",
        },
        {
          id: "phy-edge-5",
          source: "single-body-net-force",
          target: "f-equals-ma",
          relationLabel: "requires",
        },
        {
          id: "phy-edge-6",
          source: "single-body-net-force",
          target: "propulsion-paradox",
          relationLabel: "enables",
        },
        {
          id: "phy-edge-7",
          source: "f-equals-ma",
          target: "propulsion-paradox",
          relationLabel: "explains",
        },
      ],
    },
    examQuestions: [
      {
        id: "phy-q-conceptual",
        type: "conceptual",
        prompt:
          "If a horse pulls forward on a cart with the exact same force magnitude that the cart pulls backward on the horse, why can the cart still accelerate forward?",
        expectedPrinciple:
          "The horse's pull acts on the cart while the cart's pull acts on the horse. Because they act on distinct bodies, they do not cancel; the cart moves when the forward pull on the cart exceeds friction on the cart.",
        targetNodeIds: [
          "equal-opposite",
          "distinct-bodies",
          "single-body-net-force",
          "propulsion-paradox",
        ],
      },
      {
        id: "phy-q-edge",
        type: "edge_case",
        prompt:
          "A tiny bug collides with the windshield of a massive speeding truck. Which one experiences the greater impact force, and why is the damage so asymmetric?",
        expectedPrinciple:
          "Both experience equal and opposite impact force magnitudes, but by a = F_net / m the bug's tiny mass undergoes enormous acceleration while the heavy truck's velocity barely changes.",
        targetNodeIds: ["equal-opposite", "f-equals-ma"],
      },
      {
        id: "phy-q-transfer",
        type: "transfer",
        prompt:
          "An astronaut floating stationary outside a spacecraft pushes directly against the heavy hull in deep-space vacuum. What happens to both bodies even with no air to push against?",
        expectedPrinciple:
          "The push is a mutual interaction between astronaut and spacecraft acting on distinct masses: the hull pushes the astronaut away at noticeable speed while the far heavier spacecraft recoils slightly in the opposite direction.",
        targetNodeIds: [
          "force-interaction",
          "distinct-bodies",
          "f-equals-ma",
          "propulsion-paradox",
        ],
      },
    ],
  },
];

function createUniqueId(prefix: string): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Instantiates a fresh, Zod-validated demo TeachBackSession from a scenario ID.
 */
export function createSessionFromScenario(
  scenarioId: string,
): TeachBackSession | null {
  const scenario = DEMO_SCENARIOS.find((item) => item.id === scenarioId);
  if (!scenario) {
    return null;
  }

  const now = new Date().toISOString();

  const clonedGraph: KnowledgeGraph = {
    topic: scenario.graph.topic,
    summary: scenario.graph.summary,
    nodes: scenario.graph.nodes.map((node) => ({
      ...node,
      evidenceQuotes: [...node.evidenceQuotes],
    })),
    edges: scenario.graph.edges.map((edge) => ({ ...edge })),
  };

  const clonedQuestions: ExamQuestion[] = scenario.examQuestions.map(
    (question) => ({
      ...question,
      targetNodeIds: [...question.targetNodeIds],
    }),
  );

  const metrics = computeMasteryMetrics(clonedGraph, [], []);

  const session: TeachBackSession = {
    id: createUniqueId(`demo-${scenario.id}`),
    topic: scenario.title,
    sourceText: null,
    mode: "demo",
    graph: clonedGraph,
    taughtRules: [],
    messages: [
      {
        id: createUniqueId("msg"),
        role: "apprentice",
        content: scenario.initialApprenticePrompt,
        timestamp: now,
        affectedNodeIds: [],
      },
    ],
    examQuestions: clonedQuestions,
    examRuns: [],
    misconceptions: [],
    metrics,
    createdAt: now,
    updatedAt: now,
  };

  return TeachBackSessionSchema.parse(session);
}

/**
 * Generates a completed before-and-after showcase session illustrating recovery
 * from flawed mental models (+67% Mastery Delta across Attempt #1 -> Attempt #2).
 */
export function createCompletedShowcaseSession(): TeachBackSession {
  const scenario = DEMO_SCENARIOS.find(
    (item) => item.id === "recursion-base-cases",
  );
  if (!scenario) {
    throw new Error("Expected recursion-base-cases scenario to exist.");
  }

  const now = new Date().toISOString();
  const flawedTimestamp = "2026-12-26T12:00:00.000Z";
  const attempt1Timestamp = "2026-12-26T12:02:00.000Z";
  const patchTimestamp = "2026-12-26T12:04:00.000Z";
  const attempt2Timestamp = "2026-12-26T12:06:00.000Z";

  const flawedQuote =
    "Because each call subtracts 1 from n, it naturally shrinks until JavaScript finishes the math.";
  const patchQuoteBase =
    "First, an explicit base case such as if (n <= 0) return 1 returns immediately without recursing so frames unwind off the call stack.";
  const patchQuoteConvergence =
    "Second, every recursive call must move strictly toward that base case along a finite path while rejecting negative inputs.";

  const nodeQuotes: Readonly<Record<string, string[]>> = {
    "call-stack": [patchQuoteBase],
    "self-reference": [flawedQuote, patchQuoteConvergence],
    "base-case": [flawedQuote, patchQuoteBase],
    "state-convergence": [patchQuoteConvergence],
    "stack-unwinding": [patchQuoteBase],
    "overflow-boundary": [patchQuoteConvergence],
  };

  const graph: KnowledgeGraph = {
    topic: "Recursion & Base Cases (Completed Recovery)",
    summary: scenario.graph.summary,
    nodes: scenario.graph.nodes.map((node) => ({
      ...node,
      mastery: "solid",
      evidenceQuotes: nodeQuotes[node.id] ?? [patchQuoteBase],
    })),
    edges: scenario.graph.edges.map((edge) => ({ ...edge })),
  };

  const examQuestions: ExamQuestion[] = scenario.examQuestions.map(
    (question) => ({
      ...question,
      targetNodeIds: [...question.targetNodeIds],
    }),
  );

  const qConceptual = examQuestions[0];
  const qEdge = examQuestions[1];
  const qTransfer = examQuestions[2];
  if (!qConceptual || !qEdge || !qTransfer) {
    throw new Error("Expected 3 recursion exam questions.");
  }

  const flawedRuleId = "showcase-rule-flawed-1";
  const activeRuleBaseId = "showcase-rule-active-2";
  const activeRuleConvergeId = "showcase-rule-active-3";

  const taughtRules: TeachBackSession["taughtRules"] = [
    {
      id: flawedRuleId,
      ruleText:
        "Recursion repeatedly calls itself with n - 1 and naturally terminates without an explicit base case.",
      sourceQuote: flawedQuote,
      nodeIds: ["self-reference", "base-case"],
      status: "superseded",
      createdAt: flawedTimestamp,
    },
    {
      id: activeRuleBaseId,
      ruleText:
        "An explicit non-recursive base case (e.g., if (n <= 0) return 1) halts recursion and lets stack frames unwind.",
      sourceQuote: patchQuoteBase,
      nodeIds: ["call-stack", "base-case", "stack-unwinding"],
      status: "active",
      createdAt: patchTimestamp,
    },
    {
      id: activeRuleConvergeId,
      ruleText:
        "Every recursive call must move strictly toward the base case on a finite path and guard out-of-domain inputs.",
      sourceQuote: patchQuoteConvergence,
      nodeIds: ["self-reference", "state-convergence", "overflow-boundary"],
      status: "active",
      createdAt: patchTimestamp,
    },
  ];

  const messages: TeachBackSession["messages"] = [
    {
      id: createUniqueId("showcase-msg"),
      role: "apprentice",
      content: scenario.initialApprenticePrompt,
      timestamp: "2026-12-26T11:59:00.000Z",
      affectedNodeIds: [],
    },
    {
      id: createUniqueId("showcase-msg"),
      role: "student",
      content: scenario.sampleFlawedExplanation,
      timestamp: flawedTimestamp,
      affectedNodeIds: ["self-reference", "base-case"],
    },
    {
      id: createUniqueId("showcase-msg"),
      role: "apprentice",
      content:
        "Wait—if I never define a stopping condition, what keeps factorial(0) or factorial(-2) from subtracting forever and blowing up the stack?",
      timestamp: "2026-12-26T12:00:30.000Z",
      affectedNodeIds: ["base-case", "overflow-boundary"],
    },
    {
      id: createUniqueId("showcase-msg"),
      role: "student",
      content: scenario.samplePatchExplanation,
      timestamp: patchTimestamp,
      affectedNodeIds: [
        "call-stack",
        "base-case",
        "state-convergence",
        "stack-unwinding",
        "overflow-boundary",
      ],
    },
    {
      id: createUniqueId("showcase-msg"),
      role: "apprentice",
      content:
        "Aha! Combining an explicit base case guard with strict state convergence means frames stop cleanly and unwind without overflowing.",
      timestamp: "2026-12-26T12:04:30.000Z",
      affectedNodeIds: ["base-case", "state-convergence", "stack-unwinding"],
    },
  ];

  const examRuns: TeachBackSession["examRuns"] = [
    {
      id: "showcase-exam-run-1",
      attemptNumber: 1,
      timestamp: attempt1Timestamp,
      items: [
        {
          questionId: qConceptual.id,
          apprenticeAnswer: qConceptual.expectedPrinciple,
          reasoningSteps: [
            `Retrieved taught rule [${flawedRuleId}].`,
            "Stepped factorial(3) -> factorial(2) -> factorial(1) toward 0.",
          ],
          citedRuleIds: [flawedRuleId],
          passed: true,
          failureReason: null,
        },
        {
          questionId: qEdge.id,
          apprenticeAnswer:
            "Without a base case guard for n <= 0, factorial(-2) decrements to -3, -4 indefinitely until stack overflow.",
          reasoningSteps: [
            `Applied rule [${flawedRuleId}] blindly to negative boundary input.`,
            "No termination branch exists for n <= 0.",
          ],
          citedRuleIds: [flawedRuleId],
          passed: false,
          failureReason:
            "Missing explicit base case boundary guard for zero/negative inputs.",
        },
        {
          questionId: qTransfer.id,
          apprenticeAnswer:
            "I could recurse on node.left and node.right, but my taught rules lack a general termination invariant for null branches.",
          reasoningSteps: [
            `Checked rule [${flawedRuleId}], which only assumed subtracting 1 from numbers.`,
            "Unable to generalize termination check to null tree pointers.",
          ],
          citedRuleIds: [flawedRuleId],
          passed: false,
          failureReason:
            "Overgeneralized numeric decrementing instead of defining explicit base-case convergence.",
        },
      ],
      passedCount: 1,
      totalCount: 3,
      scorePercent: 33,
    },
    {
      id: "showcase-exam-run-2",
      attemptNumber: 2,
      timestamp: attempt2Timestamp,
      items: [
        {
          questionId: qConceptual.id,
          apprenticeAnswer: qConceptual.expectedPrinciple,
          reasoningSteps: [
            `Retrieved active rule [${activeRuleBaseId}].`,
            "Pushed frames for 3, 2, 1 until factorial(0) returned 1 cleanly and unwound.",
          ],
          citedRuleIds: [activeRuleBaseId],
          passed: true,
          failureReason: null,
        },
        {
          questionId: qEdge.id,
          apprenticeAnswer: qEdge.expectedPrinciple,
          reasoningSteps: [
            `Retrieved active rules [${activeRuleBaseId}, ${activeRuleConvergeId}].`,
            "Verified explicit n <= 0 guard and domain check stop non-converging negative calls.",
          ],
          citedRuleIds: [activeRuleBaseId, activeRuleConvergeId],
          passed: true,
          failureReason: null,
        },
        {
          questionId: qTransfer.id,
          apprenticeAnswer: qTransfer.expectedPrinciple,
          reasoningSteps: [
            `Retrieved active rule [${activeRuleConvergeId}].`,
            "Mapped node === null to base case 0 and child subtrees to finite height convergence.",
          ],
          citedRuleIds: [activeRuleConvergeId],
          passed: true,
          failureReason: null,
        },
      ],
      passedCount: 3,
      totalCount: 3,
      scorePercent: 100,
    },
  ];

  const misconceptions: TeachBackSession["misconceptions"] = [
    {
      id: "showcase-diff-boundary",
      questionId: qEdge.id,
      brokenNodeId: "base-case",
      category: "boundary_blindness",
      studentQuote: flawedQuote,
      apprenticeFlawedLogic:
        "Assumed decrementing n - 1 terminates naturally, ignoring negative and zero boundary inputs that bypass the stopping state.",
      correctMentalModel:
        "Every recursive algorithm needs an explicit non-recursive base case (e.g., if (n <= 0) return 1) protecting domain bounds.",
      targetedPatchPrompt:
        "Teach your apprentice an explicit non-recursive base case condition and explain how zero or negative inputs are guarded.",
      resolved: true,
    },
    {
      id: "showcase-diff-transfer",
      questionId: qTransfer.id,
      brokenNodeId: "state-convergence",
      category: "overgeneralization",
      studentQuote: flawedQuote,
      apprenticeFlawedLogic:
        "Overgeneralized numeric subtraction (n - 1) instead of defining structural convergence toward a reachable base case.",
      correctMentalModel:
        "Recursive decomposition must strictly shrink the remaining structure (such as child subtrees toward null) along a finite path.",
      targetedPatchPrompt:
        "Clarify why every recursive step must move strictly toward a reachable base case regardless of data structure.",
      resolved: true,
    },
  ];

  const metrics = computeMasteryMetrics(graph, examRuns, misconceptions);

  return TeachBackSessionSchema.parse({
    id: createUniqueId("showcase-recursion-recovery"),
    topic: "Recursion & Base Cases (Completed Recovery)",
    sourceText: null,
    mode: "demo",
    graph,
    taughtRules,
    messages,
    examQuestions,
    examRuns,
    misconceptions,
    metrics,
    createdAt: flawedTimestamp,
    updatedAt: now,
  });
}
