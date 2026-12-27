"use client";

import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  GitBranch,
  Microscope,
} from "lucide-react";
import { MisconceptionAutopsyPanel } from "@/components/autopsy/MisconceptionAutopsyPanel";
import { MasteryDashboard } from "@/components/dashboard/MasteryDashboard";
import { ConstrainedExamSimulator } from "@/components/exam/ConstrainedExamSimulator";
import { KnowledgeGraphCanvas } from "@/components/graph/KnowledgeGraphCanvas";
import { NodeInspectorPanel } from "@/components/graph/NodeInspectorPanel";
import { Header } from "@/components/layout/Header";
import { JudgeTourModal } from "@/components/layout/JudgeTourModal";
import { WorkspaceErrorBoundary } from "@/components/layout/WorkspaceErrorBoundary";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { TeachingConsole } from "@/components/teaching/TeachingConsole";
import {
  TeachBackProvider,
  useTeachBack,
  type WorkspaceTab,
} from "@/components/workspace/TeachBackProvider";
import { TopicLauncherBar } from "@/components/workspace/TopicLauncherBar";
import { DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { cn } from "@/lib/cn";
import { MASTERY_META } from "@/lib/graph-layout";
import type { MasteryState } from "@/types";

const MASTERY_DESCRIPTIONS: Readonly<Record<MasteryState, string>> = {
  unverified: "Concept has not yet been explained or probed.",
  solid: "Accurate mechanism and boundary conditions verified.",
  shaky: "Partial intuition with missing causal or edge-case rigor.",
  flawed: "Active misconception detected in reasoning chain.",
};

const TAB_LABELS: Readonly<Record<WorkspaceTab, string>> = {
  teach: "Teach Mode",
  exam: "Exam Mode",
  autopsy: "Autopsy Mode",
  dashboard: "Mastery Dashboard",
};

const LOOP_STEPS = [
  {
    step: "01",
    title: "Build DAG",
    detail:
      "Map foundational prerequisites and boundary rules into an acyclic dependency graph.",
  },
  {
    step: "02",
    title: "Teach Apprentice",
    detail:
      "Explain the concept in your own words to a blank-slate apprentice that learns only your rules.",
  },
  {
    step: "03",
    title: "Constrained Exam",
    detail:
      "Stress-test what the apprentice actually deduced using conceptual, edge-case, and transfer probes.",
  },
  {
    step: "04",
    title: "Misconception Autopsy",
    detail:
      "Trace failed answers back to your exact quotes, spotlight broken nodes, and patch the mental model.",
  },
] as const;

function LeftConsoleStage() {
  const {
    activeSession,
    activeTab,
    setActiveTab,
    launchDemoScenario,
    launchCompletedShowcase,
  } = useTeachBack();

  if (!activeSession) {
    return (
      <>
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-slate-700" />
            <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              Teaching &amp; Exam Console
            </h2>
          </div>
          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">
            Ready
          </span>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-6 p-5">
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Reverse-Tutoring Protocol
              </p>
              <h3 className="mt-1 text-base font-semibold tracking-tight text-slate-900">
                Expose hidden misconceptions by teaching an AI apprentice
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Launch a 1-click Judge Demo below or enter any topic above to
                initialize a live prerequisite DAG and apprentice session.
              </p>
            </div>

            <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {LOOP_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {item.step}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.detail}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Quick Launch Demo
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {DEMO_SCENARIOS.map((scenario) => (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => launchDemoScenario(scenario.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-xs transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white cursor-pointer"
                >
                  <span>Start {scenario.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <div className="mt-3 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={launchCompletedShowcase}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 shadow-xs transition-colors hover:border-emerald-700 hover:bg-emerald-700 hover:text-white cursor-pointer"
              >
                <span>Preview Completed Recovery (+67% Delta)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const activeOrFlawedRulesCount = activeSession.taughtRules.filter(
    (rule) => rule.status !== "superseded",
  ).length;
  const unresolvedMisconceptionsCount = activeSession.misconceptions.filter(
    (item) => !item.resolved,
  ).length;

  const tabs: ReadonlyArray<{
    id: WorkspaceTab;
    label: string;
    badge: string;
    icon: typeof BookOpenCheck;
  }> = [
    {
      id: "teach",
      label: "Teach",
      badge: String(activeOrFlawedRulesCount),
      icon: BookOpenCheck,
    },
    {
      id: "exam",
      label: "Exam",
      badge:
        activeSession.examRuns.length > 0
          ? String(activeSession.examRuns.length)
          : `${activeSession.examQuestions.length}Q`,
      icon: ClipboardCheck,
    },
    {
      id: "autopsy",
      label: "Autopsy",
      badge: String(unresolvedMisconceptionsCount),
      icon: Microscope,
    },
    {
      id: "dashboard",
      label: "Dashboard",
      badge: `${activeSession.metrics.trueUnderstandingPercent}%`,
      icon: BarChart3,
    },
  ];

  return (
    <>
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-4 w-4 text-slate-700" />
          <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Teaching &amp; Exam Console
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-active-tab={activeTab}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700"
          >
            {TAB_LABELS[activeTab]}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium",
              activeSession.mode === "live"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800",
            )}
          >
            {activeSession.mode === "live"
              ? "Live AI"
              : "Demo / Deterministic"}
          </span>
        </div>
      </div>

      {/* Accessible Left-Pane Tablist */}
      <div
        role="tablist"
        aria-label="Workspace console tabs"
        className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/50"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-medium transition-colors cursor-pointer",
                isSelected
                  ? "border-slate-900 bg-white text-slate-950 font-semibold"
                  : "border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  isSelected
                    ? "bg-slate-900 text-white"
                    : "bg-slate-200/80 text-slate-700",
                )}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        aria-label={TAB_LABELS[activeTab]}
        className="flex flex-1 flex-col overflow-y-auto"
      >
        {activeTab === "teach" ? <TeachingConsole /> : null}
        {activeTab === "exam" ? <ConstrainedExamSimulator /> : null}
        {activeTab === "autopsy" ? <MisconceptionAutopsyPanel /> : null}
        {activeTab === "dashboard" ? <MasteryDashboard /> : null}
      </div>
    </>
  );
}

function RightGraphStage() {
  const { activeSession } = useTeachBack();

  if (!activeSession) {
    const legendStates: readonly MasteryState[] = [
      "unverified",
      "solid",
      "shaky",
      "flawed",
    ];

    return (
      <>
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-slate-700" />
            <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              Live Prerequisite Knowledge Graph
            </h2>
          </div>
          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">
            No Active DAG
          </span>
        </div>

        <div className="engineering-grid flex flex-1 flex-col justify-between gap-6 p-5">
          <div className="rounded-lg border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-xs">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Mastery State Diagnostics
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Each prerequisite node transitions across four diagnostic mastery
              states as you teach, test, and repair your apprentice&apos;s mental
              model.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {legendStates.map((state) => {
                const config = MASTERY_META[state];
                return (
                  <div
                    key={state}
                    className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.badgeClasses}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${config.dotClasses}`}
                        />
                        {config.label}
                      </span>
                      <code className="font-mono text-[10px] text-slate-400">
                        --mastery-{state}
                      </code>
                    </div>
                    <p className="text-xs text-slate-600">
                      {MASTERY_DESCRIPTIONS[state]}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white/95 px-4 py-3 text-xs text-slate-600 shadow-xs">
            Launch a demo scenario or build a custom topic above to inspect its
            interactive React Flow prerequisite DAG.
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-between">
      <KnowledgeGraphCanvas />
      <NodeInspectorPanel />
    </div>
  );
}

function TeachBackWorkspaceContent() {
  const {
    aiStatus,
    activeSession,
    launchDemoScenario,
    launchCompletedShowcase,
  } = useTeachBack();
  const [isJudgeTourOpen, setIsJudgeTourOpen] = useState<boolean>(false);
  const boundaryKey = activeSession?.id ?? "empty";

  const handleLaunchTourDemo = (scenarioId: string): void => {
    launchDemoScenario(scenarioId);
    setIsJudgeTourOpen(false);
  };

  const handleLaunchShowcase = (): void => {
    launchCompletedShowcase();
    setIsJudgeTourOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <Header
        aiStatus={aiStatus}
        activeSession={activeSession}
        onOpenJudgeTour={() => setIsJudgeTourOpen(true)}
      />

      <main className="flex flex-1 flex-col">
        <WorkspaceShell
          topBar={<TopicLauncherBar />}
          leftPane={
            <WorkspaceErrorBoundary
              key={`left-${boundaryKey}`}
              panelName="Teaching & Exam Console"
            >
              <LeftConsoleStage />
            </WorkspaceErrorBoundary>
          }
          rightPane={
            <WorkspaceErrorBoundary
              key={`right-${boundaryKey}`}
              panelName="Knowledge Graph"
            >
              <RightGraphStage />
            </WorkspaceErrorBoundary>
          }
        />
      </main>

      <JudgeTourModal
        isOpen={isJudgeTourOpen}
        onClose={() => setIsJudgeTourOpen(false)}
        onLaunchDemo={handleLaunchTourDemo}
        onLaunchShowcase={handleLaunchShowcase}
      />
    </div>
  );
}

export function TeachBackWorkspace() {
  return (
    <TeachBackProvider>
      <TeachBackWorkspaceContent />
    </TeachBackProvider>
  );
}
