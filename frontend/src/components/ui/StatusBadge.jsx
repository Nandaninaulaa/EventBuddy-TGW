import React from "react";

const StatusBadge = ({ status }) => {
  const statusStyles = {
    // Event Statuses
    draft: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    published: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    ongoing: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    completed: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    cancelled: "bg-red-500/10 text-red-400 border-red-500/20",

    // Submission Statuses
    screening_pending: "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse",
    screening: "bg-violet-500/10 text-violet-400 border-violet-500/20 animate-pulse",
    screened: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    submitted: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    under_review: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    shortlisted: "bg-violet-500/15 text-violet-400 border-violet-500/25",
    rejected: "bg-red-500/10 text-red-400 border-red-500/20",
    winner: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30 font-black",

    // General Shortlist Statuses
    pending: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  };

  const currentStyle = statusStyles[status?.toLowerCase()] || "bg-white/5 text-white/70 border-white/10";

  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${currentStyle}`}>
      {status ? status.replace("_", " ") : "Unknown"}
    </span>
  );
};

export default StatusBadge;
