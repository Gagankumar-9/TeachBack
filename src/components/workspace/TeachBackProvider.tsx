"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { z } from "zod";
import {
  createCompletedShowcaseSession,
  createSessionFromScenario,
} from "@/data/demo-scenarios";
import { GraphApiResponseSchema } from "@/lib/ai/agents/graph-architect-schemas";
import { createUniqueEntityId } from "@/lib/ai/agents/prompt-utils";
import { computeMasteryMetrics } from "@/lib/domain-utils";
import {
  ACTIVE_SESSION_STORAGE_KEY,
  deleteSession,
  getActiveSession,
  loadAllSessions,
  saveSession,
  SESSIONS_STORAGE_KEY,
  setActiveSessionId,
} from "@/lib/session-store";
import { TeachBackSessionSchema, type TeachBackSession } from "@/types";

export type WorkspaceTab = "teach" | "exam" | "autopsy" | "dashboard";

export interface AiStatusState {
  loading: boolean;
  aiMode: "live" | "deterministic";
  model: string;
  reachable: boolean;
}

export interface TeachBackContextValue {
  sessions: TeachBackSession[];
  activeSession: TeachBackSession | null;
  activeTab: WorkspaceTab;
  selectedNodeId: string | null;
  patchTargetNodeId: string | null;
  aiStatus: AiStatusState;
  isHydrated: boolean;
  isGeneratingGraph: boolean;
  errorMessage: string | null;
  launchDemoScenario: (scenarioId: string) => void;
  launchCompletedShowcase: () => void;
  createCustomSession: (topic: string, sourceText?: string) => Promise<boolean>;
  selectSession: (sessionId: string) => void;
  removeSession: (sessionId: string) => void;
  updateActiveSession: (
    updater: (current: TeachBackSession) => TeachBackSession,
  ) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  setSelectedNodeId: (nodeId: string | null) => void;
  setPatchTargetNodeId: (nodeId: string | null) => void;
  clearError: () => void;
}

const DEFAULT_AI_STATUS: AiStatusState = {
  loading: true,
  aiMode: "deterministic",
  model: "gemini-2.5-flash",
  reachable: false,
};

const StatusResponseSchema = z.object({
  status: z.literal("ok"),
  aiMode: z.enum(["live", "deterministic"]),
  model: z.string().min(1),
});

const ErrorPayloadSchema = z.object({
  error: z.string().min(1),
});

interface PersistedSnapshot {
  sessions: TeachBackSession[];
  activeSession: TeachBackSession | null;
}

const SERVER_PERSISTED_SNAPSHOT: PersistedSnapshot = {
  sessions: [],
  activeSession: null,
};

const storeListeners = new Set<() => void>();
let cachedRawSessions: string | null = null;
let cachedRawActiveId: string | null = null;
let cachedSnapshot: PersistedSnapshot = SERVER_PERSISTED_SNAPSHOT;
let volatileFallbackSession: TeachBackSession | null = null;

