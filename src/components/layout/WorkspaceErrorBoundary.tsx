"use client";

import { Component, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export interface WorkspaceErrorBoundaryProps {
  panelName: string;
  children: ReactNode;
  onReset?: () => void;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolated panel-level React Error Boundary ensuring faults inside one workspace
 * stage do not crash sibling panels or lose saved session progress.
 */
export class WorkspaceErrorBoundary extends Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WorkspaceErrorBoundaryState {
    return { hasError: true };
  }

  private readonly handleRetry = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="m-4 flex flex-1 flex-col items-start justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-5 text-rose-950"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold">
              {this.props.panelName} encountered an unexpected error
            </h3>
          </div>

          <p className="text-xs leading-relaxed text-rose-900">
            This panel stopped rendering safely while keeping sibling panels and
            your saved sessions intact. Retry the panel or switch sessions to
            recover.
          </p>

          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Panel</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
