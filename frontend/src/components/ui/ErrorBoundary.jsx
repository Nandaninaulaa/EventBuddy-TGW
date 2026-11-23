import React from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ErrorBoundary] Caught an error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.href = "/";
  };

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-dashboard text-white flex items-center justify-center px-4 relative overflow-hidden">
          {/* Glow overlay */}
          <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-red-500/5 rounded-full blur-[100px] pointer-events-none" />

          <div className="glass-card max-w-lg w-full p-8 sm:p-10 flex flex-col items-center text-center z-10 border border-red-500/20">
            
            <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-6">
              <AlertTriangle className="h-8 w-8" />
            </div>

            <h1 className="text-2xl font-black tracking-tight text-white">Something Went Wrong</h1>
            <p className="text-slate-400 text-xs mt-3 leading-relaxed max-w-sm mx-auto">
              An unexpected runtime error occurred in this section. The error has been logged. You can try to reload this section or navigate back to the home screen.
            </p>

            {/* Error details (dev mode only) */}
            {process.env.NODE_ENV !== "production" && this.state.error && (
              <div className="mt-4 w-full bg-red-900/20 border border-red-500/20 rounded-xl p-4 text-left overflow-auto max-h-36">
                <p className="text-[10px] font-mono text-red-400 leading-relaxed whitespace-pre-wrap">
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack && `\n${this.state.errorInfo.componentStack}`}
                </p>
              </div>
            )}

            <div className="flex gap-3 mt-8 w-full">
              <button
                onClick={this.handleRetry}
                className="flex-1 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-xl py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-all text-slate-300 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
              <button
                onClick={this.handleReset}
                className="flex-1 btn-primary py-3 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Go Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
