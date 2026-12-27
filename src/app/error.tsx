"use client";

import { AlertTriangle, RotateCcw, Trash2 } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { clearAllSessions } from "@/lib/session-store";

export interface GlobalErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorPage({ reset }: GlobalErrorPageProps) {
  const handleResetSavedSessions = (): void => {
    clearAllSessions();
    reset();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <Header />

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <section
          role="alert"
          className="w-full rounded-xl border border-rose-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-rose-700 uppercase">
                Workspace Recovery
              </p>
              <h1 className="mt-1 text-lg font-semibold text-slate-950">
                TeachBack encountered an unexpected workspace error
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                The active view hit a recoverable runtime fault. You can retry
                rendering right away, or clear corrupted local session storage
                and restart fresh.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try Again</span>
            </button>

            <button
              type="button"
              onClick={handleResetSavedSessions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900 transition-colors hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Saved Sessions</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
