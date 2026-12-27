"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  XOctagon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { MASTERY_META, type MasteryFlowNode } from "@/lib/graph-layout";
import type { MasteryState } from "@/types";

function renderMasteryIcon(state: MasteryState) {
  switch (state) {
    case "solid":
      return <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "shaky":
      return <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "flawed":
      return <XOctagon className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "unverified":
      return <CircleDashed className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
}

export function MasteryNode({ data }: NodeProps<MasteryFlowNode>) {
  const {
    node,
    isSelected,
    isPatchTarget,
    hasUnresolvedMisconception,
    linkedRulesCount,
  } = data;

  const meta = MASTERY_META[node.mastery];
  const showMisconceptionAlert =
    node.mastery === "flawed" || hasUnresolvedMisconception;

  return (
    <div
      data-testid={`graph-node-${node.id}`}
      data-node-id={node.id}
      data-mastery={node.mastery}
      className={cn(
        "relative w-[236px] rounded-xl border p-3 shadow-xs transition-all select-none",
        meta.cardClasses,
        isSelected && "ring-2 ring-slate-900 ring-offset-2 shadow-sm",
        showMisconceptionAlert &&
          !isSelected &&
          "ring-2 ring-rose-400/70 ring-offset-1",
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400"
      />

      {/* Header Strip */}
      <div className="flex items-center justify-between gap-2">
        <span className="rounded border border-slate-200 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
          Tier {node.tier}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
            meta.badgeClasses,
          )}
        >
          {renderMasteryIcon(node.mastery)}
          <span>{meta.label}</span>
        </span>
      </div>

      {/* Node Title */}
      <p className="mt-2 text-xs leading-snug font-semibold text-slate-950">
        {node.label}
      </p>

      {/* Metadata & Alert Indicators */}
      {(node.evidenceQuotes.length > 0 ||
        linkedRulesCount > 0 ||
        showMisconceptionAlert ||
        isPatchTarget) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {showMisconceptionAlert ? (
            <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-800">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--mastery-flawed)]"
              />
              Misconception
            </span>
          ) : null}

          {isPatchTarget ? (
            <span className="inline-flex items-center rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
              Patch Target
            </span>
          ) : null}

          {node.evidenceQuotes.length > 0 ? (
            <span className="rounded border border-slate-200 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              {node.evidenceQuotes.length} quote
              {node.evidenceQuotes.length === 1 ? "" : "s"}
            </span>
          ) : null}

          {linkedRulesCount > 0 ? (
            <span className="rounded border border-slate-200 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              {linkedRulesCount} rule{linkedRulesCount === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400"
      />
    </div>
  );
}
