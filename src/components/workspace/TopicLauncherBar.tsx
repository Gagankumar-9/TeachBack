"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookText,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useTeachBack } from "@/components/workspace/TeachBackProvider";
import { DEMO_SCENARIOS } from "@/data/demo-scenarios";
import { cn } from "@/lib/cn";

const MAX_TOPIC_LENGTH = 160;
const MAX_EXCERPT_LENGTH = 6000;

export function TopicLauncherBar() {
  const {
    sessions,
    activeSession,
    isHydrated,
    isGeneratingGraph,
    errorMessage,
    launchDemoScenario,
    createCustomSession,
    selectSession,
    removeSession,
    clearError,
  } = useTeachBack();

  const [topicInput, setTopicInput] = useState<string>("");
  const [sourceTextInput, setSourceTextInput] = useState<string>("");
  const [showExcerpt, setShowExcerpt] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const visibleError = validationError ?? errorMessage;

  const handleCustomSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = topicInput.trim();

    if (trimmed.length < 2) {
      setValidationError(
        "Enter a topic with at least 2 characters before building the graph.",
      );
      return;
    }

    setValidationError(null);
    const created = await createCustomSession(
      trimmed,
      showExcerpt ? sourceTextInput : undefined,
    );
    if (created) {
      setTopicInput("");
      setSourceTextInput("");
      setShowExcerpt(false);
    }
  };

  const handleDismissError = (): void => {
    setValidationError(null);
    clearError();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Row 1: 1-Click Judge Demo Scenarios */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-slate-600" />
            1-Click Judge Demos
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {DEMO_SCENARIOS.map((scenario) => {
              const isActiveDemo =
                activeSession?.mode === "demo" &&
                activeSession.topic === scenario.title;

              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => {
                    setValidationError(null);
                    launchDemoScenario(scenario.id);
                  }}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    isActiveDemo
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100",
                  )}
                >
                  <span>{scenario.title}</span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-mono text-[10px]",
                      isActiveDemo
                        ? "bg-slate-800 text-slate-200"
                        : "border border-slate-200 bg-white text-slate-500",
                    )}
                  >
                    {scenario.domain}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Custom Topic & Textbook Excerpt Builder */}
      <form
        onSubmit={(event) => {
          void handleCustomSubmit(event);
        }}
        noValidate
        className="flex flex-col gap-2.5 border-t border-slate-100 pt-3"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="custom-topic-input" className="sr-only">
            Topic to teach
          </label>
          <input
            id="custom-topic-input"
            type="text"
            value={topicInput}
            maxLength={MAX_TOPIC_LENGTH}
            onChange={(event) => {
              setTopicInput(event.target.value);
              if (validationError) {
                setValidationError(null);
              }
            }}
            placeholder="Enter any concept to teach (e.g., Binary Search, Photosynthesis)..."
            className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={showExcerpt}
              onClick={() => setShowExcerpt((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
            >
              <BookText className="h-3.5 w-3.5" />
              <span>Add Textbook Excerpt</span>
              {showExcerpt ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              )}
            </button>

            <button
              type="submit"
              disabled={isGeneratingGraph}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isGeneratingGraph ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Building Graph...</span>
                </>
              ) : (
                <span>Build Prerequisite Graph</span>
              )}
            </button>
          </div>
        </div>

        {showExcerpt ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="source-excerpt-input"
                className="font-mono text-[11px] font-medium text-slate-600 uppercase"
              >
                Optional Textbook / Notes Excerpt
              </label>
              <span className="font-mono text-[11px] text-slate-500">
                {sourceTextInput.length.toLocaleString("en-US")} / 6,000
              </span>
            </div>
            <textarea
              id="source-excerpt-input"
              rows={3}
              maxLength={MAX_EXCERPT_LENGTH}
              value={sourceTextInput}
              onChange={(event) => setSourceTextInput(event.target.value)}
              placeholder="Paste notes, definitions, or a textbook passage to anchor the prerequisite DAG..."
              className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
            />
          </div>
        ) : null}
      </form>

      {/* Row 3: Dismissible Error Banner */}
      {visibleError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--mastery-flawed-border)] bg-[var(--mastery-flawed-surface)] px-3 py-2 text-xs font-medium text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--mastery-flawed)]" />
            <span>{visibleError}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={handleDismissError}
            className="rounded p-1 text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Row 4: Saved Sessions Switcher */}
      {isHydrated && sessions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Saved Sessions
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {sessions.map((session) => {
              const isSelected = session.id === activeSession?.id;
              return (
                <div
                  key={session.id}
                  className={cn(
                    "inline-flex items-center rounded-md border text-xs transition-colors",
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => selectSession(session.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
                  >
                    <span className="max-w-[180px] truncate">
                      {session.topic}
                    </span>
                    <span
                      className={cn(
                        "font-mono text-[10px]",
                        isSelected ? "text-emerald-300" : "text-slate-500",
                      )}
                    >
                      {session.metrics.trueUnderstandingPercent}%
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${session.topic}`}
                    onClick={() => removeSession(session.id)}
                    className={cn(
                      "rounded-r-md border-l px-1.5 py-1 transition-colors cursor-pointer",
                      isSelected
                        ? "border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                        : "border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-700",
                    )}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
