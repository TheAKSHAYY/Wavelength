import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Something went wrong while rendering this screen.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught render error:", error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: "" });
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "var(--bg, #0B0B0F)",
            color: "var(--text-primary, #F5F5F7)",
          }}
        >
          <div
            style={{
              maxWidth: 460,
              width: "100%",
              padding: 32,
              background: "var(--surface-1, #14141A)",
              border: "1px solid var(--border, #2A2A35)",
              borderRadius: 12,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <AlertTriangle size={22} color="var(--accent-red, #F87171)" aria-hidden="true" />
              <h1 style={{ fontSize: 20, margin: 0, fontFamily: "var(--font-display)" }}>
                Unexpected studio error
              </h1>
            </div>
            <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary, #A8A8B8)" }}>
              {this.state.message}
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={this.handleReload}
                style={{ gap: 8 }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
