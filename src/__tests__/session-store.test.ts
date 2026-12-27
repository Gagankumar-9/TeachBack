import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSessionFromScenario,
  DEMO_SCENARIOS,
} from "@/data/demo-scenarios";
import { validateGraphIsDAG } from "@/lib/domain-utils";
import {
  ACTIVE_SESSION_STORAGE_KEY,
  clearAllSessions,
  deleteSession,
  getActiveSession,
  loadAllSessions,
  saveSession,
  SESSIONS_STORAGE_KEY,
  setActiveSessionId,
} from "@/lib/session-store";
import { TeachBackSessionSchema } from "@/types";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (typeof window !== "undefined") {
    window.localStorage.clear();
  }
});

describe("DEMO_SCENARIOS & createSessionFromScenario", () => {
  it("contains both Recursion & Base Cases and Newton's 3rd Law scenarios with sample explanations", () => {
    expect(DEMO_SCENARIOS).toHaveLength(2);
    expect(DEMO_SCENARIOS.map((s) => s.title)).toEqual([
      "Recursion & Base Cases",
      "Newton's 3rd Law & Motion",
    ]);

    for (const scenario of DEMO_SCENARIOS) {
      expect(scenario.sampleFlawedExplanation.trim().length).toBeGreaterThan(20);
      expect(scenario.samplePatchExplanation.trim().length).toBeGreaterThan(20);
    }
  });

  it("creates schema-valid sessions with valid prerequisite DAGs for every demo scenario", () => {
    for (const scenario of DEMO_SCENARIOS) {
      const session = createSessionFromScenario(scenario.id);
      expect(session).not.toBeNull();
      if (!session) {
        continue;
      }

      const parsed = TeachBackSessionSchema.safeParse(session);
      expect(parsed.success).toBe(true);

      const dagResult = validateGraphIsDAG(session.graph);
      expect(dagResult.valid).toBe(true);
      expect(dagResult.errors).toEqual([]);

      expect(session.mode).toBe("demo");
      expect(session.messages).toHaveLength(1);
      expect(session.messages[0]?.role).toBe("apprentice");
      expect(session.metrics.totalNodesCount).toBe(session.graph.nodes.length);
      expect(session.metrics.unverifiedNodesCount).toBe(session.graph.nodes.length);
    }
  });

  it("has exactly 3 exam questions covering conceptual, edge_case, and transfer in every scenario", () => {
    for (const scenario of DEMO_SCENARIOS) {
      expect(scenario.examQuestions).toHaveLength(3);
      const types = scenario.examQuestions.map((question) => question.type).sort();
      expect(types).toEqual(["conceptual", "edge_case", "transfer"]);
    }
  });

  it("returns null for an unknown scenario ID", () => {
    expect(createSessionFromScenario("non-existent-scenario")).toBeNull();
  });
});

describe("session-store persistence & resilience", () => {
  it("supports save, load, active selection, upsert, delete, and clear operations", () => {
    const first = createSessionFromScenario("recursion-base-cases");
    const second = createSessionFromScenario("newtons-third-law");
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    if (!first || !second) {
      return;
    }

    saveSession(first);
    expect(loadAllSessions()).toHaveLength(1);
    expect(getActiveSession()?.id).toBe(first.id);

    saveSession(second);
    expect(loadAllSessions()).toHaveLength(2);
    expect(getActiveSession()?.id).toBe(second.id);

    setActiveSessionId(first.id);
    expect(getActiveSession()?.id).toBe(first.id);

    // Upsert existing session without duplicating
    saveSession({ ...first, topic: "Recursion Updated" });
    const allAfterUpsert = loadAllSessions();
    expect(allAfterUpsert).toHaveLength(2);
    expect(
      allAfterUpsert.find((item) => item.id === first.id)?.topic,
    ).toBe("Recursion Updated");
    expect(getActiveSession()?.id).toBe(first.id);

    // Deleting active session removes it and clears active pointer
    deleteSession(first.id);
    expect(loadAllSessions()).toHaveLength(1);
    expect(getActiveSession()).toBeNull();

    // Clearing removes all remaining sessions and active key
    setActiveSessionId(second.id);
    expect(getActiveSession()?.id).toBe(second.id);
    clearAllSessions();
    expect(loadAllSessions()).toEqual([]);
    expect(getActiveSession()).toBeNull();
    expect(window.localStorage.getItem(SESSIONS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("handles malformed JSON, non-array payloads, and mixed valid/corrupted entries without crashing", () => {
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, "{not-valid-json");
    expect(loadAllSessions()).toEqual([]);

    window.localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify({ unexpected: "object" }),
    );
    expect(loadAllSessions()).toEqual([]);

    const validSession = createSessionFromScenario("recursion-base-cases");
    expect(validSession).not.toBeNull();
    if (!validSession) {
      return;
    }

    const corruptedEntry = {
      id: "broken-session",
      topic: "",
      graph: { nodes: [], edges: [] },
    };

    window.localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify([corruptedEntry, validSession, "invalid-string"]),
    );

    const recovered = loadAllSessions();
    expect(recovered).toHaveLength(1);
    expect(recovered[0]?.id).toBe(validSession.id);
  });

  it("safely no-ops and returns defaults during SSR when window is undefined", () => {
    const validSession = createSessionFromScenario("newtons-third-law");
    expect(validSession).not.toBeNull();
    if (!validSession) {
      return;
    }

    vi.stubGlobal("window", undefined);

    expect(loadAllSessions()).toEqual([]);
    expect(getActiveSession()).toBeNull();
    expect(() => saveSession(validSession)).not.toThrow();
    expect(() => setActiveSessionId(validSession.id)).not.toThrow();
    expect(() => deleteSession(validSession.id)).not.toThrow();
    expect(() => clearAllSessions()).not.toThrow();
  });

  it("degrades gracefully without throwing when localStorage raises QuotaExceededError or SecurityError", () => {
    const validSession = createSessionFromScenario("recursion-base-cases");
    expect(validSession).not.toBeNull();
    if (!validSession) {
      return;
    }

    const quotaError = new DOMException(
      "Storage quota exceeded",
      "QuotaExceededError",
    );
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quotaError;
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });

    expect(() => saveSession(validSession)).not.toThrow();
    expect(() => setActiveSessionId(validSession.id)).not.toThrow();
    expect(() => deleteSession(validSession.id)).not.toThrow();
    expect(() => clearAllSessions()).not.toThrow();
  });
});
