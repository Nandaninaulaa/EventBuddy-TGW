import React from "react";
import { FolderOpen } from "lucide-react";

const EmptyState = ({ 
  icon: Icon = FolderOpen, 
  title = "No entries found", 
  description = "No items matching your criteria exist in this view.", 
  actionLabel, 
  onAction 
}) => {
  return (
    <div className="border border-dashed border-white/10 rounded-2xl p-12 text-center max-w-lg mx-auto bg-white/[0.01]">
      <Icon className="h-12 w-12 text-slate-500 mx-auto mb-4" />
      <h3 className="text-base font-extrabold text-white tracking-tight">{title}</h3>
      <p className="text-slate-500 text-xs mt-2 leading-relaxed max-w-sm mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="btn-primary inline-flex items-center gap-2 mt-6 px-4 py-2 rounded-xl text-xs font-bold transition-all"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export default EmptyState;
