# TeachBack — Reverse AI Tutor & Live Misconception Engine

> **ConstructEd 2026 Submission** — Exposing and repairing the *Illusion of Competence* by making the student teach an epistemically isolated AI apprentice.

| Artifact | Location / Status |
| :--- | :--- |
| **Live App (Vercel)** | [https://teachback-mauve.vercel.app/](https://teachback-mauve.vercel.app/) |
| **Demo Walkthrough Video** | [https://youtu.be/rD5TVmlTf0M](https://youtu.be/rD5TVmlTf0M) |
| **GitHub Repository** | [https://github.com/Gagankumar-9/TeachBack](https://github.com/Gagankumar-9/TeachBack) |

---

## The Problem: The Illusion of Competence

Traditional AI tutors lecture students with fluent textbook explanations, creating passive recognition rather than causal understanding. When learners later face edge cases or cross-domain transfer problems, surface memorization collapses—and standard quizzes fail to trace *which* mental model assumption caused the mistake.

## The Solution: Reverse AI Tutoring + Epistemic Isolation

**TeachBack** reverses the tutor-student loop:

1. The learner teaches a **blank-slate Naive Apprentice** in natural language.
2. Under strict **Epistemic Isolation**, the apprentice is forbidden from pulling unstated textbook facts—it logs exact student rules (`Active`, `Flawed`, `Superseded`) onto a live **Prerequisite Knowledge Graph (DAG)**.
3. When tested on a **Constrained Exam** spanning `conceptual`, `edge_case`, and `transfer` probes, the apprentice obediently breaks wherever the student's mental model was incomplete or flawed.
4. A **Misconception Autopsy** pinpoints the student's exact quote, compares *Broken vs. Correct Mental Model*, and drives targeted repair until **True Understanding** catches up with **Surface Accuracy**.

---

## 30-Second Judge Walkthrough

Open the [Live App](https://teachback-mauve.vercel.app/) and click **`Judge Tour (30s)`** in the top header at any time, or click **`Preview Completed Recovery (+67% Delta)`** to jump directly into a complete before-and-after recovery session on the Mastery Dashboard:

1. **Build or Launch a Prerequisite DAG** — Click **Start Recursion & Base Cases** (or enter any custom topic + optional textbook excerpt).
2. **Teach a Flawed Mental Model** — Click **Fill Flawed Explanation** → **Teach Apprentice**. Watch the apprentice extract your exact quote into the Taught-Rules Ledger and mark prerequisite nodes on the live React Flow DAG.
3. **Run the Epistemically Isolated Exam** — Switch to the **Exam** tab and click **Run Constrained Exam (Attempt #1)**. Observe how the apprentice fails boundary and transfer probes using *only* the flawed rule you taught.
4. **Autopsy, Patch & Measure Mastery Delta** — Click **Open Misconception Autopsy**, inspect the **Mental Model Diff**, click **Patch This Gap**, click **Fill Patch Explanation** → **Teach Apprentice**, click **Re-Test Apprentice Now** → **Re-Test Apprentice (Attempt #2)** (`100%`), then open **View Mastery Dashboard** to see `+Mastery Delta` and download your `.md` / `.json` Audit Report.

---

## System Architecture & 4-Agent Pipeline

All agents run strictly server-side with Zod output validation (`src/lib/ai/provider.ts`) powered by `@google/genai` (`gemini-2.5-flash`) when `GEMINI_API_KEY` is configured, and an automatic **deterministic engine** fallback in zero-key or offline environments.

```mermaid
flowchart LR
  User["Student or Judge UI"] --> API1["POST /api/graph\nAgent 1: Graph Architect"]
  API1 --> DAG["Prerequisite Knowledge Graph\n(Validated DAG)"]
  User --> API2["POST /api/teach\nAgent 2: Naive Apprentice"]
  API2 --> Rules["Taught-Rules Ledger\n& Node Mastery State"]
  Rules --> API3["POST /api/exam\nAgent 3: Constrained Exam Solver"]
  API3 --> API4["POST /api/diagnose\nAgent 4: Misconception Diagnostician"]
  API4 --> Diff["Mental Model Diff & Patch Focus"]
  Diff --> User
```

### API Surface

| Endpoint | Method | Role | Contract Highlights |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Liveness probe | Returns HTTP `200` `{ status: "ok", app: "TeachBack", version: "0.1.0" }`. |
| `/api/status` | `GET` | AI mode check | Reports `aiMode` (`"live"` \| `"deterministic"`) and model (`"gemini-2.5-flash"`) without exposing secrets. |
| `/api/graph` | `POST` | Agent 1 — Graph Architect | Converts a topic + optional textbook excerpt into a validated acyclic DAG, 3 diagnostic exam probes, and opening apprentice prompt. |
| `/api/teach` | `POST` | Agent 2 — Naive Apprentice | Learns strictly from the student's message, emits/supersedes `TaughtRule` entries, and updates node mastery states (`solid`, `shaky`, `flawed`). |
| `/api/exam` | `POST` | Agent 3 — Constrained Exam Solver | Solves conceptual, edge-case, and transfer probes using **only** non-superseded taught rules (`active` + `flawed`). |
| `/api/diagnose` | `POST` | Agent 4 — Misconception Diagnostician | Maps exam failures back to student quotes, classifies cognitive failure categories, updates DAG nodes, resolves fixed diffs, and recomputes metrics. |

---

## Pedagogical Evaluation Framework

- **Surface Accuracy (%)**: Latest constrained exam score (`passedCount / totalCount`).
- **True Understanding (%)**: Weighted prerequisite DAG mastery (`solid = 1.0`, `shaky = 0.4`, `unverified = 0`, `flawed = 0`) minus 10 points per unresolved misconception.
- **Illusion Gap**: `Surface Accuracy - True Understanding`; flags an **Illusion of Competence** warning whenever the gap reaches `>= 15` pts.
- **Mastery Delta (%)**: Score recovery from Exam Attempt #1 to the latest attempt.
- **5-Part Misconception Taxonomy**:
  1. `missing_prerequisite` — Omitted a foundational rule required for derivation.
  2. `overgeneralization` — Applied a rule beyond valid structural/context bounds.
  3. `causal_reversal` — Inverted cause/effect or collapsed distinct-body action-reaction forces.
  4. `boundary_blindness` — Broke on base cases, zero/negative limits, or termination bounds.
  5. `surface_memorization` — Repeated terminology without the underlying mechanism.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19
- **Language & Validation**: TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), Zod v4
- **Styling & Visualization**: Tailwind CSS v4, `@xyflow/react`, `lucide-react`
- **AI SDK**: Official Google GenAI SDK (`@google/genai`, default `gemini-2.5-flash`) with deterministic zero-key fallback
- **Testing & QA**: Vitest + React Testing Library + jsdom, Playwright (Desktop & Mobile Chromium E2E)

---

## Local Setup & Verification Commands

```bash
# 1. Install dependencies
npm install

# 2. Optional: Enable Live Gemini AI (server-side only; zero-key fallback works without this)
# Add your Google AI Studio key to .env.local:
# GEMINI_API_KEY=your_key_here

# 3. Run development server
npm run dev
```

### Verification Suite

```bash
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run lint         # ESLint across app, tests, and Playwright specs
npm test             # Vitest unit & component integration suite
npm run build        # Optimized Next.js production build
npm run test:e2e     # Playwright Chromium E2E suite against `next start`
npm run smoke:live   # Optional live multi-agent API smoke script against a running server
```

---

## Vercel Deployment Notes

- Configure `GEMINI_API_KEY` as a **Server-Side Environment Variable** in Vercel Project Settings (never prefix with `NEXT_PUBLIC_`).
- If `GEMINI_API_KEY` is omitted during preview builds or CI evaluations, TeachBack automatically operates via its deterministic engine while surfacing `Deterministic Engine` in `/api/status`.
- All AI API routes (`/api/graph`, `/api/teach`, `/api/exam`, `/api/diagnose`) export `maxDuration = 30` and enforce structured Zod validation plus timeout boundaries.
- Production security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and restrictive `Permissions-Policy`) are enforced globally via `next.config.ts`, alongside a deterministic `next/og` OpenGraph preview card at `/opengraph-image`.