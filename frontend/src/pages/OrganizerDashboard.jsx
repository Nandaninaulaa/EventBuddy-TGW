import React, { useState, useEffect, useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import api from "../services/api";
import { toast } from "react-hot-toast";
import {
  Zap, LogOut, ShieldCheck, Mail, Phone, User as UserIcon, Plus,
  Edit, Trash2, Globe, EyeOff, FileText, Calendar, Filter, Bot,
  Sparkles, Send, Users, CheckCircle2, AlertCircle, ArrowRight,
  TrendingUp, Award, Clock, Layers
} from "lucide-react";
import Navbar from "../components/layout/Navbar";

const OrganizerDashboard = () => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState({
    totalEvents: 0,
    totalRegistrations: 0,
    liveEvents: 0,
    pendingReviews: 0,
    screeningQueue: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("all");

  const fetchOrganizerData = async () => {
    try {
      setIsLoading(true);
      const [eventsRes, statsRes] = await Promise.allSettled([
        api.get("/events/organizer"),
        api.get("/events/organizer/stats"),
      ]);

      if (eventsRes.status === "fulfilled" && eventsRes.value.data.success) {
        setEvents(eventsRes.value.data.events || []);
      }
      if (statsRes.status === "fulfilled" && statsRes.value.data.success) {
        setStats(statsRes.value.data.stats || {});
      }
    } catch (err) {
      toast.error("Failed to load organizer command center data.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrganizerData();
  }, []);

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm("Are you sure you want to permanently delete this event? This will remove all tracks, registrations, submissions, forms, and scheduled emails.")) {
      return;
    }

    try {
      const res = await api.delete(`/events/${eventId}`);
      if (res.data?.success) {
        toast.success("Event and tracks deleted successfully.");
        setEvents((prev) => prev.filter((ev) => ev._id !== eventId));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete event.");
    }
  };

  const handleStatusToggle = async (eventId, currentStatus) => {
    const nextStatus = currentStatus === "draft" ? "published" : "draft";
    try {
      const res = await api.put(`/events/${eventId}/status`, { status: nextStatus });
      if (res.data?.success) {
        toast.success(`Event status updated to ${nextStatus}!`);
        setEvents((prev) =>
          prev.map((ev) => (ev._id === eventId ? { ...ev, status: nextStatus } : ev))
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to toggle event status.");
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "N/A";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  // Filtered events list
  const filteredEvents = events.filter((e) => {
    if (filterStatus === "all") return true;
    return e.status === filterStatus;
  });

  return (
    <div className="min-h-screen bg-dashboard text-white relative overflow-x-hidden">
      {/* Background radial overlays */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 translate-x-1/2 w-[500px] h-[500px] bg-secondary/10 rounded-full blur-[140px] pointer-events-none" />

      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-24 pb-16 relative z-10">
        
        {/* Welcome Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-extrabold tracking-widest px-2.5 py-1 rounded-md bg-primary/20 text-primary border border-primary/30 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Organizer Command Center
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Welcome, <span className="text-primary">{user?.name}</span> 👋
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm mt-1">Manage challenge tracks, AI submission screening, and live broadcasts.</p>
          </div>

          <Link
            to="/organizer/events/create"
            className="w-full sm:w-auto btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Create Event Workspace</span>
          </Link>
        </div>

        {/* TOP STATS BAR (5 Metrics) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-8">
          <div className="glass-card p-4 rounded-2xl border border-white/5 flex flex-col justify-center">
            <span className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider font-bold">Total Hosted</span>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-white font-mono">{stats.totalEvents || events.length}</div>
          </div>

          <div className="glass-card p-4 rounded-2xl border border-white/5 flex flex-col justify-center">
            <span className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider font-bold">Registrations</span>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-secondary font-mono">{stats.totalRegistrations || 0}</div>
          </div>

          <div className="glass-card p-4 rounded-2xl border border-white/5 flex flex-col justify-center">
            <span className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider font-bold">Live Events</span>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-emerald-400 font-mono">{stats.liveEvents || events.filter(e => e.status === 'published' || e.status === 'ongoing').length}</div>
          </div>

          <div className="glass-card p-4 rounded-2xl border border-white/5 flex flex-col justify-center">
            <span className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider font-bold">Pending Reviews</span>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-amber-400 font-mono">{stats.pendingReviews || 0}</div>
          </div>

          <div className="glass-card p-4 rounded-2xl border border-white/5 flex flex-col justify-center col-span-2 sm:col-span-1">
            <span className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider font-bold flex items-center gap-1">
              <Bot className="h-3 w-3 text-primary" /> AI Screening Queue
            </span>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-primary font-mono">{stats.screeningQueue || 0}</div>
          </div>
        </div>

        {/* MAIN DASHBOARD CONTENT */}
        <div className="space-y-6">
          
          {/* Filter Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-900/50 border border-white/10 rounded-2xl px-5 py-3 gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-bold uppercase tracking-wider">
              <Filter className="h-3.5 w-3.5 text-primary" />
              <span>Filter Status:</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              {["all", "draft", "published", "ongoing", "completed"].map((status) => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all duration-200 ${
                    filterStatus === status
                      ? "bg-primary text-white shadow-md shadow-primary/20"
                      : "bg-white/[0.03] text-slate-400 hover:text-white"
                  }`}
                >
                  {status === "all" ? "All Workspaces" : status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Event Listing Grid */}
          {isLoading ? (
            <div className="flex justify-center items-center py-20 border border-dashed border-white/10 rounded-2xl">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="border border-dashed border-white/10 rounded-2xl p-12 text-center bg-white/[0.01]">
              <FileText className="h-12 w-12 text-slate-600 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-white">No Event Workspaces Found</h3>
              <p className="text-slate-400 text-xs mt-1 max-w-sm mx-auto">
                {filterStatus === "all"
                  ? "Launch your first hackathon or technical seminar workspace today."
                  : `No event workspaces match the '${filterStatus}' status.`}
              </p>
              {filterStatus === "all" && (
                <Link
                  to="/organizer/events/create"
                  className="btn-primary inline-flex items-center gap-2 mt-5 px-4 py-2 rounded-xl text-xs font-bold"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Workspace</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredEvents.map((ev) => (
                <div key={ev._id} className="glass-card border border-white/10 rounded-2xl flex flex-col justify-between hover:border-white/20 transition-all duration-200 overflow-hidden group">
                  
                  {/* Banner */}
                  {ev.bannerUrl ? (
                    <img src={ev.bannerUrl} alt={ev.title} className="w-full h-32 object-cover" />
                  ) : (
                    <div className="w-full h-32 bg-gradient-to-br from-primary/20 via-slate-900 to-secondary/20 flex items-center justify-center">
                      <span className="text-2xl font-black text-white/10 uppercase tracking-widest">{ev.category}</span>
                    </div>
                  )}

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      {/* Status and Category */}
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <span className="text-[9px] font-bold uppercase tracking-wider bg-white/5 border border-white/10 px-2 py-0.5 rounded text-slate-400">
                          {ev.category}
                        </span>
                        
                        <button
                          onClick={() => handleStatusToggle(ev._id, ev.status)}
                          className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border transition-colors ${
                            ev.status === "published"
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30 hover:bg-red-500/10 hover:text-red-400"
                              : "bg-slate-500/20 text-slate-400 border-slate-500/30 hover:bg-emerald-500/10 hover:text-emerald-400"
                          }`}
                          title="Click to toggle status"
                        >
                          {ev.status}
                        </button>
                      </div>

                      <h3 className="text-base font-bold text-white line-clamp-1 hover:text-primary transition-colors">
                        <Link to={`/events/${ev._id}`}>{ev.title}</Link>
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">{ev.description}</p>
                    </div>

                    {/* Metadata */}
                    <div className="border-t border-white/5 pt-3 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                        <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-primary" /> {formatDate(ev.eventStart)}</span>
                        <span className="text-[10px] text-slate-400">{ev.eventType}</span>
                      </div>

                      {/* Quick Access Control Buttons */}
                      <div className="grid grid-cols-5 gap-1.5">
                        <button
                          onClick={() => navigate(`/organizer/events/${ev._id}/ai-dashboard`)}
                          className="p-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-xl text-emerald-400 flex items-center justify-center transition-all"
                          title="AI Analytics Dashboard"
                        >
                          <Bot className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/organizer/events/${ev._id}/forms`)}
                          className="p-2 bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 rounded-xl text-violet-400 flex items-center justify-center transition-all"
                          title="AI Form Generator"
                        >
                          <Sparkles className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/organizer/events/${ev._id}/emails`)}
                          className="p-2 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-xl text-amber-400 flex items-center justify-center transition-all"
                          title="Email Scheduler"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/organizer/events/${ev._id}/edit`)}
                          className="p-2 bg-white/[0.04] hover:bg-white/10 border border-white/10 rounded-xl text-slate-300 hover:text-white flex items-center justify-center transition-all"
                          title="Edit Workspace & Rounds"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(ev._id)}
                          className="p-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-xl text-red-400 flex items-center justify-center transition-all"
                          title="Delete Workspace"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                  </div>
                </div>
              ))}
            </div>
          )}

        </div>

      </main>
    </div>
  );
};

export default OrganizerDashboard;
