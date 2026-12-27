// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as statusGet } from "@/app/api/status/route";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import {
  createCompletedShowcaseSession,
  createSessionFromScenario,
} from "@/data/demo-scenarios";
import { clearAllSessions, saveSession } from "@/lib/session-store";
import { TeachBackSessionSchema } from "@/types";

function installStatusMock(): void {
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL): Promise<Response> => {
      const path =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.pathname
            : input.url;

      if (path.endsWith("/api/status")) {
        return statusGet();
      }
      throw new Error(`Unexpected fetch path in judge-readiness test: ${path}`);
    },
  );
}

async function renderWorkspace(): Promise<void> {
  await act(async () => {
    render(<TeachBackWorkspace />);
  });
}

describe("Judge-Readiness Showcase, Proof & Methodology (Prompt 17)", () => {
  beforeEach(() => {
    clearAllSessions();
    vi.stubEnv("GEMINI_API_KEY", "");
    installStatusMock();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    clearAllSessions();
  });

  it("createCompletedShowcaseSession() passes schema validation, yields +67% delta & 100% True Understanding, and avoids shared references", () => {
    const first = createCompletedShowcaseSession();
    const second = createCompletedShowcaseSession();

    expect(TeachBackSessionSchema.safeParse(first).success).toBe(true);
    expect(first.topic).toBe("Recursion & Base Cases (Completed Recovery)");
    expect(first.id).not.toBe(second.id);
    expect(first.metrics.masteryDeltaPercent).toBe(67);
    expect(first.metrics.trueUnderstandingPercent).toBe(100);
    expect(first.metrics.surfaceAccuracyPercent).toBe(100);
    expect(first.examRuns).toHaveLength(2);
    expect(first.misconceptions).toHaveLength(2);
    expect(first.misconceptions.every((diff) => diff.resolved)).toBe(true);
    expect(first.graph.nodes).toHaveLength(6);
    expect(first.graph.nodes.every((node) => node.mastery === "solid")).toBe(
      true,
    );

    // Mutate one node on first copy and confirm second remains untouched
    if (first.graph.nodes[0]) {
      first.graph.nodes[0].mastery = "flawed";
    }
    expect(second.graph.nodes[0]?.mastery).toBe("solid");
  });

  it("launches Completed Recovery (+67% Delta) straight into Dashboard with verified metrics, methodology toggle, and Exam Isolation Proof", async () => {
    await renderWorkspace();

    const showcaseBtn = await screen.findByRole("button", {
      name: /Preview Completed Recovery \(\+67% Delta\)/i,
    });
    fireEvent.click(showcaseBtn);

    // Lands directly on Dashboard tab
    const dashboardTab = await screen.findByRole("tab", { name: /Dashboard/i });
    expect(dashboardTab.getAttribute("aria-selected")).toBe("true");

    expect(screen.getByTestId("kpi-mastery-delta").textContent).toContain(
      "+67%",
    );
    expect(screen.getByTestId("kpi-verification-alignment").textContent).toContain(
      "Mental Model Verified",
    );

    // Verify all 6 DAG nodes are solid
    const nodes = document.querySelectorAll('[data-testid^="graph-node-"]');
    expect(nodes).toHaveLength(6);
    for (const node of nodes) {
      expect(node.getAttribute("data-mastery")).toBe("solid");
    }

    // Toggle Evaluation Methodology & Scoring Formula card
    const methodologyBtn = screen.getByRole("button", {
      name: /Evaluation Methodology & Scoring Formula/i,
    });
    expect(methodologyBtn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(methodologyBtn);
    expect(methodologyBtn.getAttribute("aria-expanded")).toBe("true");
    const detailsPanel = await screen.findByTestId("methodology-details-panel");
    expect(detailsPanel.textContent).toContain("True Understanding Formula");
    expect(detailsPanel.textContent).toContain("4-Agent Epistemic Isolation");

    // Verify Exam tab displays Epistemic Isolation Proof strip
    fireEvent.click(screen.getByRole("tab", { name: /Exam/i }));
    const proofStrip = await screen.findByTestId("epistemic-isolation-proof");
    expect(proofStrip.textContent).toContain(
      "3/3 passing answers strictly grounded in cited student rules",
    );
    expect(proofStrip.textContent).toContain(
      "Server-Enforced Anti-Cheating Gate",
    );
  });

  it("displays Cross-Session Learning Progress strip when 2+ sessions exist", async () => {
    const physics = createSessionFromScenario("newtons-third-law");
    const showcase = createCompletedShowcaseSession();
    if (!physics) {
      throw new Error("Expected newtons-third-law scenario");
    }

    saveSession(physics);
    saveSession(showcase);

    await renderWorkspace();
    fireEvent.click(await screen.findByRole("tab", { name: /Dashboard/i }));

    const crossSession = await screen.findByTestId("cross-session-progress");
    expect(within(crossSession).getByText("Sessions Tracked")).toBeDefined();
    expect(
      within(crossSession).getByText("Misconceptions Resolved"),
    ).toBeDefined();
    expect(within(crossSession).getAllByText("2")).toHaveLength(2);
    expect(within(crossSession).getByText("+67%")).toBeDefined();
  });
});
