import type {
  ExamRun,
  KnowledgeGraph,
  MasteryMetrics,
  MasteryState,
  MisconceptionDiff,
} from "@/types";

export interface DagValidationResult {
  valid: boolean;
  errors: string[];
}

const MASTERY_WEIGHTS: Readonly<Record<MasteryState, number>> = {
  solid: 1.0,
  shaky: 0.4,
  unverified: 0,
  flawed: 0,
};

const UNRESOLVED_MISCONCEPTION_PENALTY_POINTS = 10;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToTenths(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Validates that a knowledge graph has unique node references, no self-loops,
 * valid endpoint IDs on every edge, and an acyclic prerequisite topology (via Kahn's algorithm).
 */
export function validateGraphIsDAG(graph: KnowledgeGraph): DagValidationResult {
  const errors: string[] = [];
  const nodeIds = new Set<string>();

  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node ID "${node.id}" found in knowledge graph.`);
      continue;
    }
    nodeIds.add(node.id);
  }

  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const nodeId of nodeIds) {
    adjacency.set(nodeId, []);
    inDegree.set(nodeId, 0);
  }

  const seenEdgeIds = new Set<string>();

  for (const edge of graph.edges) {
    if (seenEdgeIds.has(edge.id)) {
      errors.push(`Duplicate edge ID "${edge.id}" found in knowledge graph.`);
    } else {
      seenEdgeIds.add(edge.id);
    }

    const sourceExists = nodeIds.has(edge.source);
    const targetExists = nodeIds.has(edge.target);

    if (!sourceExists) {
      errors.push(
        `Edge "${edge.id}" references missing source node "${edge.source}".`,
      );
    }
    if (!targetExists) {
      errors.push(
        `Edge "${edge.id}" references missing target node "${edge.target}".`,
      );
    }
    if (edge.source === edge.target) {
      errors.push(
        `Edge "${edge.id}" creates a self-loop on node "${edge.source}".`,
      );
      continue;
    }

    if (sourceExists && targetExists) {
      const neighbors = adjacency.get(edge.source);
      if (neighbors) {
        neighbors.push(edge.target);
      }
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [nodeId, degree] of inDegree.entries()) {
    if (degree === 0) {
      queue.push(nodeId);
    }
  }

  let head = 0;
  let visitedCount = 0;

  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (current === undefined) {
      continue;
    }

    visitedCount += 1;
    const neighbors = adjacency.get(current) ?? [];

    for (const neighbor of neighbors) {
      const nextDegree = (inDegree.get(neighbor) ?? 0) - 1;
      inDegree.set(neighbor, nextDegree);
      if (nextDegree === 0) {
        queue.push(neighbor);
      }
    }
  }

  if (visitedCount !== nodeIds.size) {
    const cyclicOrBlocked: string[] = [];
    for (const [nodeId, degree] of inDegree.entries()) {
      if (degree > 0) {
        cyclicOrBlocked.push(nodeId);
      }
    }
    errors.push(
      `Cycle detected in prerequisite graph involving nodes: ${cyclicOrBlocked.join(", ")}.`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Computes deterministic mastery counts, surface exam accuracy, weighted true understanding,
 * and cross-attempt mastery delta from the current graph, exam history, and misconceptions.
 */
export function computeMasteryMetrics(
  graph: KnowledgeGraph,
  examRuns: ExamRun[],
  misconceptions: MisconceptionDiff[],
): MasteryMetrics {
  let solidNodesCount = 0;
  let shakyNodesCount = 0;
  let flawedNodesCount = 0;
  let unverifiedNodesCount = 0;
  let weightedNodeSum = 0;

  for (const node of graph.nodes) {
    weightedNodeSum += MASTERY_WEIGHTS[node.mastery];
    switch (node.mastery) {
      case "solid":
        solidNodesCount += 1;
        break;
      case "shaky":
        shakyNodesCount += 1;
        break;
      case "flawed":
        flawedNodesCount += 1;
        break;
      case "unverified":
        unverifiedNodesCount += 1;
        break;
    }
  }

  const totalNodesCount = graph.nodes.length;
  const sortedRuns = [...examRuns].sort(
    (a, b) => a.attemptNumber - b.attemptNumber,
  );

  const firstRun = sortedRuns[0];
  const latestRun = sortedRuns[sortedRuns.length - 1];

  const surfaceAccuracyPercent = latestRun
    ? clamp(roundToTenths(latestRun.scorePercent), 0, 100)
    : 0;

  const masteryDeltaPercent =
    sortedRuns.length >= 2 && firstRun && latestRun
      ? clamp(
          roundToTenths(latestRun.scorePercent - firstRun.scorePercent),
          -100,
          100,
        )
      : 0;

  const unresolvedCount = misconceptions.filter((item) => !item.resolved).length;
  const baseUnderstandingPercent =
    totalNodesCount > 0 ? (weightedNodeSum / totalNodesCount) * 100 : 0;
  const penaltyPoints =
    unresolvedCount * UNRESOLVED_MISCONCEPTION_PENALTY_POINTS;

  const trueUnderstandingPercent =
    totalNodesCount > 0
      ? clamp(Math.round(baseUnderstandingPercent - penaltyPoints), 0, 100)
      : 0;

  return {
    surfaceAccuracyPercent,
    trueUnderstandingPercent,
    masteryDeltaPercent,
    solidNodesCount,
    shakyNodesCount,
    flawedNodesCount,
    unverifiedNodesCount,
    totalNodesCount,
  };
}
