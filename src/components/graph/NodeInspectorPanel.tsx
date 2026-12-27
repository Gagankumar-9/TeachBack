"use client";

import {
  AlertOctagon,
  ArrowLeftRight,
  BookMarked,
  Crosshair,
  Quote,
  X,
} from "lucide-react";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import { MASTERY_META } from "@/lib/graph-layout";
import type { KnowledgeNode } from "@/types";

export function NodeInspectorPanel() {
  const {
    activeSession,
    selectedNodeId,
    setSelectedNodeId,
    setPatchTargetNodeId,
    setActiveTab,
  } = useTeachBack();

  if (!activeSession) {
    return null;
  }

  const selectedNode = activeSession.graph.nodes.find(
    (node) => node.id === selectedNodeId,
  );

  if (!selectedNode) {
    return (
      <div className="border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
        Click any node in the graph to inspect prerequisites, evidence quotes,
        and linked rules.
      </div>
    );
  }

  const meta = MASTERY_META[selectedNode.mastery];
  const nodeById = new Map<string, KnowledgeNode>(
    activeSession.graph.nodes.map((node) => [node.id, node]),
  );

  const incomingPrerequisites = activeSession.graph.edges
    .filter((edge) => edge.target === selectedNode.id)
    .map((edge) => ({
      edgeId: edge.id,
      relationLabel: edge.relationLabel,
      node: nodeById.get(edge.source),
    }))
    .filter(
      (
        item,
      ): item is {
        edgeId: string;
        relationLabel: string;
        node: KnowledgeNode;
      } => item.node !== undefined,
    );

  const outgoingUnlocks = activeSession.graph.edges
    .filter((edge) => edge.source === selectedNode.id)
    .map((edge) => ({
      edgeId: edge.id,
      relationLabel: edge.relationLabel,
      node: nodeById.get(edge.target),
    }))
    .filter(
      (
        item,
      ): item is {
        edgeId: string;
        relationLabel: string;
        node: KnowledgeNode;
      } => item.node !== undefined,
    );

  const linkedRules = activeSession.taughtRules.filter((rule) =>
    rule.nodeIds.includes(selectedNode.id),
  );

  const activeMisconception = activeSession.misconceptions.find(
    (item) => !item.resolved && item.brokenNodeId === selectedNode.id,
  );

  return (
    <div
      data-testid="node-inspector-panel"
      className="border-t border-slate-200 bg-white p-4"
    >
      <div className="flex flex-col gap-3">
        {/* Inspector Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                Tier {selectedNode.tier}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  meta.badgeClasses,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("h-1.5 w-1.5 rounded-full", meta.dotClasses)}
                />
                {meta.label}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-950">
              {selectedNode.label}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPatchTargetNodeId(selectedNode.id);
                setActiveTab("teach");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Focus Teaching on This Node</span>
            </button>

            <button
              type="button"
              aria-label="Close node inspector"
              onClick={() => setSelectedNodeId(null)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-700">
          {selectedNode.description}
        </p>

        {/* Active Misconception Alert */}
        {activeMisconception ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] p-3 text-xs text-rose-950"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-800">
                <AlertOctagon className="h-3.5 w-3.5 text-[var(--mastery-flawed)]" />
                Active Misconception
              </span>
              <span className="rounded border border-rose-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-rose-800">
                {activeMisconception.category}
              </span>
            </div>
            <p className="mt-1.5 italic text-rose-900">
              &ldquo;{activeMisconception.studentQuote}&rdquo;
            </p>
            <p className="mt-1.5 font-medium text-rose-950">
              Patch Prompt: {activeMisconception.targetedPatchPrompt}
            </p>
          </div>
        ) : null}

        {/* Prerequisites & Unlocks */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              <ArrowLeftRight className="h-3 w-3" />
              Prerequisites (Incoming)
            </p>
            {incomingPrerequisites.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {incomingPrerequisites.map((dep) => (
                  <button
                    key={dep.edgeId}
                    type="button"
                    onClick={() => setSelectedNodeId(dep.node.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-slate-900 cursor-pointer"
                  >
                    <span>{dep.node.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ({dep.relationLabel})
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">
                None (Foundational Tier 0)
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              <ArrowLeftRight className="h-3 w-3" />
              Unlocks (Outgoing)
            </p>
            {outgoingUnlocks.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {outgoingUnlocks.map((dep) => (
                  <button
                    key={dep.edgeId}
                    type="button"
                    onClick={() => setSelectedNodeId(dep.node.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-slate-900 cursor-pointer"
                  >
                    <span>{dep.node.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ({dep.relationLabel})
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">
                None (Synthesis Node)
              </p>
            )}
          </div>
        </div>

        {/* Linked Rules & Evidence Quotes */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              <BookMarked className="h-3 w-3" />
              Taught Rules Linked ({linkedRules.length})
            </p>
            {linkedRules.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5">
                {linkedRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="rounded border border-slate-200 bg-white p-2 text-[11px] text-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900">
                        {rule.ruleText}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase",
                          rule.status === "active"
                            ? "bg-emerald-50 text-emerald-800"
                            : rule.status === "flawed"
                              ? "bg-rose-50 text-rose-800"
                              : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {rule.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] italic text-slate-500">
                      &ldquo;{rule.sourceQuote}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">
                No taught rules mapped to this prerequisite yet.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              <Quote className="h-3 w-3" />
              Student Evidence Quotes ({selectedNode.evidenceQuotes.length})
            </p>
            {selectedNode.evidenceQuotes.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {selectedNode.evidenceQuotes.map((quote, idx) => (
                  <li
                    key={`${selectedNode.id}-quote-${idx}`}
                    className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px] italic text-slate-700"
                  >
                    &ldquo;{quote}&rdquo;
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">
                Not taught yet — explain this concept to your apprentice.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
