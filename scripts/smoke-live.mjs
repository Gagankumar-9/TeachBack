const baseUrl = (
  process.env.TEACHBACK_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

async function requestJson(path, init) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  let data = null;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      `${path} returned non-JSON HTTP ${response.status}: ${text.slice(0, 120)}`,
    );
  }

  return { status: response.status, data };
}

function assertCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const rows = [];

  // 1. GET /api/health
  const health = await requestJson("/api/health", { method: "GET" });
  assertCondition(
    health.status === 200 && health.data?.status === "ok",
    `Health check failed: HTTP ${health.status}`,
  );
  rows.push({
    step: "GET /api/health",
    status: health.status,
    mode: "n/a",
    modelUsed: "n/a",
    summary: `app=${health.data.app} v${health.data.version}`,
  });

  // 2. GET /api/status
  const statusRes = await requestJson("/api/status", { method: "GET" });
  assertCondition(
    statusRes.status === 200 && statusRes.data?.status === "ok",
    `Status check failed: HTTP ${statusRes.status}`,
  );
  rows.push({
    step: "GET /api/status",
    status: statusRes.status,
    mode: statusRes.data.aiMode,
    modelUsed: statusRes.data.model,
    summary: `aiMode=${statusRes.data.aiMode}`,
  });

  // 3. POST /api/graph
  const topic = "Recursion & Base Cases";
  const graphRes = await requestJson("/api/graph", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic }),
  });
  assertCondition(
    graphRes.status === 200 &&
      Array.isArray(graphRes.data?.graph?.nodes) &&
      Array.isArray(graphRes.data?.examQuestions),
    `Graph generation failed: HTTP ${graphRes.status}`,
  );
  const { graph, examQuestions, openingMessage } = graphRes.data;
  rows.push({
    step: "POST /api/graph",
    status: graphRes.status,
    mode: graphRes.data.mode,
    modelUsed: graphRes.data.modelUsed,
    summary: `nodes=${graph.nodes.length}, questions=${examQuestions.length}`,
  });

  // 4. POST /api/teach (flawed explanation omitting base case)
  const flawedMessage =
    "Recursion is when a function calls itself over and over with n - 1. Because n keeps getting smaller, JavaScript naturally finishes the math without needing an explicit base case.";
  const teachRes = await requestJson("/api/teach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic,
      graph,
      taughtRules: [],
      history: [
        {
          id: "smoke-open-1",
          role: "apprentice",
          content: openingMessage,
          timestamp: new Date().toISOString(),
          affectedNodeIds: [],
        },
      ],
      studentMessage: flawedMessage,
    }),
  });
  assertCondition(
    teachRes.status === 200 &&
      teachRes.data?.updatedGraph &&
      Array.isArray(teachRes.data?.newRules),
    `Teach turn failed: HTTP ${teachRes.status}`,
  );
  const { updatedGraph: taughtGraph, newRules } = teachRes.data;
  rows.push({
    step: "POST /api/teach",
    status: teachRes.status,
    mode: teachRes.data.mode,
    modelUsed: teachRes.data.modelUsed,
    summary: `rules=${newRules.length}, updates=${teachRes.data.nodeUpdates?.length ?? 0}`,
  });

  // 5. POST /api/exam (Attempt 1)
  const examRes = await requestJson("/api/exam", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic,
      graph: taughtGraph,
      taughtRules: newRules,
      examQuestions,
      attemptNumber: 1,
    }),
  });
  assertCondition(
    examRes.status === 200 && examRes.data?.examRun,
    `Exam run failed: HTTP ${examRes.status}`,
  );
  const { examRun } = examRes.data;
  rows.push({
    step: "POST /api/exam",
    status: examRes.status,
    mode: examRes.data.mode,
    modelUsed: examRes.data.modelUsed,
    summary: `passed=${examRun.passedCount}/${examRun.totalCount}, scorePercent=${examRun.scorePercent}%`,
  });

  // 6. POST /api/diagnose
  const diagnoseRes = await requestJson("/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic,
      graph: taughtGraph,
      taughtRules: newRules,
      examQuestions,
      examRun,
      previousExamRuns: [],
      existingMisconceptions: [],
    }),
  });
  assertCondition(
    diagnoseRes.status === 200 &&
      Array.isArray(diagnoseRes.data?.newMisconceptions) &&
      diagnoseRes.data?.metrics,
    `Diagnose run failed: HTTP ${diagnoseRes.status}`,
  );
  const { newMisconceptions, metrics } = diagnoseRes.data;
  rows.push({
    step: "POST /api/diagnose",
    status: diagnoseRes.status,
    mode: diagnoseRes.data.mode,
    modelUsed: diagnoseRes.data.modelUsed,
    summary: `misconceptions=${newMisconceptions.length}, trueUnderstandingPercent=${metrics.trueUnderstandingPercent}%`,
  });

  console.log(`\nTeachBack Live Smoke Verification (${baseUrl})`);
  console.table(rows);
  process.exitCode = 0;
}

main().catch((error) => {
  const message =
    error instanceof Error ? error.message : "Unknown smoke failure";
  console.error(`TeachBack Live Smoke Verification FAILED: ${message}`);
  process.exitCode = 1;
});
