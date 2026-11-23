import React, { useState, useEffect } from "react";
import { useLocation, useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { toast } from "react-hot-toast";
import { ShieldCheck, RefreshCw, AlertTriangle, ArrowLeft, Zap } from "lucide-react";

const VerifyOTP = () => {
  const { verifyOtp, resendOtp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Extract userId, email and redirect path from router navigation state
  const stateData = location.state || {};
  const { userId, email, redirect } = stateData;

  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(60);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Redirect to login if user accesses page directly without navigation context
  if (!userId) {
    return <Navigate to="/login" replace />;
  }

  // Countdown timer effect
  useEffect(() => {
    if (resendCountdown === 0) return;
    const interval = setInterval(() => {
      setResendCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCountdown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (otp.length !== 6 || !/^\d+$/.test(otp)) {
      setErrorMsg("OTP must be exactly 6 numeric digits.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyOtp(userId, otp);
      if (result.success) {
        toast.custom((t) => (
          <div
            className={`${
              t.visible ? 'animate-in fade-in zoom-in-95' : 'animate-out fade-out zoom-out-95'
            } max-w-md w-full bg-surface border border-primary/30 shadow-xl shadow-primary/10 rounded-2xl p-4 flex items-center gap-3 text-text-primary pointer-events-auto`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-secondary">
              <Zap className="h-5 w-5 text-white fill-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-primary uppercase tracking-widest">Account Verified</p>
              <p className="text-sm font-semibold truncate text-white">Welcome to EventBuddy, {result.user.name}!</p>
            </div>
          </div>
        ), { duration: 4000 });
        
        if (redirect) {
          navigate(redirect);
        } else {
          navigate("/");
        }
      } else {
        setErrorMsg(result.message || "Invalid OTP code. Please check and try again.");
      }
    } catch (err) {
      setErrorMsg("A connection error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendCountdown > 0 || isResending) return;

    setIsResending(true);
    setErrorMsg("");
    try {
      const result = await resendOtp(userId);
      if (result.success) {
        toast.success("A new verification code has been sent.");
        setResendCountdown(60); // Reset timer
      } else {
        setErrorMsg(result.message || "Failed to resend code. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Failed to dispatch code. Try again later.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-dashboard px-4 overflow-hidden">
      {/* Background gradients */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-secondary/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Main glass card */}
      <div className="w-full max-w-md glass-card glow-primary float-slow z-10 p-8 sm:p-10">
        
        {/* Back navigation */}
        <button
          onClick={() => navigate("/login")}
          className="flex items-center gap-1 text-slate-400 hover:text-white mb-6 text-sm transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to login</span>
        </button>
        
        {/* Brand header */}
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/20 mb-3">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Verify Your Email
          </h1>
          <p className="text-sm text-slate-400 text-center mt-2 px-2">
            We sent a 6-digit confirmation code to: <br />
            <span className="font-semibold text-slate-200">{email}</span>
          </p>
        </div>

        {/* Lockout or Error Indicator */}
        {errorMsg ? (
          <div className="flex items-start gap-2 mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        ) : (
          <div className="flex items-start gap-2 mb-6 p-4 rounded-xl bg-yellow-500/5 border border-yellow-500/20 text-yellow-400 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 animate-bounce" />
            <span>Warning: 5 failed verification attempts will lock the account for 15 minutes.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* OTP Input code */}
          <div className="space-y-2 text-center">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 block mb-1">
              Enter Verification Code
            </label>
            <input
              type="text"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="w-full text-center text-3xl tracking-[10px] font-mono rounded-xl bg-slate-900/50 border border-white/10 px-4 py-3 text-white placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200"
              disabled={isSubmitting}
              autoFocus
              required
            />
          </div>

          {/* Submit button */}
          <button
            type="submit"
            className="w-full btn-primary font-bold py-3.5 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <div className="flex items-center justify-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Confirming code...</span>
              </div>
            ) : (
              "Confirm Code"
            )}
          </button>
        </form>

        {/* Resend actions */}
        <div className="mt-8 pt-4 border-t border-white/5 text-center text-sm text-slate-400">
          Didn't receive the email code? <br />
          {resendCountdown > 0 ? (
            <span className="inline-block mt-2 text-xs text-slate-500">
              Resend available in <span className="font-semibold text-slate-400">{resendCountdown}s</span>
            </span>
          ) : (
            <button
              onClick={handleResend}
              className="inline-flex items-center gap-1.5 mt-2 font-semibold text-secondary hover:text-secondary/80 transition-colors"
              disabled={isResending}
            >
              <RefreshCw className={`h-4 w-4 ${isResending ? "animate-spin" : ""}`} />
              <span>Resend Code</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyOTP;
