import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type {
  KnowledgeGraph,
  KnowledgeNode,
  MasteryState,
  MisconceptionDiff,
  TaughtRule,
} from "@/types";

export interface MasteryMetaEntry {
  label: "Unverified" | "Solid" | "Shaky" | "Flawed";
  cssVar: string;
  hexColor: string;
  badgeClasses: string;
  cardClasses: string;
  dotClasses: string;
}

export const MASTERY_META: Readonly<Record<MasteryState, MasteryMetaEntry>> = {
  unverified: {
    label: "Unverified",
    cssVar: "var(--mastery-unverified)",
    hexColor: "#64748b",
    badgeClasses:
      "border-[var(--mastery-unverified-border)] bg-[var(--mastery-unverified-surface)] text-slate-700",
    cardClasses: "border-slate-300 bg-white",
    dotClasses: "bg-[var(--mastery-unverified)]",
  },
  solid: {
    label: "Solid",
    cssVar: "var(--mastery-solid)",
    hexColor: "#059669",
    badgeClasses:
      "border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)] text-emerald-800",
    cardClasses:
      "border-[var(--mastery-solid-border)] bg-[var(--mastery-solid-surface)]/45",
    dotClasses: "bg-[var(--mastery-solid)]",
  },
  shaky: {
    label: "Shaky",
    cssVar: "var(--mastery-shaky)",
    hexColor: "#d97706",
    badgeClasses:
      "border-[var(--mastery-shaky-border)] bg-[var(--mastery-shaky-surface)] text-amber-800",
    cardClasses:
      "border-[var(--mastery-shaky-border)] bg-[var(--mastery-shaky-surface)]/55",
    dotClasses: "bg-[var(--mastery-shaky)]",
  },
  flawed: {
    label: "Flawed",
    cssVar: "var(--mastery-flawed)",
    hexColor: "#e11d48",
    badgeClasses:
      "border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] text-rose-800",
    cardClasses:
      "border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)]/65",
    dotClasses: "bg-[var(--mastery-flawed)]",
  },
};

export interface MasteryNodeData extends Record<string, unknown> {
  node: KnowledgeNode;
  isSelected: boolean;
  isPatchTarget: boolean;
  hasUnresolvedMisconception: boolean;
  linkedRulesCount: number;
}

export type MasteryFlowNode = Node<MasteryNodeData, "masteryNode">;

export interface BuildReactFlowElementsParams {
  graph: KnowledgeGraph;
  taughtRules: TaughtRule[];
  misconceptions: MisconceptionDiff[];
  selectedNodeId: string | null;
  patchTargetNodeId: string | null;
}

export interface BuiltReactFlowElements {
  nodes: MasteryFlowNode[];
  edges: Edge[];
}

const HORIZONTAL_NODE_SPACING_PX = 280;
const VERTICAL_TIER_SPACING_PX = 175;
const DEFAULT_NODE_WIDTH_PX = 236;
const DEFAULT_NODE_HEIGHT_PX = 108;

/**
 * Deterministically maps a TeachBack KnowledgeGraph into top-to-bottom tiered
 * React Flow nodes and color/animation-coded prerequisite edges without overlaps.
 */
export function buildReactFlowElements(
  params: BuildReactFlowElementsParams,
): BuiltReactFlowElements {
  const {
    graph,
    taughtRules,
    misconceptions,
    selectedNodeId,
    patchTargetNodeId,
  } = params;

  const unresolvedBrokenNodeIds = new Set(
    misconceptions
      .filter((item) => !item.resolved)
      .map((item) => item.brokenNodeId),
  );

  const linkedRuleCountByNode = new Map<string, number>();
  for (const rule of taughtRules) {
    for (const nodeId of rule.nodeIds) {
      linkedRuleCountByNode.set(
        nodeId,
        (linkedRuleCountByNode.get(nodeId) ?? 0) + 1,
      );
    }
  }

  const tierGroups = new Map<number, KnowledgeNode[]>();
  for (const node of graph.nodes) {
    const existing = tierGroups.get(node.tier);
    if (existing) {
      existing.push(node);
    } else {
      tierGroups.set(node.tier, [node]);
    }
  }

  const sortedTiers = Array.from(tierGroups.keys()).sort((a, b) => a - b);
  const positionByNodeId = new Map<string, { x: number; y: number }>();

  for (const tier of sortedTiers) {
    const tierNodes = tierGroups.get(tier) ?? [];
    const count = tierNodes.length;
    tierNodes.forEach((node, index) => {
      const centeredOffset = index - (count - 1) / 2;
      positionByNodeId.set(node.id, {
        x: Math.round(centeredOffset * HORIZONTAL_NODE_SPACING_PX),
        y: tier * VERTICAL_TIER_SPACING_PX,
      });
    });
  }

  const nodes: MasteryFlowNode[] = graph.nodes.map((node) => {
    const position = positionByNodeId.get(node.id) ?? {
      x: 0,
      y: node.tier * VERTICAL_TIER_SPACING_PX,
    };

    return {
      id: node.id,
      type: "masteryNode",
      position,
      width: DEFAULT_NODE_WIDTH_PX,
      height: DEFAULT_NODE_HEIGHT_PX,
      selected: node.id === selectedNodeId,
      data: {
        node,
        isSelected: node.id === selectedNodeId,
        isPatchTarget: node.id === patchTargetNodeId,
        hasUnresolvedMisconception: unresolvedBrokenNodeIds.has(node.id),
        linkedRulesCount: linkedRuleCountByNode.get(node.id) ?? 0,
      },
    };
  });

  const masteryByNodeId = new Map<string, MasteryState>(
    graph.nodes.map((node) => [node.id, node.mastery]),
  );

  const edges: Edge[] = graph.edges.map((edge) => {
    const sourceMastery = masteryByNodeId.get(edge.source);
    const targetMastery = masteryByNodeId.get(edge.target);

    const hasFlawedEndpoint =
      sourceMastery === "flawed" ||
      targetMastery === "flawed" ||
      unresolvedBrokenNodeIds.has(edge.source) ||
      unresolvedBrokenNodeIds.has(edge.target);

    const hasShakyEndpoint =
      !hasFlawedEndpoint &&
      (sourceMastery === "shaky" || targetMastery === "shaky");

    const bothSolid =
      sourceMastery === "solid" &&
      targetMastery === "solid" &&
      !unresolvedBrokenNodeIds.has(edge.source) &&
      !unresolvedBrokenNodeIds.has(edge.target);

    const animated = hasFlawedEndpoint || hasShakyEndpoint;
    const strokeColor = hasFlawedEndpoint
      ? MASTERY_META.flawed.hexColor
      : hasShakyEndpoint
        ? MASTERY_META.shaky.hexColor
        : bothSolid
          ? MASTERY_META.solid.hexColor
          : "#94a3b8";

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "smoothstep",
      label: edge.relationLabel,
      animated,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
      },
      style: {
        stroke: strokeColor,
        strokeWidth: hasFlawedEndpoint
          ? 2.25
          : hasShakyEndpoint || bothSolid
            ? 2
            : 1.5,
      },
      labelStyle: {
        fill: "#334155",
        fontSize: 11,
        fontWeight: 600,
      },
      labelBgStyle: {
        fill: "#ffffff",
        fillOpacity: 0.92,
      },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
    };
  });

  return { nodes, edges };
}
