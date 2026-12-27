import { z } from "zod";
import { validateGraphIsDAG } from "@/lib/domain-utils";
import {
  ExamAttemptItemSchema,
  ExamQuestionSchema,
  ExamRunSchema,
  KnowledgeGraphSchema,
  TaughtRuleSchema,
} from "@/types";

/**
 * Input payload accepted by POST /api/exam.
 */
export const ExamRequestSchema = z
  .object({
    topic: z.string().trim().min(2).max(160),
    graph: KnowledgeGraphSchema,
    taughtRules: z.array(TaughtRuleSchema).max(50),
    examQuestions: z.array(ExamQuestionSchema).min(1).max(5),
    attemptNumber: z.number().int().min(1).max(50),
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
    const seenQuestionIds = new Set<string>();

    data.examQuestions.forEach((question, questionIndex) => {
      if (seenQuestionIds.has(question.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["examQuestions", questionIndex, "id"],
          message: `Duplicate exam question ID "${question.id}".`,
        });
      } else {
        seenQuestionIds.add(question.id);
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
  });
export type ExamRequest = z.infer<typeof ExamRequestSchema>;

/**
 * Raw structured output payload produced by Agent 3 (Constrained Exam Solver).
 */
export const ExamSolverPayloadSchema = z.object({
  items: z.array(ExamAttemptItemSchema).min(1).max(5),
});
export type ExamSolverPayload = z.infer<typeof ExamSolverPayloadSchema>;

/**
 * Full API response envelope returned by POST /api/exam.
 */
export const ExamApiResponseSchema = z.object({
  examRun: ExamRunSchema,
  mode: z.enum(["live", "deterministic"]),
  modelUsed: z.string(),
  fallbackReason: z.string().optional(),
});
export type ExamApiResponse = z.infer<typeof ExamApiResponseSchema>;
