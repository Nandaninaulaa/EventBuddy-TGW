import React, { useState } from "react";
import api from "../../services/api";
import { toast } from "react-hot-toast";
import { Plus, Trash2, Shield, Mail, Calendar, UserPlus, Clock } from "lucide-react";

const JudgePanel = ({ eventId, judges = [], isOrganizer, onUpdate }) => {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAddJudge = async (e) => {
    e.preventDefault();
    if (!eventId || eventId === "undefined") {
      toast.error("Invalid event ID");
      return;
    }
    if (!email.trim()) return;

    setLoading(true);
    try {
      const res = await api.post(`/events/${eventId}/judges`, {
        email: email.trim(),
        name: name.trim() || undefined
      });

      if (res.data?.success) {
        toast.success("Judge added successfully.");
        setEmail("");
        setName("");
        if (onUpdate) onUpdate(res.data.judges);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add judge.");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveJudge = async (judgeEmail) => {
    if (!eventId || eventId === "undefined") {
      toast.error("Invalid event ID");
      return;
    }
    if (!window.confirm(`Are you sure you want to remove judge "${judgeEmail}"?`)) return;

    try {
      const res = await api.delete(`/events/${eventId}/judges/${encodeURIComponent(judgeEmail)}`);
      if (res.data?.success) {
        toast.success("Judge removed successfully.");
        if (onUpdate) onUpdate(res.data.judges);
      }
    } catch (err) {
      toast.error("Failed to remove judge.");
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "TBD";
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" />
          <span>Judge Panel</span>
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Assign judges to evaluate submissions manually using custom evaluation criteria.
        </p>
      </div>

      {isOrganizer && (
        <form onSubmit={handleAddJudge} className="glass-card border border-white/5 bg-white/[0.01] p-4 rounded-xl space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">Invite a Judge</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Email Address *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="judge@example.com"
                className="w-full rounded-xl bg-slate-900 border border-white/10 px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Full Name (Optional)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Eleanor Vance"
                className="w-full rounded-xl bg-slate-900 border border-white/10 px-4 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{loading ? "Adding..." : "Add Judge to Panel"}</span>
          </button>
        </form>
      )}

      {judges.length === 0 ? (
        <div className="border border-dashed border-white/10 rounded-xl p-8 text-center bg-white/[0.01]">
          <p className="text-xs text-slate-500">No judges assigned to this event yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {judges.map((judge) => (
            <div
              key={judge.email}
              className="glass-card border border-white/5 bg-white/[0.02] px-4 py-3 rounded-xl flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white truncate">{judge.name || judge.email}</h4>
                <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-500 font-mono">
                  <span className="flex items-center gap-1">
                    <Mail className="h-3 w-3" />
                    {judge.email}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(judge.invitedAt)}
                  </span>
                </div>
              </div>

              {isOrganizer && (
                <button
                  onClick={() => handleRemoveJudge(judge.email)}
                  className="p-1.5 bg-red-500/5 hover:bg-red-500/15 border border-red-500/20 rounded-lg text-red-400 hover:text-red-300 transition-all shrink-0"
                  title="Remove Judge"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default JudgePanel;
