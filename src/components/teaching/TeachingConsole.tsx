"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Crosshair,
  Loader2,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { z } from "zod";
import { TaughtRulesLedger } from "@/components/teaching/TaughtRulesLedger";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { DEMO_SCENARIOS } from "@/data/demo-scenarios";
import {
  TeachApiResponseSchema,
  TeachRequestSchema,
} from "@/lib/ai/agents/naive-apprentice-schemas";
import { createUniqueEntityId } from "@/lib/ai/agents/prompt-utils";
import { cn } from "@/lib/cn";
import { MASTERY_META } from "@/lib/graph-layout";
import type { ChatMessage, KnowledgeNode, TaughtRule } from "@/types";

const MAX_MESSAGE_LENGTH = 2000;

const ErrorPayloadSchema = z.object({
  error: z.string().min(1),
});

function getRoleMeta(role: ChatMessage["role"]): {
  label: string;
  containerClasses: string;
  badgeClasses: string;
} {
  switch (role) {
    case "student":
      return {
        label: "You",
        containerClasses: "border-slate-900/15 bg-slate-50",
        badgeClasses: "bg-slate-900 text-white",
      };
    case "apprentice":
      return {
        label: "Naive Apprentice",
        containerClasses: "border-slate-200 bg-white",
        badgeClasses: "border border-slate-200 bg-slate-100 text-slate-800",
      };
    case "system":
      return {
        label: "System",
        containerClasses: "border-amber-200 bg-amber-50/50",
        badgeClasses: "bg-amber-100 text-amber-900",
      };
  }
}

