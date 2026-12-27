import { Compass, Network } from "lucide-react";
import type { AiStatusState } from "@/components/workspace/TeachBackProvider";
import { cn } from "@/lib/cn";
import type { TeachBackSession } from "@/types";

export interface HeaderProps {
  className?: string;
  aiStatus?: AiStatusState;
  activeSession?: TeachBackSession | null;
  onOpenJudgeTour?: () => void;
}

function renderStatusBadge(aiStatus?: AiStatusState) {
  if (!aiStatus) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[var(--mastery-solid)]"
        />
        <span>Workspace Ready</span>
      </div>
    );
  }

  if (aiStatus.loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 animate-pulse rounded-full bg-slate-400"
        />
        <span>Checking AI...</span>
      </div>
    );
  }

  if (aiStatus.aiMode === "live") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[var(--mastery-solid)]"
        />
        <span>Live Gemini · {aiStatus.model}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800"
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full bg-[var(--mastery-shaky)]"
      />
      <span>Deterministic Engine</span>
    </div>
  );
}

export function Header({
  className,
  aiStatus,
  activeSession,
  onOpenJudgeTour,
}: HeaderProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm",
        className,
      )}
    >
      <div className="mx-auto flex min-h-16 w-full max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-50 shadow-xs"
          >
            <Network className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-slate-950">
                TeachBack
              </span>
              <span className="hidden rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-slate-600 uppercase sm:inline-block">
                ConstructEd 2026
              </span>
            </div>
            <p className="text-xs font-medium text-slate-500">
              Reverse AI Tutor &amp; Misconception Engine
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenJudgeTour ? (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={onOpenJudgeTour}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Judge Tour (30s)</span>
            </button>
          ) : null}

          {activeSession ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-medium text-slate-800">
              <span>
                True Understanding:{" "}
                {activeSession.metrics.trueUnderstandingPercent}%
              </span>
            </div>
          ) : null}

          {renderStatusBadge(aiStatus)}
        </div>
      </div>
    </header>
  );
}
