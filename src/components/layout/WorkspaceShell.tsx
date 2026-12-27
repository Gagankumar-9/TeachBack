import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface WorkspaceShellProps {
  topBar: ReactNode;
  leftPane: ReactNode;
  rightPane: ReactNode;
  className?: string;
}

export function WorkspaceShell({
  topBar,
  leftPane,
  rightPane,
  className,
}: WorkspaceShellProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      <section
        aria-label="Topic and Scenario Launcher"
        className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
      >
        {topBar}
      </section>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
        <section
          aria-label="Teaching and Exam Console"
          className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:min-h-[600px]"
        >
          {leftPane}
        </section>

        <section
          aria-label="Live Prerequisite Knowledge Graph"
          className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:min-h-[600px]"
        >
          {rightPane}
        </section>
      </div>
    </div>
  );
}
