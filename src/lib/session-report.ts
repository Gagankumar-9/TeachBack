import { computeMasteryMetrics } from "@/lib/domain-utils";
import { MASTERY_META } from "@/lib/graph-layout";
import { MISCONCEPTION_CATEGORY_META } from "@/lib/misconception-meta";
import type {
  MasteryMetrics,
  MisconceptionCategory,
  TeachBackSession,
} from "@/types";

export type AlignmentStatus = "illusion_warning" | "verified" | "in_progress";

export interface AttemptProgressPoint {
  id: string;
  attemptNumber: number;
  timestamp: string;
  scorePercent: number;
  passedCount: number;
  totalCount: number;
  deltaFromPrevious: number | null;
}

export interface TaxonomyBreakdownEntry {
  category: MisconceptionCategory;
  label: string;
  total: number;
  resolved: number;
  unresolved: number;
}

export interface MasteryBreakdownEntry {
  count: number;
  percent: number;
}

export interface SessionAnalytics {
  metrics: MasteryMetrics;
  illusionGapPoints: number;
  alignmentStatus: AlignmentStatus;
  unresolvedMisconceptionsCount: number;
  resolvedMisconceptionsCount: number;
  attemptProgression: AttemptProgressPoint[];
  taxonomyBreakdown: TaxonomyBreakdownEntry[];
  ruleLifecycle: {
    active: number;
    flawed: number;
    superseded: number;
    total: number;
  };
  masteryBreakdown: {
    solid: MasteryBreakdownEntry;
    shaky: MasteryBreakdownEntry;
    flawed: MasteryBreakdownEntry;
    unverified: MasteryBreakdownEntry;
  };
}

export interface SessionAuditSnapshot {
  schemaVersion: "1.0";
  exportedAt: string;
  session: TeachBackSession;
  analytics: SessionAnalytics;
}

const ORDERED_CATEGORIES: readonly MisconceptionCategory[] = [
  "missing_prerequisite",
  "overgeneralization",
  "causal_reversal",
  "boundary_blindness",
  "surface_memorization",
];

function roundToTenths(value: number): number {
  return Math.round(value * 10) / 10;
}

function toIntegerPercent(count: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((count / total) * 100);
}

function formatDeltaPercent(delta: number): string {
  if (delta > 0) {
    return `+${delta}%`;
  }
  return `${delta}%`;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n+/g, " ").trim();
}

/**
 * Computes canonical mastery analytics, Illusion-of-Competence warnings,
 * cross-attempt progression, taxonomy resolution stats, and rule lifecycle counts.
 */
