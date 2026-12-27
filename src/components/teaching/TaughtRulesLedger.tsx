"use client";

import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, History, XOctagon } from "lucide-react";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import type { TaughtRuleStatus } from "@/types";

type RuleFilter = "all" | TaughtRuleStatus;

const FILTER_OPTIONS: ReadonlyArray<{
  key: RuleFilter;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "flawed", label: "Flawed" },
  { key: "superseded", label: "Superseded" },
];

function getRuleStatusBadge(status: TaughtRuleStatus): {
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

export function TaughtRulesLedger() {
  const { activeSession, setSelectedNodeId } = useTeachBack();
  const [filter, setFilter] = useState<RuleFilter>("all");

  const nodeLabelById = useMemo(() => {
    if (!activeSession) {
      return new Map<string, string>();
    }
    return new Map(
      activeSession.graph.nodes.map((node) => [node.id, node.label]),
    );
  }, [activeSession]);

  if (!activeSession) {
    return null;
  }

  const { taughtRules } = activeSession;

  const counts = {
    all: taughtRules.length,
    active: taughtRules.filter((rule) => rule.status === "active").length,
    flawed: taughtRules.filter((rule) => rule.status === "flawed").length,
    superseded: taughtRules.filter((rule) => rule.status === "superseded")
      .length,
  };

  const filteredRules = [...taughtRules]
    .reverse()
    .filter((rule) => (filter === "all" ? true : rule.status === filter));

  return (
    <section
      aria-label="Taught-Rules Ledger"
      data-testid="taught-rules-ledger"
      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-slate-700" />
          <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            What Your Apprentice Currently Believes
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] px-2 py-0.5 text-emerald-800">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            {counts.active} Active
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-2 py-0.5 text-rose-800">
            <XOctagon className="h-3 w-3" aria-hidden="true" />
            {counts.flawed} Flawed
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-600">
            <History className="h-3 w-3" aria-hidden="true" />
            {counts.superseded} Superseded
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        role="group"
        aria-label="Filter taught rules"
        className="mt-3 flex flex-wrap items-center gap-1.5"
      >
        {FILTER_OPTIONS.map((option) => {
          const isPressed = filter === option.key;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={isPressed}
              onClick={() => setFilter(option.key)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                isPressed
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
              )}
            >
              {option.label} ({counts[option.key]})
            </button>
          );
        })}
      </div>

      {/* Empty or Filtered List */}
      {taughtRules.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white px-3.5 py-3 text-xs text-slate-600">
          Your apprentice&apos;s memory is currently blank. Teach your first
          rule above to populate what the apprentice believes.
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-xs text-slate-500">
          No {filter} rules recorded yet.
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {filteredRules.map((rule) => {
            const badge = getRuleStatusBadge(rule.status);
            const isSuperseded = rule.status === "superseded";

            return (
              <li
                key={rule.id}
                data-rule-status={rule.status}
                className={cn(
                  "rounded-lg border p-3 transition-colors",
                  isSuperseded
                    ? "border-slate-200 bg-slate-100/70"
                    : "border-slate-200 bg-white shadow-xs",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={cn(
                      "text-xs leading-relaxed font-medium",
                      isSuperseded
                        ? "text-slate-400 line-through"
                        : "text-slate-900",
                    )}
                  >
                    {rule.ruleText}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                      badge.classes,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>

                <p className="mt-1.5 text-[11px] italic text-slate-600">
                  &ldquo;{rule.sourceQuote}&rdquo;
                </p>

                {rule.nodeIds.length > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {rule.nodeIds.map((nodeId) => (
                      <button
                        key={`${rule.id}-${nodeId}`}
                        type="button"
                        onClick={() => setSelectedNodeId(nodeId)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
                      >
                        {nodeLabelById.get(nodeId) ?? nodeId}
                      </button>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
