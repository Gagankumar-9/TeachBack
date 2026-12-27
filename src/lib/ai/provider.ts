import { GoogleGenAI } from "@google/genai";
import type { z } from "zod";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_TIMEOUT_MS = 20_000;
const DETERMINISTIC_MODEL_ID = "deterministic-engine";

export type AiExecutionMode = "live" | "deterministic";

export interface StructuredAiResult<T> {
  data: T;
  mode: AiExecutionMode;
  modelUsed: string;
  fallbackReason?: string;
}

export type RawJsonInvoker = (params: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}) => Promise<string | undefined>;

export interface GenerateStructuredJsonOptions<T> {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  fallback: () => T;
  model?: string;
  temperature?: number;
  timeoutMs?: number;
  rawInvoker?: RawJsonInvoker;
}

/**
 * Checks whether a non-empty server-side Gemini API key is configured.
 */
export function isLiveAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/**
 * Reports whether the server will execute live Gemini calls or deterministic fallback.
 */
export function getAiMode(): AiExecutionMode {
  return isLiveAiConfigured() ? "live" : "deterministic";
}

/**
 * Removes surrounding markdown code fences (e.g., ```json ... ```) if present.
 */
export function stripMarkdownCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match?.[1]?.trim() ?? trimmed;
}

class AiTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`AI request timed out after ${timeoutMs}ms.`);
    this.name = "AiTimeoutError";
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new AiTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

async function invokeGeminiModel(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<string | undefined> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const response = await ai.models.generateContent({
    model: params.model,
    contents: params.userPrompt,
    config: {
      systemInstruction: params.systemPrompt,
      responseMimeType: "application/json",
      ...(params.temperature !== undefined
        ? { temperature: params.temperature }
        : {}),
    },
  });

  return response.text;
}

function buildDeterministicResult<T>(
  schema: z.ZodType<T>,
  fallback: () => T,
  fallbackReason?: string,
): StructuredAiResult<T> {
  const data = schema.parse(fallback());
  return {
    data,
    mode: "deterministic",
    modelUsed: DETERMINISTIC_MODEL_ID,
    ...(fallbackReason !== undefined ? { fallbackReason } : {}),
  };
}

/**
 * Executes a structured JSON generation request against Gemini with strict Zod
 * validation and automatic fallback to a deterministic local engine.
 * Server-only module: never import from client components.
 */
export async function generateStructuredJson<T>(
  options: GenerateStructuredJsonOptions<T>,
): Promise<StructuredAiResult<T>> {
  const {
    systemPrompt,
    userPrompt,
    schema,
    fallback,
    model = DEFAULT_GEMINI_MODEL,
    temperature,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    rawInvoker,
  } = options;

  if (!isLiveAiConfigured()) {
    return buildDeterministicResult(schema, fallback);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";

  try {
    const invocation = rawInvoker
      ? rawInvoker({
          model,
          systemPrompt,
          userPrompt,
          ...(temperature !== undefined ? { temperature } : {}),
        })
      : invokeGeminiModel({
          apiKey,
          model,
          systemPrompt,
          userPrompt,
          ...(temperature !== undefined ? { temperature } : {}),
        });

    const rawText = await withTimeout(invocation, timeoutMs);
    if (typeof rawText !== "string" || rawText.trim().length === 0) {
      return buildDeterministicResult(
        schema,
        fallback,
        "AI returned empty response",
      );
    }

    const cleanedJson = stripMarkdownCodeFences(rawText);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleanedJson);
    } catch {
      return buildDeterministicResult(
        schema,
        fallback,
        "AI returned invalid JSON",
      );
    }

    const validation = schema.safeParse(parsedJson);
    if (!validation.success) {
      return buildDeterministicResult(
        schema,
        fallback,
        "AI output failed schema validation",
      );
    }

    return {
      data: validation.data,
      mode: "live",
      modelUsed: model,
    };
  } catch (error) {
    const reason =
      error instanceof AiTimeoutError
        ? "AI request timed out"
        : "AI provider request failed";
    return buildDeterministicResult(schema, fallback, reason);
  }
}
