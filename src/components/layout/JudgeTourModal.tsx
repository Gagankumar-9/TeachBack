"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Play, ShieldCheck, X } from "lucide-react";

export interface JudgeTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchDemo: (scenarioId: string) => void;
  onLaunchShowcase?: () => void;
}

const TOUR_STEPS = [
  {
    step: "1",
    title: "Build or Launch a Prerequisite DAG",
    detail:
      'Pick "Recursion & Base Cases" (or enter any custom topic or textbook excerpt) to initialize a directed prerequisite graph.',
  },
  {
    step: "2",
    title: "Teach a Flawed Mental Model",
    detail:
      'Click "Fill Flawed Explanation" -> "Teach Apprentice" and watch the apprentice log your exact rule while flagging broken DAG nodes.',
  },
  {
    step: "3",
    title: "Run the Epistemically Isolated Exam",
    detail:
      "Switch to Exam and run Attempt #1; the apprentice is strictly forbidden from using outside knowledge and fails because of your gap.",
  },
  {
    step: "4",
    title: "Autopsy, Patch & Measure Mastery Delta",
    detail:
      'Inspect the quote-linked Mental Model Diff, click "Patch This Gap", teach the fix, re-test to 100%, and export your .md/.json audit report.',
  },
] as const;

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => element.getAttribute("aria-hidden") !== "true");
}

export function JudgeTourModal({
  isOpen,
  onClose,
  onLaunchDemo,
  onLaunchShowcase,
}: JudgeTourModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (!wasOpenRef.current) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        wasOpenRef.current = true;
      }

      closeButtonRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
          return;
        }

        if (event.key !== "Tab") {
          return;
        }

        const container = dialogRef.current;
        if (!container) {
          return;
        }

        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeElement = document.activeElement;

        if (event.shiftKey) {
          if (activeElement === first || !container.contains(activeElement)) {
            event.preventDefault();
            last?.focus();
          }
        } else if (
          activeElement === last ||
          !container.contains(activeElement)
        ) {
          event.preventDefault();
          first?.focus();
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("keydown", handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const trigger = previousFocusRef.current;
      previousFocusRef.current = null;
      if (trigger && trigger.isConnected) {
        trigger.focus();
      }
    }

    return undefined;
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      data-testid="judge-tour-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="judge-tour-title"
        aria-describedby="judge-tour-description"
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/90 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase">
              ConstructEd 2026 · Quick Audit
            </p>
            <h2
              id="judge-tour-title"
              className="mt-0.5 text-base font-semibold text-slate-950"
            >
              30-Second Judge Walkthrough
            </h2>
            <p
              id="judge-tour-description"
              className="mt-0.5 text-xs text-slate-600"
            >
              Verify how TeachBack exposes and repairs the Illusion of
              Competence.
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close judge walkthrough"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 4 Concise Walkthrough Steps */}
        <div className="space-y-4 px-5 py-4">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {TOUR_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-900 font-mono text-[10px] font-bold text-white">
                    {item.step}
                  </span>
                  <h3 className="text-xs font-semibold text-slate-900">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.detail}
                </p>
              </li>
            ))}
          </ol>

          {/* Zero-Key Guarantee */}
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <p className="text-xs leading-relaxed text-emerald-950">
              <span className="font-semibold">Zero-Key Guarantee:</span>{" "}
              TeachBack runs{" "}
              <span className="font-mono font-semibold">
                Live Gemini 2.5 Flash
              </span>{" "}
              when <span className="font-mono">GEMINI_API_KEY</span> is
              configured, and automatically falls back to a calibrated
              deterministic engine otherwise so every agent and scenario works
              out of the box.
            </p>
          </div>
        </div>

        {/* Footer CTAs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onLaunchDemo("recursion-base-cases");
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start 30-Second Demo (Recursion)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLaunchDemo("newtons-third-law");
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
            >
              <span>Try Physics Demo (Newton&apos;s 3rd Law)</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {onLaunchShowcase ? (
              <button
                type="button"
                onClick={() => {
                  onLaunchShowcase();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 cursor-pointer"
              >
                <span>Preview Completed Recovery (+67% Delta)</span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
