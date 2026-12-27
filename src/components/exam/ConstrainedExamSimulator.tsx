"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Microscope,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { z } from "zod";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import {
  ExamApiResponseSchema,
  ExamRequestSchema,
} from "@/lib/ai/agents/exam-solver-schemas";
import {
  DiagnoseApiResponseSchema,
  DiagnoseRequestSchema,
} from "@/lib/ai/agents/misconception-diagnostician-schemas";
import { cn } from "@/lib/cn";
import type {
  ExamAttemptItem,
  ExamQuestionType,
  ExamRun,
  TaughtRule,
  TaughtRuleStatus,
} from "@/types";

type ExamPhase = "idle" | "solving" | "diagnosing";

interface AttemptSelection {
  sessionId: string;
  runCount: number;
  runId: string;
}

interface PendingDiagnoseRetry {
  sessionId: string;
  examRun: ExamRun;
  message: string;
}

const ErrorPayloadSchema = z.object({
  error: z.string().min(1),
});

function formatQuestionType(type: ExamQuestionType): string {
  switch (type) {
    case "conceptual":
      return "Conceptual";
    case "edge_case":
      return "Edge Case";
    case "transfer":
      return "Transfer";
  }
}

function getRuleBadgeClasses(status: TaughtRuleStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "active":
      return {
        label: "Active",
        classes:
          "border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] text-emerald-800",
      };
    case "flawed":
      return {
        label: "Flawed",
        classes:
          "border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] text-rose-800",
      };
    case "superseded":
      return {
        label: "Superseded",
        classes: "border-slate-200 bg-slate-100 text-slate-600",
      };
  }
}

