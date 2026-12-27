import { ImageResponse } from "next/og";

export const alt = "TeachBack — Reverse AI Tutor & Misconception Engine";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const LOOP_STAGES = [
  "1. Prerequisite DAG",
  "2. Teach Apprentice",
  "3. Isolated Exam",
  "4. Misconception Autopsy",
] as const;

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0f172a",
          color: "#f8fafc",
          padding: "56px 64px",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                backgroundColor: "#10b981",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "24px",
                fontWeight: 800,
                color: "#0f172a",
              }}
            >
              T
            </div>
            <span
              style={{
                fontSize: "26px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
              }}
            >
              TeachBack
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "8px 18px",
              borderRadius: "9999px",
              border: "1px solid #10b981",
              backgroundColor: "rgba(16, 185, 129, 0.14)",
              color: "#6ee7b7",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            ConstructEd 2026
          </div>
        </div>

        {/* Core Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            Reverse AI Tutor & Live Misconception Engine
          </div>
          <div
            style={{
              fontSize: "25px",
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            Expose the Illusion of Competence by teaching an epistemically
            isolated AI apprentice—then diagnose, patch, and verify causal
            mastery.
          </div>
        </div>

        {/* 4-Stage Pipeline Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            flexWrap: "wrap",
          }}
        >
          {LOOP_STAGES.map((stage, index) => (
            <div
              key={stage}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 20px",
                borderRadius: "10px",
                border:
                  index === 3
                    ? "1px solid #10b981"
                    : "1px solid rgba(148, 163, 184, 0.35)",
                backgroundColor:
                  index === 3
                    ? "rgba(16, 185, 129, 0.18)"
                    : "rgba(30, 41, 59, 0.85)",
                color: index === 3 ? "#a7f3d0" : "#e2e8f0",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              {stage}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
