import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, X, Sparkles, Trophy, ArrowRight } from "lucide-react";

const FloatingAuthPrompt = () => {
  const { isAuthenticated, loading } = useAuth();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      const dismissed = sessionStorage.getItem("hasDismissedAuthPrompt");
      if (!dismissed) {
        const timer = setTimeout(() => {
          setIsVisible(true);
        }, 5000); // 5 seconds delay requirement
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, loading]);

  const handleDismiss = () => {
    setIsVisible(false);
    sessionStorage.setItem("hasDismissedAuthPrompt", "true");
  };

  if (isAuthenticated || !isVisible) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.95 }}
          transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="fixed bottom-5 right-5 z-40 max-w-sm w-[calc(100vw-2.5rem)] glass-next-gen bg-surface/95 border border-white/10 p-5 shadow-2xl rounded-2xl text-text-primary pointer-events-auto overflow-hidden"
        >
          {/* Subtle top ambient glow */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-[30px] pointer-events-none" />

          <div className="flex items-start justify-between gap-3 relative z-10">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-secondary shadow-md shadow-primary/20">
                <Zap className="h-5 w-5 text-white fill-white" />
              </div>
              <div>
                <h4 className="font-heading font-extrabold text-sm text-text-primary">Join EventBuddy OS</h4>
                <p className="font-sans text-[11px] text-text-secondary">Unlock AI screening & team matching</p>
              </div>
            </div>

            <button
              onClick={handleDismiss}
              className="p-1 text-text-secondary hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              title="Close prompt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="my-4 py-3 px-3 rounded-xl bg-white/[0.03] border border-white/5 space-y-2">
            <div className="flex items-center gap-2 text-[12px] text-text-secondary font-sans">
              <Sparkles className="h-3.5 w-3.5 text-secondary shrink-0" />
              <span>AI-assisted hackathon submissions</span>
            </div>
            <div className="flex items-center gap-2 text-[12px] text-text-secondary font-sans">
              <Trophy className="h-3.5 w-3.5 text-warning shrink-0" />
              <span>Instant team finder & live leaderboards</span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 relative z-10">
            <Link
              to="/register"
              onClick={handleDismiss}
              className="flex-1 btn-primary text-xs uppercase tracking-wider text-center flex items-center justify-center gap-1 py-2.5 px-3"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/login"
              onClick={handleDismiss}
              className="btn-ghost text-xs uppercase tracking-wider text-center py-2.5 px-4"
            >
              Login
            </Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FloatingAuthPrompt;
