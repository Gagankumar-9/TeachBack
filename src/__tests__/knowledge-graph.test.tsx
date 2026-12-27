import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { createSessionFromScenario, DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { buildReactFlowElements } from "@/lib/graph-layout";
import { clearAllSessions, saveSession } from "@/lib/session-store";
import type { KnowledgeGraph, MisconceptionDiff, TaughtRule } from "@/types";

function mockStatusFetch(): void {
  const mockFn = vi.fn<typeof fetch>(async () => {
    return new Response(
      JSON.stringify({
        status: "ok",
        aiMode: "deterministic",
        model: "gemini-2.5-flash",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", mockFn);
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllSessions();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("buildReactFlowElements pure layout engine", () => {
  it("produces non-overlapping deterministic coordinates across tiers 0-3 for Recursion and Newton scenarios", () => {
    for (const scenario of DEMO_SCENARIOS) {
      const { nodes, edges } = buildReactFlowElements({
        graph: scenario.graph,
        taughtRules: [],
        misconceptions: [],
        selectedNodeId: null,
        patchTargetNodeId: null,
      });

      expect(nodes).toHaveLength(scenario.graph.nodes.length);
      expect(edges).toHaveLength(scenario.graph.edges.length);

      const seenCoords = new Set<string>();
      for (const flowNode of nodes) {
        const key = `${flowNode.position.x},${flowNode.position.y}`;
        expect(seenCoords.has(key)).toBe(false);
        seenCoords.add(key);
        expect(flowNode.position.y).toBe(flowNode.data.node.tier * 175);
      }

      // Check sibling horizontal spacing >= 270px inside each tier
      const tiers = new Map<number, number[]>();
      for (const flowNode of nodes) {
        const xs = tiers.get(flowNode.data.node.tier) ?? [];
        xs.push(flowNode.position.x);
        tiers.set(flowNode.data.node.tier, xs);
      }
      for (const xs of tiers.values()) {
        const sortedXs = [...xs].sort((a, b) => a - b);
        for (let i = 1; i < sortedXs.length; i += 1) {
          const prev = sortedXs[i - 1];
          const curr = sortedXs[i];
          if (prev !== undefined && curr !== undefined) {
            expect(curr - prev).toBeGreaterThanOrEqual(270);
          }
        }
      }
    }
  });

  it("animates edges touching flawed or shaky nodes and flags unresolved misconceptions", () => {
    const scenario = DEMO_SCENARIOS[0];
    expect(scenario).toBeDefined();
    if (!scenario) {
      return;
    }

    const updatedGraph: KnowledgeGraph = {
      ...scenario.graph,
      nodes: scenario.graph.nodes.map((node) =>
        node.id === "base-case"
          ? { ...node, mastery: "flawed" }
          : node.id === "call-stack"
            ? { ...node, mastery: "solid" }
            : node.id === "self-reference"
              ? { ...node, mastery: "shaky" }
              : node,
      ),
    };

    const misconceptions: MisconceptionDiff[] = [
      {
        id: "misc-1",
        questionId: scenario.examQuestions[1]?.id ?? "rec-q-edge",
        brokenNodeId: "base-case",
        category: "boundary_blindness",
        studentQuote: "Subtract 1 until finished.",
        apprenticeFlawedLogic: "Missing base case guard.",
        correctMentalModel: "Explicit base case terminates recursion.",
        targetedPatchPrompt: "Teach an explicit base case.",
        resolved: false,
      },
    ];

    const taughtRules: TaughtRule[] = [
      {
        id: "rule-1",
        ruleText: "Naturally shrinks without base case.",
        sourceQuote: "Naturally shrinks until JavaScript finishes.",
        nodeIds: ["base-case"],
        status: "flawed",
        createdAt: "2026-12-26T10:00:00.000Z",
      },
    ];

    const { nodes, edges } = buildReactFlowElements({
      graph: updatedGraph,
      taughtRules,
      misconceptions,
      selectedNodeId: "base-case",
      patchTargetNodeId: "base-case",
    });

    const baseCaseNode = nodes.find((n) => n.id === "base-case");
    expect(baseCaseNode?.data.isSelected).toBe(true);
    expect(baseCaseNode?.data.isPatchTarget).toBe(true);
    expect(baseCaseNode?.data.hasUnresolvedMisconception).toBe(true);
    expect(baseCaseNode?.data.linkedRulesCount).toBe(1);

    const flawedEdges = edges.filter(
      (edge) => edge.source === "base-case" || edge.target === "base-case",
    );
    expect(flawedEdges.length).toBeGreaterThan(0);
    for (const edge of flawedEdges) {
      expect(edge.animated).toBe(true);
    }

    const shakyEdge = edges.find(
      (edge) =>
        edge.source === "call-stack" && edge.target === "self-reference",
    );
    expect(shakyEdge?.animated).toBe(true);
  });
});

describe("KnowledgeGraphCanvas & NodeInspectorPanel integration", () => {
  it("renders React Flow canvas, mastery counts, and all 6 prerequisite nodes on Recursion demo launch", async () => {
    mockStatusFetch();

    const recursionScenario = DEMO_SCENARIOS.find(
      (s) => s.id === "recursion-base-cases",
    );
    expect(recursionScenario).toBeDefined();
    if (!recursionScenario) {
      return;
    }

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    const rightPane = screen.getByLabelText("Live Prerequisite Knowledge Graph");
    expect(await within(rightPane).findByText("6 Unverified")).toBeDefined();
    expect(within(rightPane).getByText("0 Solid")).toBeDefined();
    expect(within(rightPane).getByText("0 Shaky")).toBeDefined();
    expect(within(rightPane).getByText("0 Flawed")).toBeDefined();
    const fitViewButton = screen.getByText("Fit View").closest("button");
    expect(fitViewButton).not.toBeNull();
    if (fitViewButton) {
      fireEvent.click(fitViewButton);
    }

    for (const node of recursionScenario.graph.nodes) {
      expect(screen.getByTestId(`graph-node-${node.id}`)).toBeDefined();
    }
  });

  it("opens NodeInspectorPanel, navigates prerequisite/unlock chips, focuses patch teaching, and closes cleanly", async () => {
    mockStatusFetch();

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );

    await screen.findByText("6 Unverified");

    // Select Base Case Condition via Quick Select button
    fireEvent.click(
      screen.getByRole("button", { name: "Select Base Case Condition" }),
    );

    const inspector = await screen.findByTestId("node-inspector-panel");
    expect(
      within(inspector).getByText("Base Case Condition"),
    ).toBeDefined();
    expect(
      within(inspector).getByText(
        "Not taught yet — explain this concept to your apprentice.",
      ),
    ).toBeDefined();
    expect(
      within(inspector).getByText("None (Foundational Tier 0)"),
    ).toBeDefined();

    // Navigate via outgoing Unlock chip to State Convergence
    fireEvent.click(
      within(inspector).getByRole("button", { name: /State Convergence/i }),
    );

    expect(
      within(inspector).getByRole("heading", { name: "State Convergence" }),
    ).toBeDefined();
    expect(
      within(inspector).getByRole("button", { name: /Base Case Condition/i }),
    ).toBeDefined();

    // Click Focus Teaching on This Node -> sets patchTargetNodeId & activates 'teach' tab
    fireEvent.click(
      within(inspector).getByRole("button", {
        name: /Focus Teaching on This Node/i,
      }),
    );

    const patchBanner = await screen.findByTestId("patch-target-banner");
    expect(patchBanner.textContent).toContain("State Convergence");
    expect(screen.getByText("Teach Mode")).toBeDefined();

    // Close inspector
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Close node inspector" }),
    );
    expect(screen.queryByTestId("node-inspector-panel")).toBeNull();
  });

  it("displays active Misconception alert, linked rule quote, and pulsing flawed indicator for broken nodes", async () => {
    mockStatusFetch();

    const baseSession = createSessionFromScenario("recursion-base-cases");
    expect(baseSession).not.toBeNull();
    if (!baseSession) {
      return;
    }

    const flawedRule: TaughtRule = {
      id: "rule-flawed-1",
      ruleText: "Subtracted n - 1 naturally stops without a base case.",
      sourceQuote: "Naturally shrinks until JavaScript finishes the math.",
      nodeIds: ["base-case"],
      status: "flawed",
      createdAt: "2026-12-26T10:00:00.000Z",
    };

    const misconception: MisconceptionDiff = {
      id: "misc-flawed-1",
      questionId: baseSession.examQuestions[1]?.id ?? "rec-q-edge",
      brokenNodeId: "base-case",
      category: "boundary_blindness",
      studentQuote: "Naturally shrinks until JavaScript finishes the math.",
      apprenticeFlawedLogic:
        "No stopping guard prevents negative inputs from recursing indefinitely.",
      correctMentalModel:
        "An explicit base case like if (n <= 0) return 1 halts recursion.",
      targetedPatchPrompt:
        "Explain what explicit base case stops negative recursion.",
      resolved: false,
    };

    saveSession({
      ...baseSession,
      graph: {
        ...baseSession.graph,
        nodes: baseSession.graph.nodes.map((node) =>
          node.id === "base-case"
            ? {
                ...node,
                mastery: "flawed",
                evidenceQuotes: [
                  "Naturally shrinks until JavaScript finishes the math.",
                ],
              }
            : node,
        ),
      },
      taughtRules: [flawedRule],
      misconceptions: [misconception],
      metrics: {
        ...baseSession.metrics,
        flawedNodesCount: 1,
        unverifiedNodesCount: 5,
      },
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    const baseNodeEl = await screen.findByTestId("graph-node-base-case");
    expect(baseNodeEl.getAttribute("data-mastery")).toBe("flawed");
    expect(baseNodeEl.textContent).toContain("Misconception");

    fireEvent.click(baseNodeEl);

    const inspector = await screen.findByTestId("node-inspector-panel");
    expect(within(inspector).getByRole("alert").textContent).toContain(
      "boundary_blindness",
    );
    expect(within(inspector).getByRole("alert").textContent).toContain(
      "Explain what explicit base case stops negative recursion.",
    );
    expect(within(inspector).getByText(flawedRule.ruleText)).toBeDefined();
    expect(
      within(inspector).getAllByText(
        `“${flawedRule.sourceQuote}”`,
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
