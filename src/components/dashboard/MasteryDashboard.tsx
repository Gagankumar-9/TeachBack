"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  FileText,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import { MASTERY_META } from "@/lib/graph-layout";
import { MISCONCEPTION_CATEGORY_META } from "@/lib/misconception-meta";
import {
  buildSafeExportFilename,
  buildSessionAuditJson,
  buildSessionAuditMarkdown,
  computeSessionAnalytics,
} from "@/lib/session-report";

function formatDeltaLabel(delta: number): string {
  if (delta > 0) {
    return `+${delta}%`;
  }
  return `${delta}%`;
}

export function MasteryDashboard() {
  const {
    sessions,
    activeSession,
    setActiveTab,
    setSelectedNodeId,
    setPatchTargetNodeId,
  } = useTeachBack();

  const [copyFeedback, setCopyFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const analytics = useMemo(
    () => (activeSession ? computeSessionAnalytics(activeSession) : null),
    [activeSession],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!activeSession || !analytics) {
    return null;
  }

  const { metrics, masteryBreakdown, ruleLifecycle } = analytics;
  const sortedRuns = [...activeSession.examRuns].sort(
    (a, b) => a.attemptNumber - b.attemptNumber,
  );
  const latestRun = sortedRuns[sortedRuns.length - 1];

  const triggerDownload = (
    content: string,
    mimeType: string,
    filename: string,
  ): void => {
    setExportError(null);
    let objectUrl: string | null = null;
    try {
      const blob = new Blob([content], { type: mimeType });
      objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setExportError(
        "Unable to generate download file in this browser context. Try Copy Markdown Report instead.",
      );
    } finally {
      if (objectUrl !== null) {
        URL.revokeObjectURL(objectUrl);
      }
    }
  };

  const handleDownloadMarkdown = (): void => {
    triggerDownload(
      buildSessionAuditMarkdown(activeSession),
      "text/markdown;charset=utf-8",
      buildSafeExportFilename(activeSession.topic, "md"),
    );
  };

  const handleDownloadJson = (): void => {
    triggerDownload(
      buildSessionAuditJson(activeSession),
      "application/json;charset=utf-8",
      buildSafeExportFilename(activeSession.topic, "json"),
    );
  };

  const handleCopyMarkdown = async (): Promise<void> => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      if (
        typeof navigator === "undefined" ||
        typeof navigator.clipboard?.writeText !== "function"
      ) {
        throw new Error("Clipboard API unavailable");
      }

      await navigator.clipboard.writeText(
        buildSessionAuditMarkdown(activeSession),
      );
      setCopyFeedback({ kind: "success", message: "Copied Audit Report" });
    } catch {
      setCopyFeedback({
        kind: "error",
        message: "Clipboard unavailable — use Download Markdown Audit (.md).",
      });
    }

    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handlePatchNode = (nodeId: string): void => {
    setSelectedNodeId(nodeId);
    setPatchTargetNodeId(nodeId);
    setActiveTab("teach");
  };

  const sortedNodes = [...activeSession.graph.nodes].sort(
    (a, b) => a.tier - b.tier || a.label.localeCompare(b.label),
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Header Strip */}
      <section className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Mastery Metrics Snapshot
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Separating surface exam scores from verified prerequisite mastery
              and misconception resolution for{" "}
              <span className="font-semibold text-slate-800">
                {activeSession.topic}
              </span>
              .
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("teach")}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
        >
          Back to Teaching
        </button>
      </section>

      {/* Hero KPI Grid (4 Cards) */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          data-testid="kpi-true-understanding"
          className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <dt className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            True Understanding
          </dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-slate-950">
            {metrics.trueUnderstandingPercent}%
          </dd>
          <p className="mt-1 text-[11px] text-slate-600">
            Weighted DAG mastery minus unresolved misconception penalty (
            {analytics.unresolvedMisconceptionsCount} active)
          </p>
        </div>

        <div
          data-testid="kpi-surface-accuracy"
          className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <dt className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Surface Accuracy
          </dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-slate-950">
            {metrics.surfaceAccuracyPercent}%
          </dd>
          <p className="mt-1 text-[11px] text-slate-600">
            {latestRun
              ? `Latest Constrained Exam (${latestRun.passedCount}/${latestRun.totalCount} passed)`
              : "No Exam Yet"}
          </p>
        </div>

        <div
          data-testid="kpi-mastery-delta"
          className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <dt className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Mastery Delta
          </dt>
          <dd
            className={cn(
              "mt-1 font-mono text-2xl font-bold",
              metrics.masteryDeltaPercent > 0
                ? "text-emerald-700"
                : metrics.masteryDeltaPercent < 0
                  ? "text-rose-700"
                  : "text-slate-900",
            )}
          >
            {formatDeltaLabel(metrics.masteryDeltaPercent)}
          </dd>
          <p className="mt-1 text-[11px] text-slate-600">
            {activeSession.examRuns.length < 2
              ? "Run 2+ exams to measure recovery"
              : "Attempt #1 vs Latest Attempt recovery"}
          </p>
        </div>

        <div
          data-testid="kpi-verification-alignment"
          className={cn(
            "rounded-lg border p-3.5 shadow-xs",
            analytics.alignmentStatus === "illusion_warning"
              ? "border-amber-300 bg-amber-50"
              : analytics.alignmentStatus === "verified"
                ? "border-emerald-300 bg-emerald-50"
                : "border-slate-200 bg-white",
          )}
        >
          <dt className="font-mono text-[10px] font-semibold tracking-wider text-slate-600 uppercase">
            Verification Alignment
          </dt>
          <dd className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold">
            {analytics.alignmentStatus === "illusion_warning" ? (
              <>
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span className="text-amber-950">
                  Illusion of Competence (+{analytics.illusionGapPoints} pts)
                </span>
              </>
            ) : analytics.alignmentStatus === "verified" ? (
              <>
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
                <span className="text-emerald-950">Mental Model Verified</span>
              </>
            ) : (
              <span className="text-slate-900">Diagnosis In Progress</span>
            )}
          </dd>
          <p className="mt-1 text-[11px] text-slate-700">
            {ruleLifecycle.total} taught rule(s): {ruleLifecycle.active} active,{" "}
            {ruleLifecycle.flawed} flawed, {ruleLifecycle.superseded} superseded
          </p>
        </div>
      </dl>

      {/* True Understanding vs. Surface Accuracy Comparison */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            True Understanding vs. Surface Accuracy
          </h4>
          <span className="font-mono text-[11px] text-slate-600">
            Gap: {analytics.illusionGapPoints > 0 ? `+${analytics.illusionGapPoints}` : analytics.illusionGapPoints} pts
          </span>
        </div>

        <div className="mt-3 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                Surface Accuracy (Exam Score)
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {metrics.surfaceAccuracyPercent}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                role="progressbar"
                aria-label="Surface Accuracy"
                aria-valuenow={metrics.surfaceAccuracyPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{ width: `${metrics.surfaceAccuracyPercent}%` }}
                className="h-full rounded-full bg-slate-700 transition-all"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                True Understanding (Verified DAG Depth)
              </span>
              <span className="font-mono font-semibold text-emerald-700">
                {metrics.trueUnderstandingPercent}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                role="progressbar"
                aria-label="True Understanding"
                aria-valuenow={metrics.trueUnderstandingPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{ width: `${metrics.trueUnderstandingPercent}%` }}
                className={cn(
                  "h-full rounded-full transition-all",
                  analytics.alignmentStatus === "illusion_warning"
                    ? "bg-amber-500"
                    : "bg-emerald-600",
                )}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Constrained Exam Progression Timeline */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Constrained Exam Progression
          </h4>
          {analytics.attemptProgression.length > 0 ? (
            <button
              type="button"
              onClick={() => setActiveTab("exam")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
            >
              <span>Re-Test Apprentice</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {analytics.attemptProgression.length === 0 ? (
          <div className="mt-3 flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-600">
              No exam runs yet. Attempt #1 establishes your apprentice&apos;s
              baseline score before misconception repairs.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("exam")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <span>Run First Constrained Exam</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {analytics.attemptProgression.map((point) => (
              <div
                key={point.id}
                data-testid={`attempt-bar-${point.attemptNumber}`}
                className="rounded-md border border-slate-200 bg-slate-50/60 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      Attempt #{point.attemptNumber}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600">
                      {point.passedCount}/{point.totalCount} passed
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {point.deltaFromPrevious !== null ? (
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                          point.deltaFromPrevious > 0
                            ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                            : point.deltaFromPrevious < 0
                              ? "border-rose-200 bg-rose-100 text-rose-800"
                              : "border-slate-200 bg-white text-slate-700",
                        )}
                      >
                        {formatDeltaLabel(point.deltaFromPrevious)}
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                        Baseline
                      </span>
                    )}
                    <span className="font-mono font-semibold text-slate-950">
                      {point.scorePercent}%
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${point.scorePercent}%` }}
                    className={cn(
                      "h-full rounded-full transition-all",
                      point.scorePercent === 100
                        ? "bg-emerald-600"
                        : point.scorePercent >= 50
                          ? "bg-amber-500"
                          : "bg-rose-600",
                    )}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Prerequisite Mastery Distribution & Interactive Node Chips */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
          Prerequisite Mastery Distribution ({metrics.totalNodesCount} Nodes)
        </h4>

        <div
          aria-label="Prerequisite mastery proportion bar"
          className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100"
        >
          {(
            [
              {
                key: "solid",
                width: masteryBreakdown.solid.percent,
                colorClass: "bg-[var(--mastery-solid)]",
              },
              {
                key: "shaky",
                width: masteryBreakdown.shaky.percent,
                colorClass: "bg-[var(--mastery-shaky)]",
              },
              {
                key: "flawed",
                width: masteryBreakdown.flawed.percent,
                colorClass: "bg-[var(--mastery-flawed)]",
              },
              {
                key: "unverified",
                width: masteryBreakdown.unverified.percent,
                colorClass: "bg-[var(--mastery-unverified)]",
              },
            ] as const
          ).map((segment) =>
            segment.width > 0 ? (
              <div
                key={segment.key}
                style={{ width: `${segment.width}%` }}
                className={cn("h-full transition-all", segment.colorClass)}
              />
            ) : null,
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { key: "solid", label: "Solid", entry: masteryBreakdown.solid },
              { key: "shaky", label: "Shaky", entry: masteryBreakdown.shaky },
              { key: "flawed", label: "Flawed", entry: masteryBreakdown.flawed },
              {
                key: "unverified",
                label: "Unverified",
                entry: masteryBreakdown.unverified,
              },
            ] as const
          ).map((item) => {
            const meta = MASTERY_META[item.key];
            return (
              <div
                key={item.key}
                className={cn(
                  "rounded-md border px-2.5 py-2 text-center",
                  meta.badgeClasses,
                )}
              >
                <div className="font-mono text-sm font-bold">
                  {item.entry.count}
                </div>
                <div className="text-[11px] font-medium">
                  {item.label} ({item.entry.percent}%)
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          {sortedNodes.map((node) => {
            const meta = MASTERY_META[node.mastery];
            return (
              <div
                key={node.id}
                className="inline-flex items-center overflow-hidden rounded-md border border-slate-200 bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                >
                  <span
                    className={cn("h-2 w-2 rounded-full", meta.dotClasses)}
                    aria-hidden="true"
                  />
                  <span>{node.label}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    ({meta.label})
                  </span>
                </button>
                {node.mastery === "flawed" ? (
                  <button
                    type="button"
                    aria-label={`Patch ${node.label}`}
                    onClick={() => handlePatchNode(node.id)}
                    className="inline-flex items-center gap-1 border-l border-rose-200 bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-900 transition-colors hover:bg-rose-200 cursor-pointer"
                  >
                    <Wrench className="h-3 w-3" aria-hidden="true" />
                    <span>Patch</span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Misconception Taxonomy Resolution Summary */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Misconception Taxonomy Resolution
          </h4>
          {analytics.unresolvedMisconceptionsCount > 0 ? (
            <button
              type="button"
              onClick={() => setActiveTab("autopsy")}
              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 transition-colors hover:bg-rose-100 cursor-pointer"
            >
              <span>Review Autopsy</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {analytics.taxonomyBreakdown.length === 0 ? (
          <p className="mt-2.5 text-xs text-slate-600">
            Zero misconceptions logged so far in this session.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {analytics.taxonomyBreakdown.map((entry) => {
              const meta = MISCONCEPTION_CATEGORY_META[entry.category];
              return (
                <li
                  key={entry.category}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2"
                >
                  <span
                    className={cn(
                      "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold",
                      meta.badgeClasses,
                    )}
                  >
                    {entry.label}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Resolved: {entry.resolved}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-800">
                      Unresolved: {entry.unresolved}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Exportable Session Audit Report Bar */}
      <section className="rounded-lg border border-slate-200 bg-slate-50/80 p-4">
        <div className="flex flex-col gap-1">
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Exportable Session Audit Report
          </h4>
          <p className="text-[11px] text-slate-600">
            Download a portable Markdown or JSON evaluation snapshot of metrics,
            graph mastery, exam progression, and misconception diffs.
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Markdown Audit (.md)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download JSON Snapshot (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void handleCopyMarkdown();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            {copyFeedback?.kind === "success" ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Copy Markdown Report</span>
          </button>
        </div>

        {copyFeedback ? (
          <p
            role="status"
            className={cn(
              "mt-2.5 text-xs font-semibold",
              copyFeedback.kind === "success"
                ? "text-emerald-800"
                : "text-amber-800",
            )}
          >
            {copyFeedback.message}
          </p>
        ) : null}

        {exportError ? (
          <p role="alert" className="mt-2 text-xs font-medium text-rose-800">
            {exportError}
          </p>
        ) : null}
      </section>

      {/* Cross-Session Progress Strip (visible when sessions.length >= 2) */}
      {sessions.length >= 2 ? (
        <section
          data-testid="cross-session-progress"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
        >
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Cross-Session Learning Progress
          </h4>
          <dl className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
              <dt className="font-mono text-[10px] text-slate-500 uppercase">
                Sessions Tracked
              </dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-slate-900">
                {sessions.length}
              </dd>
            </div>
            <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2">
              <dt className="font-mono text-[10px] text-emerald-800 uppercase">
                Misconceptions Resolved
              </dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-emerald-900">
                {sessions.reduce(
                  (total, item) =>
                    total +
                    item.misconceptions.filter((diff) => diff.resolved).length,
                  0,
                )}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
              <dt className="font-mono text-[10px] text-slate-500 uppercase">
                Peak Mastery Delta
              </dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-slate-900">
                {formatDeltaLabel(
                  Math.max(
                    ...sessions.map(
                      (item) => item.metrics.masteryDeltaPercent,
                    ),
                  ),
                )}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      {/* Evaluation Methodology & Scoring Formula */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <button
          type="button"
          aria-expanded={isMethodologyOpen}
          onClick={() => setIsMethodologyOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>Evaluation Methodology &amp; Scoring Formula</span>
          </span>
          {isMethodologyOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown
              className="h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
          )}
        </button>

        {isMethodologyOpen ? (
          <div
            data-testid="methodology-details-panel"
            className="space-y-2.5 border-t border-slate-200 px-4 py-3 text-xs leading-relaxed text-slate-700"
          >
            <div>
              <p className="font-semibold text-slate-900">
                True Understanding Formula
              </p>
              <p className="mt-0.5">
                Each prerequisite node is weighted by diagnostic depth (
                <span className="font-mono">solid = 1.0</span>,{" "}
                <span className="font-mono">shaky = 0.4</span>,{" "}
                <span className="font-mono">unverified = 0</span>,{" "}
                <span className="font-mono">flawed = 0</span>) averaged across the
                DAG, minus{" "}
                <span className="font-mono">10 pts</span> per unresolved
                misconception.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">
                Illusion Gap Warning Threshold
              </p>
              <p className="mt-0.5">
                Whenever{" "}
                <span className="font-mono">
                  Surface Accuracy − True Understanding &gt;= 15 pts
                </span>
                , TeachBack flags an{" "}
                <span className="font-semibold text-amber-800">
                  Illusion of Competence
                </span>{" "}
                warning—preventing brittle exam scores from masking shaky or
                unverified fundamentals.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">
                4-Agent Epistemic Isolation Pipeline
              </p>
              <p className="mt-0.5">
                <span className="font-semibold">Graph Architect</span> maps the
                topic into an acyclic prerequisite DAG;{" "}
                <span className="font-semibold">Naive Apprentice</span> records
                only student-authored rules;{" "}
                <span className="font-semibold">Constrained Exam Solver</span>{" "}
                is server-gated to cite active non-superseded rules without
                outside textbook facts; and{" "}
                <span className="font-semibold">Misconception Diagnostician</span>{" "}
                traces exam failures back to student quotes for targeted repair.
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
