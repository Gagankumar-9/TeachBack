import { z } from "zod";
import { validateGraphIsDAG } from "@/lib/domain-utils";
import {
  ExamQuestionSchema,
  ExamRunSchema,
  KnowledgeGraphSchema,
  MasteryMetricsSchema,
  MisconceptionCategorySchema,
  MisconceptionDiffSchema,
  TaughtRuleSchema,
} from "@/types";

/**
 * Input payload accepted by POST /api/diagnose.
 */
export const DiagnoseRequestSchema = z
  .object({
    topic: z.string().trim().min(2).max(160),
    graph: KnowledgeGraphSchema,
    taughtRules: z.array(TaughtRuleSchema).max(50),
    examQuestions: z.array(ExamQuestionSchema).min(1).max(5),
    examRun: ExamRunSchema,
    previousExamRuns: z.array(ExamRunSchema).max(20).default([]),
    existingMisconceptions: z.array(MisconceptionDiffSchema).max(50).default([]),
  })
  .superRefine((data, ctx) => {
    const dagValidation = validateGraphIsDAG(data.graph);
    if (!dagValidation.valid) {
      for (const errorMessage of dagValidation.errors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["graph"],
          message: errorMessage,
        });
      }
    }

    const nodeIdSet = new Set(data.graph.nodes.map((node) => node.id));
    const questionIdSet = new Set<string>();

    data.examQuestions.forEach((question, questionIndex) => {
      if (questionIdSet.has(question.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["examQuestions", questionIndex, "id"],
          message: `Duplicate exam question ID "${question.id}".`,
        });
      } else {
        questionIdSet.add(question.id);
      }

      question.targetNodeIds.forEach((targetNodeId, targetIndex) => {
        if (!nodeIdSet.has(targetNodeId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["examQuestions", questionIndex, "targetNodeIds", targetIndex],
            message: `Exam question "${question.id}" references unknown node ID "${targetNodeId}".`,
          });
        }
      });
    });

    data.examRun.items.forEach((item, itemIndex) => {
      if (!questionIdSet.has(item.questionId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["examRun", "items", itemIndex, "questionId"],
          message: `Exam run item references unknown questionId "${item.questionId}".`,
        });
      }
    });
  });
export type DiagnoseRequest = z.infer<typeof DiagnoseRequestSchema>;
export type DiagnoseRequestInput = z.input<typeof DiagnoseRequestSchema>;

/**
 * Raw structured misconception diff generated for a single failed exam question.
 */
export const DiagnosticianDraftDiffSchema = z.object({
  questionId: z.string().trim().min(1),
  brokenNodeId: z.string().trim().min(1),
  category: MisconceptionCategorySchema,
  studentQuote: z.string().trim().min(2).max(400),
  apprenticeFlawedLogic: z.string().trim().min(10).max(500),
  correctMentalModel: z.string().trim().min(10).max(500),
  targetedPatchPrompt: z.string().trim().min(10).max(300),
});
export type DiagnosticianDraftDiff = z.infer<
  typeof DiagnosticianDraftDiffSchema
>;

/**
 * Raw structured output payload produced by Agent 4 (Misconception Diagnostician).
 */
export const DiagnosticianPayloadSchema = z.object({
  diffs: z.array(DiagnosticianDraftDiffSchema).max(5),
});
export type DiagnosticianPayload = z.infer<typeof DiagnosticianPayloadSchema>;

/**
 * Full API response envelope returned by POST /api/diagnose.
 */
export const DiagnoseApiResponseSchema = z.object({
  newMisconceptions: z.array(MisconceptionDiffSchema),
  resolvedMisconceptionIds: z.array(z.string()),
  allMisconceptions: z.array(MisconceptionDiffSchema),
  updatedGraph: KnowledgeGraphSchema,
  metrics: MasteryMetricsSchema,
  mode: z.enum(["live", "deterministic"]),
  modelUsed: z.string(),
  fallbackReason: z.string().optional(),
});
export type DiagnoseApiResponse = z.infer<typeof DiagnoseApiResponseSchema>;
