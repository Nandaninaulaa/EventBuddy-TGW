import React from "react";

// Track or round select of the submissions workspace, left out while the event has none to pick from.
export default function SubmissionFilterSelect({ id, label, allLabel, options, value, onChange }) {
  if (options.length === 0) return null;
  return (
    <div className="w-full space-y-1 sm:w-60">
      <label htmlFor={id} className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-950 border border-white/10 hover:border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all cursor-pointer"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option._id} value={option._id}>{option.name}</option>
        ))}
      </select>
    </div>
  );
}
