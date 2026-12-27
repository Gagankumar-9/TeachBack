import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GET } from "@/app/api/status/route";
import {
  DEFAULT_GEMINI_MODEL,
  generateStructuredJson,
  getAiMode,
  isLiveAiConfigured,
  type RawJsonInvoker,
} from "@/lib/ai/provider";

const SampleOutputSchema = z.object({
  concept: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

type SampleOutput = z.infer<typeof SampleOutputSchema>;

function fallbackOutput(): SampleOutput {
  return {
    concept: "Base Case",
    confidence: 0.75,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AI provider configuration & status", () => {
  it("reports deterministic mode when GEMINI_API_KEY is unset or whitespace", () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(isLiveAiConfigured()).toBe(false);
    expect(getAiMode()).toBe("deterministic");

    vi.stubEnv("GEMINI_API_KEY", "   ");
    expect(isLiveAiConfigured()).toBe(false);
    expect(getAiMode()).toBe("deterministic");
  });

  it("returns deterministic fallback data without invoking live AI when GEMINI_API_KEY is unset", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const spyInvoker = vi.fn<RawJsonInvoker>(async () =>
      JSON.stringify({ concept: "Live", confidence: 1 }),
    );

    const result = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze base case.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      rawInvoker: spyInvoker,
    });

    expect(spyInvoker).not.toHaveBeenCalled();
    expect(result).toEqual({
      data: { concept: "Base Case", confidence: 0.75 },
      mode: "deterministic",
      modelUsed: "deterministic-engine",
    });
  });

  it("returns live mode and parsed data when live invoker yields valid JSON (even inside markdown fences)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const validInvoker: RawJsonInvoker = async () =>
      "```json\n{\"concept\": \"State Convergence\", \"confidence\": 0.92}\n```";

    const result = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze recursion.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      rawInvoker: validInvoker,
    });

    expect(result).toEqual({
      data: { concept: "State Convergence", confidence: 0.92 },
      mode: "live",
      modelUsed: DEFAULT_GEMINI_MODEL,
    });
  });

  it("gracefully falls back to deterministic mode with fallbackReason on malformed JSON", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const malformedInvoker: RawJsonInvoker = async () =>
      "{ concept: 'broken json";

    const result = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze recursion.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      rawInvoker: malformedInvoker,
    });

    expect(result.mode).toBe("deterministic");
    expect(result.modelUsed).toBe("deterministic-engine");
    expect(result.data).toEqual({ concept: "Base Case", confidence: 0.75 });
    expect(result.fallbackReason).toBe("AI returned invalid JSON");
  });

  it("gracefully falls back to deterministic mode with fallbackReason on schema-invalid JSON or timeout", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const schemaInvalidInvoker: RawJsonInvoker = async () =>
      JSON.stringify({ concept: "", confidence: 5 });

    const schemaResult = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze recursion.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      rawInvoker: schemaInvalidInvoker,
    });

    expect(schemaResult.mode).toBe("deterministic");
    expect(schemaResult.modelUsed).toBe("deterministic-engine");
    expect(schemaResult.data).toEqual({ concept: "Base Case", confidence: 0.75 });
    expect(schemaResult.fallbackReason).toBe("AI output failed schema validation");

    const slowInvoker: RawJsonInvoker = () =>
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(JSON.stringify({ concept: "Late", confidence: 0.5 }));
        }, 200);
      });

    const timeoutResult = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze recursion.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      timeoutMs: 15,
      rawInvoker: slowInvoker,
    });

    expect(timeoutResult.mode).toBe("deterministic");
    expect(timeoutResult.modelUsed).toBe("deterministic-engine");
    expect(timeoutResult.data).toEqual({ concept: "Base Case", confidence: 0.75 });
    expect(timeoutResult.fallbackReason).toBe("AI request timed out");
  });

  it("scrubs raw upstream exception URLs and secrets from fallbackReason", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const leakyErrorInvoker: RawJsonInvoker = async () => {
      throw new Error(
        "Request failed for https://generativelanguage.googleapis.com/v1?key=AIzaLeakySecretKey999",
      );
    };

    const result = await generateStructuredJson({
      systemPrompt: "Return JSON.",
      userPrompt: "Analyze recursion.",
      schema: SampleOutputSchema,
      fallback: fallbackOutput,
      rawInvoker: leakyErrorInvoker,
    });

    expect(result.mode).toBe("deterministic");
    expect(result.fallbackReason).toBe("AI provider request failed");
    expect(result.fallbackReason).not.toContain("AIzaLeakySecretKey999");
    expect(result.fallbackReason).not.toContain("googleapis.com");
  });
});

describe("GET /api/status", () => {
  it("returns HTTP 200 with aiMode and model while never exposing GEMINI_API_KEY", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const offlineResponse = await GET();
    expect(offlineResponse.status).toBe(200);
    expect(await offlineResponse.json()).toEqual({
      status: "ok",
      aiMode: "deterministic",
      model: DEFAULT_GEMINI_MODEL,
    });

    const secretToken = "AIzaTestSecretKeyDoNotExpose";
    vi.stubEnv("GEMINI_API_KEY", secretToken);
    const liveResponse = await GET();
    expect(liveResponse.status).toBe(200);

    const rawBody = await liveResponse.text();
    expect(rawBody).not.toContain(secretToken);
    expect(rawBody).not.toContain("GEMINI_API_KEY");
    expect(JSON.parse(rawBody)).toEqual({
      status: "ok",
      aiMode: "live",
      model: DEFAULT_GEMINI_MODEL,
    });
  });
});
