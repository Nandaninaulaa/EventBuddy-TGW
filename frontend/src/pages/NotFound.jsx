import React from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import { AlertCircle, ArrowLeft, Home } from "lucide-react";

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-dashboard text-white relative overflow-hidden flex flex-col justify-between">
      {/* Background radial overlays */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-secondary/5 rounded-full blur-[100px] pointer-events-none" />

      <Navbar />

      <main className="flex-1 flex flex-col items-center justify-center px-4 pt-24 pb-16 z-10 text-center">
        <div className="glass-card glow-primary max-w-md p-8 sm:p-10 flex flex-col items-center">
          
          <div className="h-16 w-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-6">
            <AlertCircle className="h-8 w-8" />
          </div>

          <h1 className="text-8xl font-black tracking-tight text-white mb-2 font-mono selection:bg-primary">
            4<span className="text-primary">0</span>4
          </h1>
          
          <h2 className="text-xl font-bold text-slate-200 tracking-tight">Workspace Not Found</h2>
          
          <p className="text-slate-400 text-xs mt-3 leading-relaxed">
            The event workspace, dynamic form, or workspace timeline path you are trying to access does not exist or has been relocated.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 w-full mt-8">
            <button
              onClick={() => navigate(-1)}
              className="flex-1 bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 rounded-xl py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-all text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Go Back</span>
            </button>
            <Link
              to="/"
              className="flex-1 btn-primary py-3 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Go Home</span>
            </Link>
          </div>
        </div>
      </main>

      <footer className="py-6 border-t border-white/5 text-center text-xs text-slate-600 z-10 bg-slate-950/20">
        <p>© {new Date().getFullYear()} EventBuddy OS. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default NotFound;
