"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Microscope,
  Network,
  Quote,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import { MASTERY_META } from "@/lib/graph-layout";
import { MISCONCEPTION_CATEGORY_META } from "@/lib/misconception-meta";
import type {
  ExamQuestion,
  ExamQuestionType,
  KnowledgeNode,
  MisconceptionDiff,
} from "@/types";

type AutopsyFilter = "active" | "resolved" | "all";

const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  conceptual: "Conceptual",
  edge_case: "Edge Case",
  transfer: "Transfer",
};

const LOOP_STEPS = ["Teach", "Exam", "Autopsy", "Patch & Re-Test"] as const;

export function MisconceptionAutopsyPanel() {
  const { activeSession, setActiveTab, setSelectedNodeId, setPatchTargetNodeId } =
    useTeachBack();

  const [filterSelection, setFilterSelection] = useState<{
    contextKey: string;
    filter: AutopsyFilter;
  } | null>(null);

  if (!activeSession) {
    return null;
  }

  const nodeMap = new Map<string, KnowledgeNode>(
    activeSession.graph.nodes.map((node) => [node.id, node]),
  );
  const questionMap = new Map<string, ExamQuestion>(
    activeSession.examQuestions.map((question) => [question.id, question]),
  );

  const totalCount = activeSession.misconceptions.length;
  const unresolvedCount = activeSession.misconceptions.filter(
    (item) => !item.resolved,
  ).length;
  const resolvedCount = totalCount - unresolvedCount;

  const contextKey = `${activeSession.id}:${
    unresolvedCount > 0 ? "unresolved" : "resolved"
  }`;
  const defaultFilter: AutopsyFilter = unresolvedCount > 0 ? "active" : "all";
  const activeFilter: AutopsyFilter =
    filterSelection?.contextKey === contextKey
      ? filterSelection.filter
      : defaultFilter;

  const sortedDiffs: MisconceptionDiff[] = [
    ...activeSession.misconceptions.filter((item) => !item.resolved),
    ...activeSession.misconceptions.filter((item) => item.resolved),
  ];

  const filteredDiffs = sortedDiffs.filter((diff) => {
    if (activeFilter === "active") {
      return !diff.resolved;
    }
    if (activeFilter === "resolved") {
      return diff.resolved;
    }
    return true;
  });

  const handleFilterChange = (nextFilter: AutopsyFilter) => {
    setFilterSelection({ contextKey, filter: nextFilter });
  };

  const handlePatchGap = (brokenNodeId: string) => {
    setSelectedNodeId(brokenNodeId);
    setPatchTargetNodeId(brokenNodeId);
    setActiveTab("teach");
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Summary & Loop Header */}
      <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
              <Microscope className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Misconception Autopsy
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Compare your exact taught quotes against how the apprentice&apos;s
                logic broke under stress, then patch broken prerequisites.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-rose-800">
              <span>Unresolved:</span>
              <span className="font-mono">{unresolvedCount}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-800">
              <span>Resolved:</span>
              <span className="font-mono">{resolvedCount}</span>
            </span>
          </div>
        </div>

        {/* 4-Step Loop Indicator */}
        <div
          aria-label="TeachBack repair loop"
          className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5 text-[11px]"
        >
          {LOOP_STEPS.map((step, index) => {
            const isCurrent = step === "Autopsy";
            return (
              <div key={step} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-medium",
                    isCurrent
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600",
                  )}
                >
                  {step}
                </span>
                {index < LOOP_STEPS.length - 1 ? (
                  <ArrowRight
                    className="h-3 w-3 text-slate-400"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Filter Bar (visible whenever any misconceptions exist) */}
        {totalCount > 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
            <div className="flex items-center gap-1.5" role="group" aria-label="Filter misconceptions">
              {(
                [
                  { id: "active", label: "Active", count: unresolvedCount },
                  { id: "resolved", label: "Resolved", count: resolvedCount },
                  { id: "all", label: "All", count: totalCount },
                ] as const
              ).map((option) => {
                const isPressed = activeFilter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isPressed}
                    onClick={() => handleFilterChange(option.id)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      isPressed
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    <span>{option.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[10px] font-mono",
                        isPressed
                          ? "bg-slate-700 text-slate-100"
                          : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {option.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {/* Empty State 1: No Exam Runs Yet */}
      {activeSession.examRuns.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h4 className="mt-3 text-sm font-semibold text-slate-900">
            No Exam Autopsy Recorded Yet
          </h4>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
            Misconception Autopsies are generated automatically when your
            apprentice takes a Constrained Exam using only your taught rules.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("exam")}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            <span>Run Constrained Exam</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      ) : null}

      {/* Empty State 2: Exam Taken with Zero Misconceptions */}
      {activeSession.examRuns.length > 0 && totalCount === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/70 px-6 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-white text-emerald-700">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h4 className="mt-3 text-sm font-semibold text-emerald-950">
            Zero Misconceptions Detected — Apprentice Passed Cleanly
          </h4>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-emerald-900">
            Every tested prerequisite held up across conceptual, edge-case, and
            transfer questions. Inspect your mastery metrics in the dashboard.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 cursor-pointer"
          >
            <span>View Mastery Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      ) : null}

      {/* All-Resolved Celebration Banner (still displays resolved cards below) */}
      {totalCount > 0 && unresolvedCount === 0 ? (
        <section
          data-testid="all-misconceptions-resolved-banner"
          className="flex flex-col justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3.5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <Sparkles
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <h4 className="text-xs font-semibold text-emerald-950">
                All Diagnosed Misconceptions Patched &amp; Verified
              </h4>
              <p className="mt-0.5 text-[11px] text-emerald-900">
                Every broken prerequisite has been repaired and confirmed on
                re-examination. Review the verified diffs below or open the
                Mastery Dashboard.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 cursor-pointer"
          >
            <span>View Mastery Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      ) : null}

      {/* Empty Filter Match Message */}
      {totalCount > 0 && filteredDiffs.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-600">
          No {activeFilter} misconceptions match the current filter. Switch to{" "}
          <button
            type="button"
            onClick={() => handleFilterChange("all")}
            className="font-semibold text-slate-900 underline cursor-pointer"
          >
            All ({totalCount})
          </button>{" "}
          to inspect every recorded diff.
        </div>
      ) : null}

      {/* Mental Model Diff Cards */}
      {filteredDiffs.length > 0 ? (
        <div className="flex flex-col gap-4">
          {filteredDiffs.map((diff) => {
            const categoryMeta = MISCONCEPTION_CATEGORY_META[diff.category];
            const brokenNode = nodeMap.get(diff.brokenNodeId);
            const linkedQuestion = questionMap.get(diff.questionId);
            const nodeMastery = brokenNode ? brokenNode.mastery : "flawed";
            const masteryMeta = MASTERY_META[nodeMastery];

            return (
              <article
                key={diff.id}
                data-testid={`autopsy-card-${diff.id}`}
                data-resolved={String(diff.resolved)}
                className={cn(
                  "overflow-hidden rounded-lg border bg-white shadow-xs",
                  diff.resolved ? "border-emerald-200" : "border-rose-200",
                )}
              >
                {/* Card Header */}
                <header className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        title={categoryMeta.shortDescription}
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                          categoryMeta.badgeClasses,
                        )}
                      >
                        {categoryMeta.label}
                      </span>

                      {diff.resolved ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                          <CheckCircle2
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>Resolved</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-900">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          <span>Unresolved</span>
                        </span>
                      )}
                    </div>

                    {linkedQuestion ? (
                      <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                        {QUESTION_TYPE_LABELS[linkedQuestion.type]} Question
                      </span>
                    ) : null}
                  </div>

                  <p className="text-[11px] text-slate-600">
                    {categoryMeta.shortDescription}
                  </p>

                  {linkedQuestion ? (
                    <p className="text-xs font-medium text-slate-900">
                      {linkedQuestion.prompt}
                    </p>
                  ) : null}
                </header>

                {/* Broken Prerequisite Node Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Prerequisite Node:
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {brokenNode ? brokenNode.label : diff.brokenNodeId}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        masteryMeta.badgeClasses,
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          masteryMeta.dotClasses,
                        )}
                        aria-hidden="true"
                      />
                      <span>{masteryMeta.label}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(diff.brokenNodeId)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    <Network className="h-3 w-3" aria-hidden="true" />
                    <span>Inspect on Graph</span>
                  </button>
                </div>

                {/* Side-by-Side Mental Model Diff Grid */}
                <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
                  {/* Left Pane — Broken Mental Model */}
                  <div className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-800">
                        Your Exact Quote
                      </p>
                      <blockquote className="mt-1.5 flex items-start gap-1.5 rounded border border-rose-200 bg-white px-2.5 py-2 text-xs italic text-rose-950">
                        <Quote
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500"
                          aria-hidden="true"
                        />
                        <span>&ldquo;{diff.studentQuote}&rdquo;</span>
                      </blockquote>
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-800">
                        How Your Apprentice Broke
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-rose-950">
                        {diff.apprenticeFlawedLogic}
                      </p>
                    </div>
                  </div>

                  {/* Right Pane — Target Mental Model */}
                  <div className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                        Correct Mental Model
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-emerald-950">
                        {diff.correctMentalModel}
                      </p>
                    </div>

                    <div className="rounded border border-emerald-200 bg-white px-2.5 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                        Targeted Patch Prompt
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-800">
                        {diff.targetedPatchPrompt}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <footer
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5",
                    diff.resolved
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-rose-200 bg-rose-50/40",
                  )}
                >
                  {diff.resolved ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-emerald-700"
                          aria-hidden="true"
                        />
                        <span>Patched &amp; Verified on Re-Test</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(diff.brokenNodeId)}
                        className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                      >
                        Inspect on Graph
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-medium text-slate-600">
                        Jump straight to Teaching with this prerequisite
                        focused.
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePatchGap(diff.brokenNodeId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-800 cursor-pointer"
                      >
                        <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Patch This Gap</span>
                      </button>
                    </>
                  )}
                </footer>
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
