import { z } from "zod";
import {
  ChatMessageSchema,
  KnowledgeGraphSchema,
  MasteryStateSchema,
  TaughtRuleSchema,
} from "@/types";

/**
 * Input payload accepted by POST /api/teach.
 */
export const TeachRequestSchema = z
  .object({
    topic: z.string().trim().min(2).max(160),
    graph: KnowledgeGraphSchema,
    taughtRules: z.array(TaughtRuleSchema).max(50),
    history: z.array(ChatMessageSchema).max(40),
    studentMessage: z.string().trim().min(2).max(2000),
    targetPatchNodeId: z.string().trim().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.targetPatchNodeId !== undefined) {
      const exists = data.graph.nodes.some(
        (node) => node.id === data.targetPatchNodeId,
      );
      if (!exists) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetPatchNodeId"],
          message: `targetPatchNodeId "${data.targetPatchNodeId}" does not exist in graph.nodes.`,
        });
      }
    }
  });
export type TeachRequest = z.infer<typeof TeachRequestSchema>;

/**
 * Single node mastery state transition backed by an exact student evidence quote.
 */
export const NodeMasteryUpdateSchema = z.object({
  nodeId: z.string().trim().min(1),
  mastery: MasteryStateSchema,
  evidenceQuote: z.string().trim().min(2).max(300),
  rationale: z.string().trim().min(5).max(300),
});
export type NodeMasteryUpdate = z.infer<typeof NodeMasteryUpdateSchema>;

/**
 * Draft rule extracted from the student's explanation before server ID assignment.
 */
export const ExtractedRuleDraftSchema = z.object({
  ruleText: z.string().trim().min(5).max(300),
  sourceQuote: z.string().trim().min(2).max(300),
  nodeIds: z.array(z.string().trim().min(1)).min(1),
  status: z.enum(["active", "flawed"]),
  supersedesRuleIds: z.array(z.string().trim().min(1)).default([]),
});
export type ExtractedRuleDraft = z.infer<typeof ExtractedRuleDraftSchema>;

/**
 * Raw structured output schema produced by Agent 2 (Naive Apprentice).
 */
export const NaiveApprenticePayloadSchema = z.object({
  apprenticeReply: z.string().trim().min(10).max(1200),
  extractedRules: z.array(ExtractedRuleDraftSchema).max(5),
  nodeUpdates: z.array(NodeMasteryUpdateSchema).max(6),
  readyForExamHint: z.boolean(),
});
export type NaiveApprenticePayload = z.infer<
  typeof NaiveApprenticePayloadSchema
>;

/**
 * Full API response envelope returned by POST /api/teach.
 */
export const TeachApiResponseSchema = z.object({
  apprenticeReply: z.string(),
  newRules: z.array(TaughtRuleSchema),
  supersededRuleIds: z.array(z.string()),
  nodeUpdates: z.array(NodeMasteryUpdateSchema),
  updatedGraph: KnowledgeGraphSchema,
  readyForExamHint: z.boolean(),
  mode: z.enum(["live", "deterministic"]),
  modelUsed: z.string(),
  fallbackReason: z.string().optional(),
});
export type TeachApiResponse = z.infer<typeof TeachApiResponseSchema>;