function readStorageKeySafe(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function getPersistedSnapshot(): PersistedSnapshot {
  if (typeof window === "undefined") {
    return SERVER_PERSISTED_SNAPSHOT;
  }

  const rawSessions = readStorageKeySafe(SESSIONS_STORAGE_KEY);
  const rawActiveId = readStorageKeySafe(ACTIVE_SESSION_STORAGE_KEY);

  if (
    rawSessions === cachedRawSessions &&
    rawActiveId === cachedRawActiveId &&
    volatileFallbackSession === null
  ) {
    return cachedSnapshot;
  }

  const loadedSessions = loadAllSessions();
  const loadedActive = getActiveSession();

  if (volatileFallbackSession !== null) {
    const existsInStorage = loadedSessions.some(
      (item) => item.id === volatileFallbackSession?.id,
    );
    if (existsInStorage) {
      volatileFallbackSession = null;
    } else {
      const mergedSessions = [
        volatileFallbackSession,
        ...loadedSessions.filter(
          (item) => item.id !== volatileFallbackSession?.id,
        ),
      ];
      cachedRawSessions = rawSessions;
      cachedRawActiveId = rawActiveId;
      cachedSnapshot = {
        sessions: mergedSessions,
        activeSession: volatileFallbackSession,
      };
      return cachedSnapshot;
    }
  }

  cachedRawSessions = rawSessions;
  cachedRawActiveId = rawActiveId;
  cachedSnapshot = {
    sessions: loadedSessions,
    activeSession: loadedActive,
  };
  return cachedSnapshot;
}

function getServerPersistedSnapshot(): PersistedSnapshot {
  return SERVER_PERSISTED_SNAPSHOT;
}

function subscribeToSessionStore(listener: () => void): () => void {
  storeListeners.add(listener);

  const handleStorageEvent = (event: StorageEvent): void => {
    if (
      event.key === null ||
      event.key === SESSIONS_STORAGE_KEY ||
      event.key === ACTIVE_SESSION_STORAGE_KEY
    ) {
      listener();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }

  return () => {
    storeListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
}

function notifySessionStoreListeners(): void {
  // Invalidate cache keys so listeners always observe fresh state after mutations.
  cachedRawSessions = null;
  cachedRawActiveId = null;
  for (const listener of storeListeners) {
    listener();
  }
}

function subscribeHydration(): () => void {
  return () => {};
}

function getClientHydrated(): boolean {
  return true;
}

function getServerHydrated(): boolean {
  return false;
}

function persistSessionSafely(session: TeachBackSession): void {
  const validated = TeachBackSessionSchema.parse({
    ...session,
    updatedAt: new Date().toISOString(),
  });
  saveSession(validated);

  // If browser storage blocked writes or hit quota, preserve session in memory for this tab.
  const persisted = getActiveSession();
  if (!persisted || persisted.id !== validated.id) {
    volatileFallbackSession = validated;
  } else {
    volatileFallbackSession = null;
  }
  notifySessionStoreListeners();
}

const TeachBackContext = createContext<TeachBackContextValue | null>(null);

export interface TeachBackProviderProps {
  children: ReactNode;
}

export function TeachBackProvider({ children }: TeachBackProviderProps) {
  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    getClientHydrated,
    getServerHydrated,
  );

  const persistedSnapshot = useSyncExternalStore(
    subscribeToSessionStore,
    getPersistedSnapshot,
    getServerPersistedSnapshot,
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("teach");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [patchTargetNodeId, setPatchTargetNodeId] = useState<string | null>(
    null,
  );
  const [aiStatus, setAiStatus] = useState<AiStatusState>(DEFAULT_AI_STATUS);
  const [isGeneratingGraph, setIsGeneratingGraph] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function probeAiStatus(): Promise<void> {
      try {
        const response = await fetch("/api/status", {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Status check returned HTTP ${response.status}`);
        }

        const rawJson: unknown = await response.json();
        const parsed = StatusResponseSchema.safeParse(rawJson);

        if (cancelled) {
          return;
        }

        if (parsed.success) {
          setAiStatus({
            loading: false,
            aiMode: parsed.data.aiMode,
            model: parsed.data.model,
            reachable: true,
          });
        } else {
          setAiStatus({
            loading: false,
            aiMode: "deterministic",
            model: "gemini-2.5-flash",
            reachable: false,
          });
        }
      } catch {
        if (cancelled) {
          return;
        }
        setAiStatus({
          loading: false,
          aiMode: "deterministic",
          model: "gemini-2.5-flash",
          reachable: false,
        });
      }
    }

    void probeAiStatus();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const launchDemoScenario = useCallback((scenarioId: string) => {
    const created = createSessionFromScenario(scenarioId);
    if (!created) {
      setErrorMessage(`Unknown demo scenario "${scenarioId}".`);
      return;
    }

    persistSessionSafely(created);
    setSelectedNodeId(null);
    setPatchTargetNodeId(null);
    setActiveTab("teach");
    setErrorMessage(null);
  }, []);

  const launchCompletedShowcase = useCallback(() => {
    const showcase = createCompletedShowcaseSession();
    persistSessionSafely(showcase);
    setSelectedNodeId(null);
    setPatchTargetNodeId(null);
    setActiveTab("dashboard");
    setErrorMessage(null);
  }, []);

  const createCustomSession = useCallback(
    async (topic: string, sourceText?: string): Promise<boolean> => {
      const trimmedTopic = topic.trim();
      const trimmedSource = sourceText?.trim();

      if (trimmedTopic.length < 2) {
        setErrorMessage("Please enter a topic with at least 2 characters.");
        return false;
      }

      setIsGeneratingGraph(true);
      setErrorMessage(null);

      try {
        const response = await fetch("/api/graph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: trimmedTopic,
            ...(trimmedSource ? { sourceText: trimmedSource } : {}),
          }),
        });

        let rawJson: unknown = null;
        try {
          rawJson = await response.json();
        } catch {
          rawJson = null;
        }

        if (!response.ok) {
          const parsedErr = ErrorPayloadSchema.safeParse(rawJson);
          setErrorMessage(
            parsedErr.success
              ? parsedErr.data.error
              : `Unable to build prerequisite graph (HTTP ${response.status}).`,
          );
          return false;
        }

        const parsedGraph = GraphApiResponseSchema.safeParse(rawJson);
        if (!parsedGraph.success) {
          setErrorMessage(
            "Received an invalid prerequisite graph payload from the server.",
          );
          return false;
        }

        const now = new Date().toISOString();
        const metrics = computeMasteryMetrics(parsedGraph.data.graph, [], []);

        const session = TeachBackSessionSchema.parse({
          id: createUniqueEntityId("session"),
          topic: parsedGraph.data.graph.topic,
          sourceText:
            trimmedSource && trimmedSource.length > 0 ? trimmedSource : null,
          mode: parsedGraph.data.mode === "live" ? "live" : "demo",
          graph: parsedGraph.data.graph,
          taughtRules: [],
          messages: [
            {
              id: createUniqueEntityId("msg"),
              role: "apprentice",
              content: parsedGraph.data.openingMessage,
              timestamp: now,
              affectedNodeIds: [],
            },
          ],
          examQuestions: parsedGraph.data.examQuestions,
          examRuns: [],
          misconceptions: [],
          metrics,
          createdAt: now,
          updatedAt: now,
        });

        persistSessionSafely(session);
        setSelectedNodeId(null);
        setPatchTargetNodeId(null);
        setActiveTab("teach");
        return true;
      } catch {
        setErrorMessage(
          "Network error while generating the prerequisite graph. Please retry.",
        );
        return false;
      } finally {
        setIsGeneratingGraph(false);
      }
    },
    [],
  );

  const selectSession = useCallback((sessionId: string) => {
    volatileFallbackSession = null;
    setActiveSessionId(sessionId);
    notifySessionStoreListeners();
    setSelectedNodeId(null);
    setPatchTargetNodeId(null);
    setErrorMessage(null);
  }, []);

  const removeSession = useCallback((sessionId: string) => {
    if (volatileFallbackSession?.id === sessionId) {
      volatileFallbackSession = null;
    }
    deleteSession(sessionId);
    notifySessionStoreListeners();
    setSelectedNodeId(null);
    setPatchTargetNodeId(null);
  }, []);

  const updateActiveSession = useCallback(
    (updater: (current: TeachBackSession) => TeachBackSession) => {
      const current = getPersistedSnapshot().activeSession;
      if (!current) {
        return;
      }

      const nextDraft = updater(current);
      const recomputedMetrics = computeMasteryMetrics(
        nextDraft.graph,
        nextDraft.examRuns,
        nextDraft.misconceptions,
      );

      const validated = TeachBackSessionSchema.parse({
        ...nextDraft,
        metrics: recomputedMetrics,
        updatedAt: new Date().toISOString(),
      });

      persistSessionSafely(validated);
    },
    [],
  );

  const value = useMemo<TeachBackContextValue>(
    () => ({
      sessions: persistedSnapshot.sessions,
      activeSession: persistedSnapshot.activeSession,
      activeTab,
      selectedNodeId,
      patchTargetNodeId,
      aiStatus,
      isHydrated,
      isGeneratingGraph,
      errorMessage,
      launchDemoScenario,
      launchCompletedShowcase,
      createCustomSession,
      selectSession,
      removeSession,
      updateActiveSession,
      setActiveTab,
      setSelectedNodeId,
      setPatchTargetNodeId,
      clearError,
    }),
    [
      persistedSnapshot.sessions,
      persistedSnapshot.activeSession,
      activeTab,
      selectedNodeId,
      patchTargetNodeId,
      aiStatus,
      isHydrated,
      isGeneratingGraph,
      errorMessage,
      launchDemoScenario,
      launchCompletedShowcase,
      createCustomSession,
      selectSession,
      removeSession,
      updateActiveSession,
      clearError,
    ],
  );

  return (
    <TeachBackContext.Provider value={value}>
      {children}
    </TeachBackContext.Provider>
  );
}

/**
 * Accesses the TeachBack client workspace state and actions.
 * Must be used inside a <TeachBackProvider>.
 */
export function useTeachBack(): TeachBackContextValue {
  const context = useContext(TeachBackContext);
  if (!context) {
    throw new Error("useTeachBack must be used within a TeachBackProvider.");
  }
  return context;
}
