import React from "react";

const LoadingSpinner = ({ size = "md", label = "Syncing details..." }) => {
  const sizeClasses = {
    sm: "h-5 w-5 border-2",
    md: "h-8 w-8 border-4",
    lg: "h-12 w-12 border-4",
  };

  return (
    <div className="flex flex-col justify-center items-center py-16 text-center space-y-3">
      <div className={`animate-spin rounded-full border-primary border-t-transparent ${sizeClasses[size] || sizeClasses.md}`} />
      {label && <p className="text-xs text-slate-500 font-semibold tracking-wider uppercase animate-pulse">{label}</p>}
    </div>
  );
};

export default LoadingSpinner;
