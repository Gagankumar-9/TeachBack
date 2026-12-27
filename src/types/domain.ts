import { z } from "zod";

/**
 * Diagnostic mastery states for each prerequisite concept node.
 */
export const MasteryStateSchema = z.enum([
  "unverified",
  "solid",
  "shaky",
  "flawed",
]);
export type MasteryState = z.infer<typeof MasteryStateSchema>;

/**
 * Single concept node in the prerequisite knowledge DAG.
 */
export const KnowledgeNodeSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  description: z.string().trim().min(1),
  mastery: MasteryStateSchema,
  tier: z.number().int().min(0).max(4),
  evidenceQuotes: z.array(z.string()),
});
export type KnowledgeNode = z.infer<typeof KnowledgeNodeSchema>;

/**
 * Directed prerequisite dependency edge connecting two concept nodes.
 */
export const KnowledgeEdgeSchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1),
  target: z.string().trim().min(1),
  relationLabel: z.string().trim().min(1),
});
export type KnowledgeEdge = z.infer<typeof KnowledgeEdgeSchema>;

/**
 * Topic prerequisite knowledge graph containing at least three concept nodes.
 */
export const KnowledgeGraphSchema = z.object({
  topic: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  nodes: z.array(KnowledgeNodeSchema).min(3),
  edges: z.array(KnowledgeEdgeSchema),
});
export type KnowledgeGraph = z.infer<typeof KnowledgeGraphSchema>;

/**
 * Lifecycle state of a rule extracted from student teaching explanations.
 */
export const TaughtRuleStatusSchema = z.enum([
  "active",
  "superseded",
  "flawed",
]);
export type TaughtRuleStatus = z.infer<typeof TaughtRuleStatusSchema>;

/**
 * Explicit principle or heuristic learned by the apprentice from student input.
 */
export const TaughtRuleSchema = z.object({
  id: z.string().trim().min(1),
  ruleText: z.string().trim().min(1),
  sourceQuote: z.string().trim().min(1),
  nodeIds: z.array(z.string().trim().min(1)),
  status: TaughtRuleStatusSchema,
  createdAt: z.string().trim().min(1),
});
export type TaughtRule = z.infer<typeof TaughtRuleSchema>;

/**
 * Participant roles inside the TeachBack dialogue stream.
 */
export const ChatMessageRoleSchema = z.enum(["student", "apprentice", "system"]);
export type ChatMessageRole = z.infer<typeof ChatMessageRoleSchema>;

/**
 * Single conversational turn between the student and the AI apprentice.
 */
export const ChatMessageSchema = z.object({
  id: z.string().trim().min(1),
  role: ChatMessageRoleSchema,
  content: z.string().trim().min(1),
  timestamp: z.string().trim().min(1),
  affectedNodeIds: z.array(z.string().trim().min(1)),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

/**
 * Probe category for adversarial exam generation.
 */
export const ExamQuestionTypeSchema = z.enum([
  "conceptual",
  "edge_case",
  "transfer",
]);
export type ExamQuestionType = z.infer<typeof ExamQuestionTypeSchema>;

/**
 * Diagnostic exam question used to test what the apprentice truly learned.
 */
export const ExamQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: ExamQuestionTypeSchema,
  prompt: z.string().trim().min(1),
  expectedPrinciple: z.string().trim().min(1),
  targetNodeIds: z.array(z.string().trim().min(1)),
});
export type ExamQuestion = z.infer<typeof ExamQuestionSchema>;

/**
 * Apprentice's attempt and grading outcome for a single exam question.
 */
export const ExamAttemptItemSchema = z.object({
  questionId: z.string().trim().min(1),
  apprenticeAnswer: z.string().trim().min(1),
  reasoningSteps: z.array(z.string().trim().min(1)),
  citedRuleIds: z.array(z.string().trim().min(1)),
  passed: z.boolean(),
  failureReason: z.string().trim().min(1).nullable(),
});
export type ExamAttemptItem = z.infer<typeof ExamAttemptItemSchema>;

/**
 * Complete exam execution snapshot for tracking learning progress across attempts.
 */
export const ExamRunSchema = z.object({
  id: z.string().trim().min(1),
  attemptNumber: z.number().int().min(1),
  timestamp: z.string().trim().min(1),
  items: z.array(ExamAttemptItemSchema),
  passedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  scorePercent: z.number().min(0).max(100),
});
export type ExamRun = z.infer<typeof ExamRunSchema>;

/**
 * Five-part taxonomy classifying root causes of student misconceptions.
 */
export const MisconceptionCategorySchema = z.enum([
  "missing_prerequisite",
  "overgeneralization",
  "causal_reversal",
  "boundary_blindness",
  "surface_memorization",
]);
export type MisconceptionCategory = z.infer<typeof MisconceptionCategorySchema>;

/**
 * Structured misconception diff tying a failed exam answer back to the student's flawed rule.
 */
export const MisconceptionDiffSchema = z.object({
  id: z.string().trim().min(1),
  questionId: z.string().trim().min(1),
  brokenNodeId: z.string().trim().min(1),
  category: MisconceptionCategorySchema,
  studentQuote: z.string().trim().min(1),
  apprenticeFlawedLogic: z.string().trim().min(1),
  correctMentalModel: z.string().trim().min(1),
  targetedPatchPrompt: z.string().trim().min(1),
  resolved: z.boolean(),
});
export type MisconceptionDiff = z.infer<typeof MisconceptionDiffSchema>;

/**
 * Deterministic diagnostic metrics contrasting surface exam score against verified mastery.
 */
export const MasteryMetricsSchema = z.object({
  surfaceAccuracyPercent: z.number().min(0).max(100),
  trueUnderstandingPercent: z.number().min(0).max(100),
  masteryDeltaPercent: z.number().min(-100).max(100),
  solidNodesCount: z.number().int().min(0),
  shakyNodesCount: z.number().int().min(0),
  flawedNodesCount: z.number().int().min(0),
  unverifiedNodesCount: z.number().int().min(0),
  totalNodesCount: z.number().int().min(0),
});
export type MasteryMetrics = z.infer<typeof MasteryMetricsSchema>;

/**
 * Execution mode for a TeachBack workspace session.
 */
export const SessionModeSchema = z.enum(["live", "demo"]);
export type SessionMode = z.infer<typeof SessionModeSchema>;

/**
 * End-to-end persistent state of a TeachBack reverse-tutoring session.
 */
export const TeachBackSessionSchema = z.object({
  id: z.string().trim().min(1),
  topic: z.string().trim().min(1),
  sourceText: z.string().nullable(),
  mode: SessionModeSchema,
  graph: KnowledgeGraphSchema,
  taughtRules: z.array(TaughtRuleSchema),
  messages: z.array(ChatMessageSchema),
  examQuestions: z.array(ExamQuestionSchema),
  examRuns: z.array(ExamRunSchema),
  misconceptions: z.array(MisconceptionDiffSchema),
  metrics: MasteryMetricsSchema,
  createdAt: z.string().trim().min(1),
  updatedAt: z.string().trim().min(1),
});
export type TeachBackSession = z.infer<typeof TeachBackSessionSchema>;