export function ConstrainedExamSimulator() {
  const { activeSession, updateActiveSession, setActiveTab, setSelectedNodeId } =
    useTeachBack();

  const [phase, setPhase] = useState<ExamPhase>("idle");
  const [examError, setExamError] = useState<string | null>(null);
  const [attemptSelection, setAttemptSelection] =
    useState<AttemptSelection | null>(null);
  const [pendingRetry, setPendingRetry] =
    useState<PendingDiagnoseRetry | null>(null);

  const nodeLabelById = useMemo(() => {
    if (!activeSession) {
      return new Map<string, string>();
    }
    return new Map(
      activeSession.graph.nodes.map((node) => [node.id, node.label]),
    );
  }, [activeSession]);

  const ruleById = useMemo(() => {
    if (!activeSession) {
      return new Map<string, TaughtRule>();
    }
    return new Map(
      activeSession.taughtRules.map((rule) => [rule.id, rule]),
    );
  }, [activeSession]);

  if (!activeSession) {
    return null;
  }

  const usableRules = activeSession.taughtRules.filter(
    (rule) => rule.status !== "superseded",
  );
  const activeCount = usableRules.filter(
    (rule) => rule.status === "active",
  ).length;
  const flawedCount = usableRules.filter(
    (rule) => rule.status === "flawed",
  ).length;

  const nextAttemptNumber = activeSession.examRuns.length + 1;
  const latestRun =
    activeSession.examRuns[activeSession.examRuns.length - 1] ?? null;

  const effectiveSelectedRunId =
    attemptSelection &&
    attemptSelection.sessionId === activeSession.id &&
    attemptSelection.runCount === activeSession.examRuns.length &&
    activeSession.examRuns.some((run) => run.id === attemptSelection.runId)
      ? attemptSelection.runId
      : (latestRun?.id ?? null);

  const viewedRun =
    activeSession.examRuns.find((run) => run.id === effectiveSelectedRunId) ??
    latestRun;

  const activeDiagnoseRetry =
    pendingRetry?.sessionId === activeSession.id ? pendingRetry : null;

  const attemptItemByQuestionId = new Map<string, ExamAttemptItem>(
    (viewedRun?.items ?? []).map((item) => [item.questionId, item]),
  );

  const handleRunExam = async (): Promise<void> => {
    if (phase !== "idle") {
      return;
    }

    setPhase("solving");
    setExamError(null);
    setPendingRetry(null);

    try {
      const examRequest = ExamRequestSchema.parse({
        topic: activeSession.topic,
        graph: activeSession.graph,
        taughtRules: activeSession.taughtRules.slice(-50),
        examQuestions: activeSession.examQuestions,
        attemptNumber: nextAttemptNumber,
      });

      const examResponse = await fetch("/api/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(examRequest),
      });

      let rawExamJson: unknown = null;
      try {
        rawExamJson = await examResponse.json();
      } catch {
        rawExamJson = null;
      }

      if (!examResponse.ok) {
        const parsedErr = ErrorPayloadSchema.safeParse(rawExamJson);
        setExamError(
          parsedErr.success
            ? parsedErr.data.error
            : `Unable to run constrained exam (HTTP ${examResponse.status}).`,
        );
        return;
      }

      const parsedExam = ExamApiResponseSchema.safeParse(rawExamJson);
      if (!parsedExam.success) {
        setExamError("Received an invalid exam response from the server.");
        return;
      }

      const newExamRun = parsedExam.data.examRun;
      setPhase("diagnosing");

      try {
        const diagnoseRequest = DiagnoseRequestSchema.parse({
          topic: activeSession.topic,
          graph: activeSession.graph,
          taughtRules: activeSession.taughtRules.slice(-50),
          examQuestions: activeSession.examQuestions,
          examRun: newExamRun,
          previousExamRuns: activeSession.examRuns.slice(-20),
          existingMisconceptions: activeSession.misconceptions.slice(-50),
        });

        const diagResponse = await fetch("/api/diagnose", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(diagnoseRequest),
        });

        let rawDiagJson: unknown = null;
        try {
          rawDiagJson = await diagResponse.json();
        } catch {
          rawDiagJson = null;
        }

        if (!diagResponse.ok) {
          const parsedDiagErr = ErrorPayloadSchema.safeParse(rawDiagJson);
          throw new Error(
            parsedDiagErr.success
              ? parsedDiagErr.data.error
              : `Misconception diagnosis returned HTTP ${diagResponse.status}.`,
          );
        }

        const parsedDiag = DiagnoseApiResponseSchema.safeParse(rawDiagJson);
        if (!parsedDiag.success) {
          throw new Error(
            "Received an invalid misconception diagnosis payload from the server.",
          );
        }

        const diagData = parsedDiag.data;
        const nextRunCount = activeSession.examRuns.length + 1;

        updateActiveSession((current) => ({
          ...current,
          examRuns: [...current.examRuns, newExamRun],
          graph: diagData.updatedGraph,
          misconceptions: diagData.allMisconceptions,
        }));

        setAttemptSelection({
          sessionId: activeSession.id,
          runCount: nextRunCount,
          runId: newExamRun.id,
        });
        setPendingRetry(null);
      } catch (diagErr) {
        const nextRunCount = activeSession.examRuns.length + 1;

        // Preserve the completed ExamRun even when Step 2 diagnosis fails
        updateActiveSession((current) => ({
          ...current,
          examRuns: [...current.examRuns, newExamRun],
        }));

        setAttemptSelection({
          sessionId: activeSession.id,
          runCount: nextRunCount,
          runId: newExamRun.id,
        });
        setPendingRetry({
          sessionId: activeSession.id,
          examRun: newExamRun,
          message:
            diagErr instanceof Error
              ? diagErr.message
              : "Failed to run misconception diagnosis for this attempt.",
        });
      }
    } catch {
      setExamError(
        "Network error while executing the constrained exam. Please retry.",
      );
    } finally {
      setPhase("idle");
    }
  };

  const handleRetryDiagnosis = async (): Promise<void> => {
    if (phase !== "idle" || !activeDiagnoseRetry) {
      return;
    }

    const targetRun = activeDiagnoseRetry.examRun;
    setPhase("diagnosing");
    setExamError(null);

    try {
      const priorRuns = activeSession.examRuns
        .filter((run) => run.id !== targetRun.id)
        .slice(-20);

      const diagnoseRequest = DiagnoseRequestSchema.parse({
        topic: activeSession.topic,
        graph: activeSession.graph,
        taughtRules: activeSession.taughtRules.slice(-50),
        examQuestions: activeSession.examQuestions,
        examRun: targetRun,
        previousExamRuns: priorRuns,
        existingMisconceptions: activeSession.misconceptions.slice(-50),
      });

      const diagResponse = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(diagnoseRequest),
      });

      let rawDiagJson: unknown = null;
      try {
        rawDiagJson = await diagResponse.json();
      } catch {
        rawDiagJson = null;
      }

      if (!diagResponse.ok) {
        const parsedErr = ErrorPayloadSchema.safeParse(rawDiagJson);
        throw new Error(
          parsedErr.success
            ? parsedErr.data.error
            : `Misconception diagnosis returned HTTP ${diagResponse.status}.`,
        );
      }

      const parsedDiag = DiagnoseApiResponseSchema.safeParse(rawDiagJson);
      if (!parsedDiag.success) {
        throw new Error(
          "Received an invalid misconception diagnosis payload from the server.",
        );
      }

      const diagData = parsedDiag.data;
      updateActiveSession((current) => ({
        ...current,
        graph: diagData.updatedGraph,
        misconceptions: diagData.allMisconceptions,
      }));
      setPendingRetry(null);
    } catch (retryErr) {
      setPendingRetry({
        sessionId: activeSession.id,
        examRun: targetRun,
        message:
          retryErr instanceof Error
            ? retryErr.message
            : "Retry failed while running misconception diagnosis.",
      });
    } finally {
      setPhase("idle");
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
      {/* Epistemic Isolation Scope Header */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-800 uppercase">
                <ShieldAlert className="h-3 w-3 text-slate-700" />
                Attempt #{nextAttemptNumber}
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-700">
                Epistemic Isolation Active
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-700">
              Apprentice Memory Scope: {usableRules.length} usable rules (
              {activeCount} active, {flawedCount} flawed) — external knowledge
              disabled.
            </p>
          </div>

          <button
            type="button"
            disabled={phase !== "idle"}
            onClick={() => {
              void handleRunExam();
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {phase !== "idle" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ClipboardCheck className="h-3.5 w-3.5" />
            )}
            <span>
              {activeSession.examRuns.length === 0
                ? "Run Constrained Exam (Attempt #1)"
                : `Re-Test Apprentice (Attempt #${nextAttemptNumber})`}
            </span>
          </button>
        </div>

        {usableRules.length === 0 ? (
          <div className="mt-3 rounded-lg border border-[var(--mastery-shaky-border)] bg-[var(--mastery-shaky-surface)] px-3 py-2 text-xs text-amber-900">
            Your apprentice currently has blank memory. Running the exam now
            will verify epistemic isolation (0% pass without taught rules).
          </div>
        ) : null}

        {phase !== "idle" ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-700" />
            <span>
              {phase === "solving"
                ? "Step 1/2: Apprentice is solving exam strictly from your taught rules..."
                : "Step 2/2: Diagnosing misconceptions and updating prerequisite graph..."}
            </span>
          </div>
        ) : null}
      </div>

      {/* Step 1 Failure Alert */}
      {examError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-3.5 py-2.5 text-xs font-medium text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--mastery-flawed)]" />
            <span>{examError}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss exam error"
            onClick={() => setExamError(null)}
            className="rounded p-1 text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Partial Failure Banner (Step 1 persisted, Step 2 retryable) */}
      {activeDiagnoseRetry ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--mastery-shaky-border)] bg-[var(--mastery-shaky-surface)] p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mastery-shaky)]" />
            <div>
              <p className="font-semibold">
                Exam Attempt #{activeDiagnoseRetry.examRun.attemptNumber} saved,
                but misconception diagnosis failed.
              </p>
              <p className="mt-0.5 text-[11px] text-amber-900">
                {activeDiagnoseRetry.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={phase !== "idle"}
            onClick={() => {
              void handleRetryDiagnosis();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Autopsy Diagnosis</span>
          </button>
        </div>
      ) : null}

      {/* Attempt History Bar */}
      {activeSession.examRuns.length > 0 && viewedRun ? (
        <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeSession.examRuns.map((run) => {
                const isSelected = run.id === viewedRun.id;
                return (
                  <button
                    key={run.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setAttemptSelection({
                        sessionId: activeSession.id,
                        runCount: activeSession.examRuns.length,
                        runId: run.id,
                      })
                    }
                    className={cn(
                      "rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                      isSelected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    Attempt #{run.attemptNumber} · {run.scorePercent}%
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="font-semibold text-slate-900">
                {viewedRun.passedCount}/{viewedRun.totalCount} Passed ·{" "}
                {viewedRun.scorePercent}%
              </span>

              {activeSession.examRuns.length >= 2 ? (
                <span
                  data-testid="exam-mastery-delta"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                    activeSession.metrics.masteryDeltaPercent > 0
                      ? "border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] text-emerald-800"
                      : activeSession.metrics.masteryDeltaPercent < 0
                        ? "border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] text-rose-800"
                        : "border-slate-200 bg-slate-100 text-slate-700",
                  )}
                >
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  {activeSession.metrics.masteryDeltaPercent > 0
                    ? `+${activeSession.metrics.masteryDeltaPercent}%`
                    : `${activeSession.metrics.masteryDeltaPercent}%`}{" "}
                  vs Attempt #1
                </span>
              ) : null}
            </div>
          </div>

          {/* Epistemic Isolation Proof Strip */}
          {(() => {
            const usableRuleIds = new Set(
              activeSession.taughtRules
                .filter((rule) => rule.status !== "superseded")
                .map((rule) => rule.id),
            );
            const passedItems = viewedRun.items.filter((item) => item.passed);
            const groundedPassedCount = passedItems.filter((item) =>
              item.citedRuleIds.some((ruleId) => usableRuleIds.has(ruleId)),
            ).length;

            return (
              <div
                data-testid="epistemic-isolation-proof"
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2 text-slate-800">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-semibold text-slate-900">
                      Epistemic Isolation Proof:
                    </span>{" "}
                    <span className="font-mono">
                      {groundedPassedCount}/{passedItems.length} passing answers
                      strictly grounded in cited student rules
                    </span>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                  Server-Enforced Anti-Cheating Gate: 0 ungrounded passes
                  permitted
                </span>
              </div>
            );
          })()}

          {/* Post-Exam Next-Step Callout for latestRun */}
          {latestRun ? (
            latestRun.passedCount < latestRun.totalCount ? (
              <div
                data-testid="exam-next-step-callout"
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] p-3 sm:flex-row sm:items-center"
              >
                <p className="text-xs font-semibold text-rose-900">
                  {latestRun.totalCount - latestRun.passedCount} of{" "}
                  {latestRun.totalCount} questions failed — Misconception
                  Autopsy Ready
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("autopsy")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-800 cursor-pointer"
                  >
                    <Microscope className="h-3.5 w-3.5" />
                    <span>Open Misconception Autopsy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("teach")}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 transition-colors hover:bg-rose-50 cursor-pointer"
                  >
                    Back to Teaching
                  </button>
                </div>
              </div>
            ) : (
              <div
                data-testid="exam-next-step-callout"
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] p-3 sm:flex-row sm:items-center"
              >
                <p className="text-xs font-semibold text-emerald-900">
                  Apprentice Passed 100% — Mental Model Verified
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 cursor-pointer"
                >
                  <span>View Mastery Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          ) : null}
        </div>
      ) : null}

      {/* Exam Questions & Apprentice Reasoning Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Constrained Exam Probes ({activeSession.examQuestions.length})
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab("teach")}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            Back to Teaching
          </button>
        </div>

        <ol className="space-y-3">
          {activeSession.examQuestions.map((question, index) => {
            const attemptItem = attemptItemByQuestionId.get(question.id);

            return (
              <li
                key={question.id}
                data-testid={`exam-question-${question.id}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 uppercase">
                    Q{index + 1} · {formatQuestionType(question.type)}
                  </span>

                  {attemptItem ? (
                    attemptItem.passed ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Passed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Failed
                      </span>
                    )
                  ) : null}
                </div>

                <p className="mt-2 text-xs leading-relaxed font-semibold text-slate-950 sm:text-sm">
                  {question.prompt}
                </p>

                {/* Target Prerequisite Node Chips */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {question.targetNodeIds.map((nodeId) => (
                    <button
                      key={`${question.id}-${nodeId}`}
                      type="button"
                      onClick={() => setSelectedNodeId(nodeId)}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
                    >
                      {nodeLabelById.get(nodeId) ?? nodeId}
                    </button>
                  ))}
                </div>

                {/* Apprentice Attempt Output */}
                {attemptItem ? (
                  <div className="mt-3.5 space-y-3 border-t border-slate-100 pt-3">
                    <div>
                      <p className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                        Apprentice Answer
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-800">
                        {attemptItem.apprenticeAnswer}
                      </p>
                    </div>

                    {attemptItem.reasoningSteps.length > 0 ? (
                      <div>
                        <p className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                          Step-by-Step Reasoning
                        </p>
                        <ol className="mt-1 list-inside list-decimal space-y-1 text-xs text-slate-700">
                          {attemptItem.reasoningSteps.map((step, stepIndex) => (
                            <li key={`${question.id}-step-${stepIndex}`}>
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}

                    <div>
                      <p className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                        Cited Taught Rules
                      </p>
                      {attemptItem.citedRuleIds.length === 0 ? (
                        <span className="mt-1 inline-block rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          No taught rule cited (blank memory)
                        </span>
                      ) : (
                        <ul className="mt-1.5 space-y-1.5">
                          {attemptItem.citedRuleIds.map((ruleId) => {
                            const rule = ruleById.get(ruleId);
                            if (!rule) {
                              return (
                                <li
                                  key={`${question.id}-${ruleId}`}
                                  className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600"
                                >
                                  {ruleId}
                                </li>
                              );
                            }

                            const badge = getRuleBadgeClasses(rule.status);
                            return (
                              <li
                                key={`${question.id}-${rule.id}`}
                                className="rounded border border-slate-200 bg-slate-50/70 p-2 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-medium text-slate-900">
                                    {rule.ruleText}
                                  </span>
                                  <span
                                    className={cn(
                                      "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                                      badge.classes,
                                    )}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] italic text-slate-500">
                                  &ldquo;{rule.sourceQuote}&rdquo;
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {!attemptItem.passed && attemptItem.failureReason ? (
                      <div className="rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] p-2.5 text-xs text-rose-950">
                        <p className="font-mono text-[10px] font-semibold tracking-wider text-rose-800 uppercase">
                          Failure Diagnosis
                        </p>
                        <p className="mt-1 font-medium">
                          {attemptItem.failureReason}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
