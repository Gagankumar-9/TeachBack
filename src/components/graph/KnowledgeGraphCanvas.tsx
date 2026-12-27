"use client";

import "@xyflow/react/dist/style.css";

import { useEffect, useMemo } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type NodeTypes,
} from "@xyflow/react";
import { GitBranch, Maximize2 } from "lucide-react";
import { MasteryNode } from "@/components/graph/MasteryNode";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import {
  buildReactFlowElements,
  MASTERY_META,
  type MasteryFlowNode,
} from "@/lib/graph-layout";

const nodeTypes: NodeTypes = {
  masteryNode: MasteryNode,
};

function KnowledgeGraphCanvasInner() {
  const {
    activeSession,
    selectedNodeId,
    patchTargetNodeId,
    setSelectedNodeId,
  } = useTeachBack();
  const { fitView } = useReactFlow();

  const sessionId = activeSession?.id ?? "";
  const nodeCount = activeSession?.graph.nodes.length ?? 0;

  useEffect(() => {
    if (!sessionId || nodeCount === 0) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      void fitView({ padding: 0.18, duration: 200 });
    });

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [fitView, sessionId, nodeCount]);

  const { nodes, edges } = useMemo(() => {
    if (!activeSession) {
      return { nodes: [], edges: [] };
    }

    return buildReactFlowElements({
      graph: activeSession.graph,
      taughtRules: activeSession.taughtRules,
      misconceptions: activeSession.misconceptions,
      selectedNodeId,
      patchTargetNodeId,
    });
  }, [activeSession, selectedNodeId, patchTargetNodeId]);

  const sortedQuickNodes = useMemo(() => {
    if (!activeSession) {
      return [];
    }
    return [...activeSession.graph.nodes].sort((a, b) => a.tier - b.tier);
  }, [activeSession]);

  if (!activeSession) {
    return null;
  }

  const { graph, metrics } = activeSession;

  return (
    <div className="flex flex-col">
      {/* Top Graph Header Strip */}
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 shrink-0 text-slate-700" />
            <h2 className="truncate text-xs font-semibold tracking-wide text-slate-900 uppercase">
              {graph.topic}
            </h2>
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
            {graph.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-800">
            {metrics.solidNodesCount} Solid
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-shaky-border)] bg-[var(--mastery-shaky-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-amber-800">
            {metrics.shakyNodesCount} Shaky
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-rose-800">
            {metrics.flawedNodesCount} Flawed
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--mastery-unverified-border)] bg-[var(--mastery-unverified-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700">
            {metrics.unverifiedNodesCount} Unverified
          </span>

          <button
            type="button"
            onClick={() => {
              void fitView({ padding: 0.18, duration: 250 });
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <Maximize2 className="h-3 w-3" />
            <span>Fit View</span>
          </button>
        </div>
      </div>

      {/* Interactive React Flow Canvas */}
      <div className="h-[440px] w-full bg-slate-50/40 lg:h-[520px]">
        <ReactFlow<MasteryFlowNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          nodesDraggable={false}
          nodesConnectable={false}
          onNodeClick={(_, clickedNode) => {
            setSelectedNodeId(
              selectedNodeId === clickedNode.id ? null : clickedNode.id,
            );
          }}
          onPaneClick={() => setSelectedNodeId(null)}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} color="#cbd5e1" />
          <Controls showInteractive={false} />
          <MiniMap<MasteryFlowNode>
            nodeColor={(flowNode) =>
              MASTERY_META[flowNode.data.node.mastery].hexColor
            }
            pannable
            zoomable
          />
        </ReactFlow>
      </div>

      {/* Keyboard-Accessible Node Quick-Select Bar */}
      <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Quick Select
          </span>
          {sortedQuickNodes.map((node) => {
            const meta = MASTERY_META[node.mastery];
            const isSelected = selectedNodeId === node.id;

            return (
              <button
                key={node.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Select ${node.label}`}
                onClick={() => setSelectedNodeId(isSelected ? null : node.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  isSelected
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("h-1.5 w-1.5 rounded-full", meta.dotClasses)}
                />
                <span>
                  T{node.tier} · {node.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function KnowledgeGraphCanvas() {
  return (
    <ReactFlowProvider>
      <KnowledgeGraphCanvasInner />
    </ReactFlowProvider>
  );
}
