import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeachBackWorkspace } from "@/components/workspace/TeachBackWorkspace";
import { DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { buildDeterministicGraph } from "@/lib/ai/agents/graph-architect";
import type { GraphApiResponse } from "@/lib/ai/agents/graph-architect-schemas";
import {
  clearAllSessions,
  getActiveSession,
  loadAllSessions,
} from "@/lib/session-store";

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

function mockFetchHandlers(handlers: {
  statusPayload?: { status: "ok"; aiMode: "live" | "deterministic"; model: string };
  graphHandler?: (body: unknown) => Promise<Response>;
}): FetchMock {
  const statusData = handlers.statusPayload ?? {
    status: "ok" as const,
    aiMode: "deterministic" as const,
    model: "gemini-2.5-flash",
  };

  const mockFn = vi.fn<typeof fetch>(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (url.endsWith("/api/status")) {
      return new Response(JSON.stringify(statusData), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/api/graph") && handlers.graphHandler) {
      const rawBody =
        typeof init?.body === "string" ? JSON.parse(init.body) : null;
      return handlers.graphHandler(rawBody);
    }

    return new Response(JSON.stringify({ error: "Not mocked" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  });

  vi.stubGlobal("fetch", mockFn);
  return mockFn;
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

describe("TeachBackWorkspace & TopicLauncherBar", () => {
  it("renders SSR HTML cleanly and displays Live Gemini vs Deterministic Engine status from /api/status", async () => {
    const ssrHtml = renderToString(<TeachBackWorkspace />);
    expect(ssrHtml).toContain("TeachBack");
    expect(ssrHtml).toContain("Topic and Scenario Launcher");
    expect(ssrHtml).toContain("Checking AI...");

    // Live AI status
    mockFetchHandlers({
      statusPayload: {
        status: "ok",
        aiMode: "live",
        model: "gemini-2.5-flash",
      },
    });

    const firstRender = render(<TeachBackWorkspace />);
    expect(
      await screen.findByText("Live Gemini · gemini-2.5-flash"),
    ).toBeDefined();
    firstRender.unmount();

    // Deterministic Engine status
    mockFetchHandlers({
      statusPayload: {
        status: "ok",
        aiMode: "deterministic",
        model: "gemini-2.5-flash",
      },
    });

    render(<TeachBackWorkspace />);
    expect(await screen.findByText("Deterministic Engine")).toBeDefined();
  });

  it("launches Recursion & Base Cases 1-click demo, persists to localStorage, and restores on remount", async () => {
    mockFetchHandlers({});

    const recursionScenario = DEMO_SCENARIOS.find(
      (scenario) => scenario.id === "recursion-base-cases",
    );
    expect(recursionScenario).toBeDefined();
    if (!recursionScenario) {
      return;
    }

    const firstMount = render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    const demoButton = screen.getByRole("button", {
      name: /Recursion & Base Cases\s*Computer Science/i,
    });
    fireEvent.click(demoButton);

    expect(
      await screen.findByText(recursionScenario.initialApprenticePrompt),
    ).toBeDefined();
    expect(screen.getByText(/True Understanding:\s*0%/i)).toBeDefined();

    for (const node of recursionScenario.graph.nodes) {
      expect(screen.getByText(node.label)).toBeDefined();
    }

    const persistedSessions = loadAllSessions();
    expect(persistedSessions).toHaveLength(1);
    expect(getActiveSession()?.topic).toBe("Recursion & Base Cases");

    firstMount.unmount();

    // Remount fresh instance and verify localStorage restoration
    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    expect(
      screen.getByText(recursionScenario.initialApprenticePrompt),
    ).toBeDefined();
    expect(
      screen.getByRole("heading", { name: "Recursion & Base Cases", level: 3 }),
    ).toBeDefined();
  });

  it("expands Textbook Excerpt, posts { topic, sourceText } to /api/graph, and persists the custom session", async () => {
    const customGraphPayload = buildDeterministicGraph(
      "Binary Search",
      "Binary search halves a sorted array on every comparison.",
    );

    const apiResponse: GraphApiResponse = {
      ...customGraphPayload,
      mode: "live",
      modelUsed: "gemini-2.5-flash",
    };

    let capturedBody: unknown = null;
    const fetchMock = mockFetchHandlers({
      statusPayload: {
        status: "ok",
        aiMode: "live",
        model: "gemini-2.5-flash",
      },
      graphHandler: async (body) => {
        capturedBody = body;
        return new Response(JSON.stringify(apiResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Live Gemini · gemini-2.5-flash");

    fireEvent.change(
      screen.getByPlaceholderText(/Enter any concept to teach/i),
      { target: { value: "Binary Search" } },
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Add Textbook Excerpt/i }),
    );
    const textarea = screen.getByLabelText(/Optional Textbook \/ Notes Excerpt/i);
    const sampleExcerpt =
      "Binary search halves a sorted array on every comparison.";
    fireEvent.change(textarea, {
      target: {
        value: sampleExcerpt,
      },
    });
    expect(
      screen.getByText(`${sampleExcerpt.length.toLocaleString("en-US")} / 6,000`),
    ).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: /Build Prerequisite Graph/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(customGraphPayload.openingMessage),
      ).toBeDefined();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/graph",
      expect.objectContaining({ method: "POST" }),
    );
    expect(capturedBody).toEqual({
      topic: "Binary Search",
      sourceText: "Binary search halves a sorted array on every comparison.",
    });

    for (const node of customGraphPayload.graph.nodes) {
      expect(screen.getByText(node.label)).toBeDefined();
    }

    expect(loadAllSessions()).toHaveLength(1);
    expect(getActiveSession()?.topic).toBe("Binary Search");
    expect(getActiveSession()?.mode).toBe("live");
  });

  it("displays an inline validation alert for empty or 1-char topics without calling /api/graph", async () => {
    const fetchMock = mockFetchHandlers({});

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    const input = screen.getByPlaceholderText(/Enter any concept to teach/i);
    fireEvent.change(input, { target: { value: "A" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Build Prerequisite Graph/i }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("at least 2 characters");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/status",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("displays a dismissible error banner when /api/graph returns HTTP 500 without crashing", async () => {
    mockFetchHandlers({
      graphHandler: async () =>
        new Response(
          JSON.stringify({
            error: "Failed to generate prerequisite knowledge graph.",
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          },
        ),
    });

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.change(
      screen.getByPlaceholderText(/Enter any concept to teach/i),
      { target: { value: "Dynamic Programming" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Build Prerequisite Graph/i }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Failed to generate prerequisite knowledge graph.",
    );

    fireEvent.click(screen.getByRole("button", { name: /Dismiss error/i }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("switches between two saved sessions and deletes a saved session cleanly from UI and localStorage", async () => {
    mockFetchHandlers({});

    render(<TeachBackWorkspace />);
    await screen.findByText("Deterministic Engine");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Recursion & Base Cases\s*Computer Science/i,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: /Newton's 3rd Law & Motion\s*Physics/i,
      }),
    );

    expect(loadAllSessions()).toHaveLength(2);
    expect(getActiveSession()?.topic).toBe("Newton's 3rd Law & Motion");
    expect(
      screen.getByRole("heading", {
        name: "Newton's 3rd Law & Motion",
        level: 3,
      }),
    ).toBeDefined();

    // Switch back to Recursion via saved session pill
    const recursionSavedBtn = screen.getByRole("button", {
      name: /Recursion & Base Cases\s*0%/i,
    });
    fireEvent.click(recursionSavedBtn);

    expect(getActiveSession()?.topic).toBe("Recursion & Base Cases");
    expect(
      screen.getByRole("heading", {
        name: "Recursion & Base Cases",
        level: 3,
      }),
    ).toBeDefined();

    // Delete Newton's 3rd Law session
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Newton's 3rd Law & Motion" }),
    );

    expect(loadAllSessions()).toHaveLength(1);
    expect(
      screen.queryByRole("button", {
        name: "Delete Newton's 3rd Law & Motion",
      }),
    ).toBeNull();
    expect(getActiveSession()?.topic).toBe("Recursion & Base Cases");
  });
});
