import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangleIcon, RotateCcwIcon } from "./Icons";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error ? error.message : "Ocurrió un error inesperado.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary]", error, info);
  }

  private readonly handleReset = (): void => {
    this.setState({ hasError: false, message: "" });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full flex items-center justify-center p-6 bg-[#0A0A0C] text-[#F4F1F1] font-sans">
          <div className="w-full max-w-md rounded-2xl border border-[#2B2A30] bg-[#141418] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#DE6C6C]">
              <AlertTriangleIcon size={18} />
              <h1 className="text-base font-bold">
                Algo salió mal al cargar el chat
              </h1>
            </div>
            <p className="text-xs leading-relaxed text-[#A0989A] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#B33A3A] hover:bg-[#C93B3B] transition-colors cursor-pointer"
            >
              <RotateCcwIcon size={13} />
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