export function computeSessionAnalytics(
  session: TeachBackSession,
): SessionAnalytics {
  const metrics = computeMasteryMetrics(
    session.graph,
    session.examRuns,
    session.misconceptions,
  );

  const illusionGapPoints = roundToTenths(
    metrics.surfaceAccuracyPercent - metrics.trueUnderstandingPercent,
  );

  const unresolvedMisconceptionsCount = session.misconceptions.filter(
    (item) => !item.resolved,
  ).length;
  const resolvedMisconceptionsCount =
    session.misconceptions.length - unresolvedMisconceptionsCount;

  let alignmentStatus: AlignmentStatus = "in_progress";
  if (session.examRuns.length > 0 && illusionGapPoints >= 15) {
    alignmentStatus = "illusion_warning";
  } else if (
    session.examRuns.length > 0 &&
    metrics.trueUnderstandingPercent >= 75 &&
    unresolvedMisconceptionsCount === 0
  ) {
    alignmentStatus = "verified";
  }

  const sortedRuns = [...session.examRuns].sort(
    (a, b) => a.attemptNumber - b.attemptNumber,
  );

  const attemptProgression: AttemptProgressPoint[] = sortedRuns.map(
    (run, index) => {
      const prev = index > 0 ? sortedRuns[index - 1] : undefined;
      return {
        id: run.id,
        attemptNumber: run.attemptNumber,
        timestamp: run.timestamp,
        scorePercent: run.scorePercent,
        passedCount: run.passedCount,
        totalCount: run.totalCount,
        deltaFromPrevious: prev
          ? roundToTenths(run.scorePercent - prev.scorePercent)
          : null,
      };
    },
  );

  const categoryCounts = new Map<
    MisconceptionCategory,
    { resolved: number; unresolved: number }
  >();
  for (const item of session.misconceptions) {
    const bucket = categoryCounts.get(item.category) ?? {
      resolved: 0,
      unresolved: 0,
    };
    if (item.resolved) {
      bucket.resolved += 1;
    } else {
      bucket.unresolved += 1;
    }
    categoryCounts.set(item.category, bucket);
  }

  const taxonomyBreakdown: TaxonomyBreakdownEntry[] = [];
  for (const category of ORDERED_CATEGORIES) {
    const counts = categoryCounts.get(category);
    if (!counts) {
      continue;
    }
    taxonomyBreakdown.push({
      category,
      label: MISCONCEPTION_CATEGORY_META[category].label,
      total: counts.resolved + counts.unresolved,
      resolved: counts.resolved,
      unresolved: counts.unresolved,
    });
  }

  let active = 0;
  let flawed = 0;
  let superseded = 0;
  for (const rule of session.taughtRules) {
    switch (rule.status) {
      case "active":
        active += 1;
        break;
      case "flawed":
        flawed += 1;
        break;
      case "superseded":
        superseded += 1;
        break;
    }
  }

  const totalNodes = metrics.totalNodesCount;

  return {
    metrics,
    illusionGapPoints,
    alignmentStatus,
    unresolvedMisconceptionsCount,
    resolvedMisconceptionsCount,
    attemptProgression,
    taxonomyBreakdown,
    ruleLifecycle: {
      active,
      flawed,
      superseded,
      total: session.taughtRules.length,
    },
    masteryBreakdown: {
      solid: {
        count: metrics.solidNodesCount,
        percent: toIntegerPercent(metrics.solidNodesCount, totalNodes),
      },
      shaky: {
        count: metrics.shakyNodesCount,
        percent: toIntegerPercent(metrics.shakyNodesCount, totalNodes),
      },
      flawed: {
        count: metrics.flawedNodesCount,
        percent: toIntegerPercent(metrics.flawedNodesCount, totalNodes),
      },
      unverified: {
        count: metrics.unverifiedNodesCount,
        percent: toIntegerPercent(metrics.unverifiedNodesCount, totalNodes),
      },
    },
  };
}

/**
 * Generates a filesystem-safe export filename from any topic string.
 */
export function buildSafeExportFilename(
  topic: string,
  extension: "md" | "json",
): string {
  const normalized = topic
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

  const slug = normalized.length > 0 ? normalized : "session";
  return `teachback-${slug}-audit.${extension}`;
}

function getAlignmentStatusLabel(analytics: SessionAnalytics): string {
  switch (analytics.alignmentStatus) {
    case "illusion_warning":
      return `Illusion of Competence (+${analytics.illusionGapPoints} pts gap)`;
    case "verified":
      return "Mental Model Verified";
    case "in_progress":
      return "Diagnosis In Progress";
  }
}

/**
 * Serializes a complete TeachBack session into a judge-ready Markdown audit report.
 */