export function TeachingConsole() {
  const {
    activeSession,
    patchTargetNodeId,
    updateActiveSession,
    setSelectedNodeId,
    setPatchTargetNodeId,
    setActiveTab,
  } = useTeachBack();

  const [draft, setDraft] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [teachError, setTeachError] = useState<string | null>(null);
  const [readySessionId, setReadySessionId] = useState<string | null>(null);
  const [patchRecordedKey, setPatchRecordedKey] = useState<string | null>(null);

  const nodeById = useMemo(() => {
    if (!activeSession) {
      return new Map<string, KnowledgeNode>();
    }
    return new Map(activeSession.graph.nodes.map((node) => [node.id, node]));
  }, [activeSession]);

  if (!activeSession) {
    return null;
  }

  const matchedDemoScenario = DEMO_SCENARIOS.find(
    (scenario) =>
      scenario.title.trim().toLowerCase() ===
      activeSession.topic.trim().toLowerCase(),
  );

  const patchTargetNode = patchTargetNodeId
    ? nodeById.get(patchTargetNodeId)
    : undefined;

  const patchTargetMisconception = patchTargetNode
    ? activeSession.misconceptions.find(
        (item) => !item.resolved && item.brokenNodeId === patchTargetNode.id,
      )
    : undefined;

  const isExamReadyHintVisible = readySessionId === activeSession.id;

  const submitExplanation = async (): Promise<void> => {
    const trimmedMessage = draft.trim();

    if (trimmedMessage.length < 2) {
      setTeachError(
        "Enter an explanation with at least 2 characters before teaching.",
      );
      return;
    }

    setIsSubmitting(true);
    setTeachError(null);

    try {
      const validPatchNodeId =
        patchTargetNodeId && nodeById.has(patchTargetNodeId)
          ? patchTargetNodeId
          : undefined;

      const requestPayload = TeachRequestSchema.parse({
        topic: activeSession.topic,
        graph: activeSession.graph,
        taughtRules: activeSession.taughtRules.slice(-50),
        history: activeSession.messages.slice(-40),
        studentMessage: trimmedMessage,
        ...(validPatchNodeId ? { targetPatchNodeId: validPatchNodeId } : {}),
      });

      const response = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
      });

      let rawJson: unknown = null;
      try {
        rawJson = await response.json();
      } catch {
        rawJson = null;
      }

      if (!response.ok) {
        const parsedError = ErrorPayloadSchema.safeParse(rawJson);
        setTeachError(
          parsedError.success
            ? parsedError.data.error
            : `Unable to submit explanation (HTTP ${response.status}).`,
        );
        return;
      }

      const parsedResponse = TeachApiResponseSchema.safeParse(rawJson);
      if (!parsedResponse.success) {
        setTeachError(
          "Received an invalid teaching response from the server.",
        );
        return;
      }

      const data = parsedResponse.data;
      const now = new Date().toISOString();
      const affectedNodeIds = Array.from(
        new Set(data.nodeUpdates.map((update) => update.nodeId)),
      );

      const studentChatMessage: ChatMessage = {
        id: createUniqueEntityId("msg"),
        role: "student",
        content: trimmedMessage,
        timestamp: now,
        affectedNodeIds,
      };

      const apprenticeChatMessage: ChatMessage = {
        id: createUniqueEntityId("msg"),
        role: "apprentice",
        content: data.apprenticeReply,
        timestamp: now,
        affectedNodeIds,
      };

      const currentTurnContextKey = `${activeSession.id}:${activeSession.examRuns.length}`;
      const hasPriorExam = activeSession.examRuns.length > 0;
      const hadUnresolvedAfterExam =
        hasPriorExam &&
        activeSession.misconceptions.some((item) => !item.resolved);
      const patchedNodeAfterTurn = validPatchNodeId
        ? data.updatedGraph.nodes.find((node) => node.id === validPatchNodeId)
        : undefined;
      const shouldShowPatchRecorded =
        hasPriorExam &&
        (hadUnresolvedAfterExam || patchedNodeAfterTurn?.mastery === "solid");

      const supersededSet = new Set(data.supersededRuleIds);

      updateActiveSession((current) => {
        const updatedExistingRules: TaughtRule[] = current.taughtRules.map(
          (rule) =>
            supersededSet.has(rule.id)
              ? { ...rule, status: "superseded" }
              : { ...rule },
        );

        return {
          ...current,
          graph: data.updatedGraph,
          taughtRules: [...updatedExistingRules, ...data.newRules],
          messages: [
            ...current.messages,
            studentChatMessage,
            apprenticeChatMessage,
          ],
        };
      });

      setDraft("");
      if (shouldShowPatchRecorded) {
        setPatchRecordedKey(currentTurnContextKey);
        setReadySessionId(null);
      } else {
        setPatchRecordedKey(null);
        setReadySessionId(data.readyForExamHint ? activeSession.id : null);
      }

      if (validPatchNodeId) {
        if (patchedNodeAfterTurn?.mastery === "solid") {
          setPatchTargetNodeId(null);
        }
      }
    } catch {
      setTeachError(
        "Network error while teaching your apprentice. Your draft was preserved.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!isSubmitting) {
      void submitExplanation();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (!isSubmitting) {
        void submitExplanation();
      }
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
      {/* Compact Active Session Summary */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-slate-900">
            {activeSession.topic}
          </h3>
          <span className="font-mono text-[11px] text-slate-500">
            {activeSession.graph.nodes.length} prerequisites ·{" "}
            {activeSession.examQuestions.length} exam probes
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600">
          {activeSession.graph.summary}
        </p>
      </div>

      {/* Patch-Target Focus Banner */}
      {patchTargetNode ? (
        <div
          data-testid="patch-target-banner"
          className="rounded-lg border border-slate-900 bg-slate-900 p-3 text-xs text-white shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Crosshair className="h-3.5 w-3.5 text-emerald-300" />
                <span className="font-semibold">
                  Patching Prerequisite: {patchTargetNode.label}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                    MASTERY_META[patchTargetNode.mastery].badgeClasses,
                  )}
                >
                  {MASTERY_META[patchTargetNode.mastery].label}
                </span>
              </div>
              {patchTargetMisconception ? (
                <p className="text-[11px] text-slate-200">
                  {patchTargetMisconception.targetedPatchPrompt}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setPatchTargetNodeId(null)}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-700 hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Clear Focus</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Conversation Transcript */}
      <div
        aria-label="Conversation transcript"
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
      >
        {activeSession.messages.map((msg) => {
          const roleMeta = getRoleMeta(msg.role);
          return (
            <article
              key={msg.id}
              data-message-role={msg.role}
              className={cn(
                "rounded-lg border p-3 shadow-xs",
                roleMeta.containerClasses,
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold",
                    roleMeta.badgeClasses,
                  )}
                >
                  {msg.role === "student" ? (
                    <User className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Bot className="h-3 w-3" aria-hidden="true" />
                  )}
                  {roleMeta.label}
                </span>

                <time
                  dateTime={msg.timestamp}
                  className="font-mono text-[10px] text-slate-400"
                >
                  {new Date(msg.timestamp).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-800 sm:text-sm">
                {msg.content}
              </p>

              {msg.affectedNodeIds.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {msg.affectedNodeIds.map((nodeId) => {
                    const node = nodeById.get(nodeId);
                    return (
                      <button
                        key={`${msg.id}-${nodeId}`}
                        type="button"
                        onClick={() => setSelectedNodeId(nodeId)}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 transition-colors hover:border-slate-900 cursor-pointer"
                      >
                        {node?.label ?? nodeId}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </article>
          );
        })}

        {isSubmitting ? (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-700" />
            <span>Apprentice is processing your explanation...</span>
          </div>
        ) : null}
      </div>

      {/* Patch Recorded -> Re-Test Callout */}
      {patchRecordedKey ===
      `${activeSession.id}:${activeSession.examRuns.length}` ? (
        <div
          data-testid="patch-recorded-callout"
          role="status"
          className="flex flex-col justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-xs font-semibold text-amber-950">
              Patch Recorded — Re-Test Your Apprentice
            </p>
            <p className="text-[11px] text-amber-900">
              Run the Constrained Exam again to verify your updated explanation
              resolves the open misconception.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("exam")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800 cursor-pointer"
          >
            <span>Re-Test Apprentice Now</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Exam Readiness Callout */}
      {isExamReadyHintVisible &&
      patchRecordedKey !==
        `${activeSession.id}:${activeSession.examRuns.length}` ? (
        <div
          data-testid="exam-ready-callout"
          className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] p-3.5 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-xs font-semibold text-emerald-900">
              Your apprentice is ready for a stress test
            </p>
            <p className="text-[11px] text-emerald-800">
              Switch to the Constrained Exam tab to see if these taught rules
              hold up under edge cases.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("exam")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 cursor-pointer"
          >
            <span>Take Constrained Exam</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Explanation Composer */}
      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
      >
        {matchedDemoScenario ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              <Sparkles className="h-3 w-3 text-slate-600" />
              Demo Quick-Fills (Optional)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setDraft(matchedDemoScenario.sampleFlawedExplanation);
                  setTeachError(null);
                }}
                className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
              >
                Fill Flawed Explanation
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setDraft(matchedDemoScenario.samplePatchExplanation);
                  setTeachError(null);
                }}
                className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
              >
                Fill Patch Explanation
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="teach-explanation-input"
            className="text-xs font-semibold text-slate-800"
          >
            Teach Your Apprentice
          </label>
          <span className="font-mono text-[11px] text-slate-500">
            {draft.length.toLocaleString("en-US")} / 2,000
          </span>
        </div>

        <textarea
          id="teach-explanation-input"
          rows={4}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={isSubmitting}
          value={draft}
          onKeyDown={handleKeyDown}
          onChange={(event) => {
            setDraft(event.target.value);
            if (teachError) {
              setTeachError(null);
            }
          }}
          placeholder="Explain the core mechanism, preconditions, or edge cases in your own words (Ctrl/Cmd + Enter to send)..."
          className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none disabled:bg-slate-50 sm:text-sm"
        />

        {teachError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-3 py-2 text-xs font-medium text-rose-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--mastery-flawed)]" />
              <span>{teachError}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss teaching error"
              onClick={() => setTeachError(null)}
              className="rounded p-0.5 text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Your apprentice learns strictly from what you write.
          </span>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Teaching...</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Teach Apprentice</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Taught-Rules Ledger */}
      <TaughtRulesLedger />
    </div>
  );
}