export function buildSessionAuditMarkdown(session: TeachBackSession): string {
  const analytics = computeSessionAnalytics(session);
  const { metrics, ruleLifecycle } = analytics;
  const nodeLabelMap = new Map<string, string>(
    session.graph.nodes.map((node) => [node.id, node.label]),
  );

  const lines: string[] = [
    `# TeachBack Mastery Audit Report — ${session.topic}`,
    "",
    `- **Mode:** ${session.mode === "live" ? "Live AI" : "Demo / Deterministic"}`,
    `- **Updated:** ${session.updatedAt}`,
    `- **Session ID:** ${session.id}`,
    "",
    "## Executive Evaluation Metrics",
    "",
    `- **True Understanding:** ${metrics.trueUnderstandingPercent}%`,
    `- **Surface Accuracy:** ${metrics.surfaceAccuracyPercent}%`,
    `- **Mastery Delta:** ${formatDeltaPercent(metrics.masteryDeltaPercent)}`,
    `- **Illusion Gap:** ${analytics.illusionGapPoints} pts`,
    `- **Alignment Status:** ${getAlignmentStatusLabel(analytics)}`,
    `- **Rule Lifecycle:** Active ${ruleLifecycle.active} | Flawed ${ruleLifecycle.flawed} | Superseded ${ruleLifecycle.superseded} | Total ${ruleLifecycle.total}`,
    "",
    "## Prerequisite Knowledge Graph Mastery",
    "",
    "| Tier | Prerequisite | Mastery | Evidence Quotes |",
    "| --- | --- | --- | --- |",
  ];

  const sortedNodes = [...session.graph.nodes].sort(
    (a, b) => a.tier - b.tier || a.label.localeCompare(b.label),
  );

  for (const node of sortedNodes) {
    const quotes =
      node.evidenceQuotes.length > 0
        ? node.evidenceQuotes.map((q) => `"${escapeMarkdownCell(q)}"`).join("; ")
        : "—";
    lines.push(
      `| Tier ${node.tier} | ${escapeMarkdownCell(node.label)} | ${MASTERY_META[node.mastery].label} | ${quotes} |`,
    );
  }

  lines.push("", "## Constrained Exam Progression", "");
  if (analytics.attemptProgression.length === 0) {
    lines.push("_No constrained exam attempts recorded yet._");
  } else {
    lines.push(
      "| Attempt | Score | Passed / Total | Delta vs Previous |",
      "| --- | --- | --- | --- |",
    );
    for (const point of analytics.attemptProgression) {
      const deltaCell =
        point.deltaFromPrevious === null
          ? "Baseline"
          : formatDeltaPercent(point.deltaFromPrevious);
      lines.push(
        `| Attempt #${point.attemptNumber} | ${point.scorePercent}% | ${point.passedCount} / ${point.totalCount} | ${deltaCell} |`,
      );
    }
  }

  lines.push("", "## Misconception Autopsy Ledger", "");
  if (session.misconceptions.length === 0) {
    lines.push("_Zero misconceptions recorded in this session._");
  } else {
    lines.push(
      "| Status | Category | Broken Node | Student Quote | Correct Mental Model |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const item of session.misconceptions) {
      const statusLabel = item.resolved ? "Resolved" : "Unresolved";
      const categoryLabel = MISCONCEPTION_CATEGORY_META[item.category].label;
      const nodeLabel = nodeLabelMap.get(item.brokenNodeId) ?? item.brokenNodeId;
      lines.push(
        `| ${statusLabel} | ${escapeMarkdownCell(categoryLabel)} | ${escapeMarkdownCell(nodeLabel)} | "${escapeMarkdownCell(item.studentQuote)}" | ${escapeMarkdownCell(item.correctMentalModel)} |`,
      );
    }
  }

  lines.push("", "## Apprentice Taught Rules Ledger", "");
  if (session.taughtRules.length === 0) {
    lines.push("_No taught rules captured yet._");
  } else {
    lines.push(
      "| Status | Rule Text | Source Quote |",
      "| --- | --- | --- |",
    );
    for (const rule of session.taughtRules) {
      lines.push(
        `| ${rule.status} | ${escapeMarkdownCell(rule.ruleText)} | "${escapeMarkdownCell(rule.sourceQuote)}" |`,
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Serializes a complete TeachBack session and canonical analytics into JSON.
 */
export function buildSessionAuditJson(session: TeachBackSession): string {
  const snapshot: SessionAuditSnapshot = {
    schemaVersion: "1.0",
    exportedAt: new Date().toISOString(),
    session,
    analytics: computeSessionAnalytics(session),
  };
  return JSON.stringify(snapshot, null, 2);
}
