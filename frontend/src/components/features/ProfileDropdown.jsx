import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import api from "../../services/api";
import { toast } from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  User, Mail, ShieldCheck, Zap, LogOut, LayoutDashboard,
  Calendar, Camera, Check, X, RefreshCw, ChevronRight, Settings, Sparkles
} from "lucide-react";

const ProfileDropdown = ({ isOpen, onClose }) => {
  const { user, logout, loadUser, updateProfile } = useAuth();
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [isEditingAvatar, setIsEditingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar || "");
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [userDetails, setUserDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Close on outside click for desktop
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  // Fetch updated user stats & enrolled events
  useEffect(() => {
    if (isOpen && user) {
      setAvatarUrl(user.avatar || "");
      fetchProfileDetails();
    }
  }, [isOpen, user]);

  const fetchProfileDetails = async () => {
    try {
      setLoadingDetails(true);
      const res = await api.get("/auth/me");
      if (res.data?.success) {
        setUserDetails(res.data.user);
      }
    } catch (err) {
      // silent
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleSaveAvatar = async (e) => {
    e.preventDefault();
    try {
      setSavingAvatar(true);
      const res = await updateProfile({ avatar: avatarUrl.trim() });
      if (res.success) {
        toast.success("Profile avatar updated!", { style: { background: '#12121A', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } });
        setIsEditingAvatar(false);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error("Failed to update avatar.");
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleLogout = () => {
    onClose();
    logout();
    toast.success("Successfully logged out.", { style: { background: '#12121A', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } });
    navigate("/");
  };

  const goToDashboard = () => {
    onClose();
    if (user?.role === "organizer" || user?.role === "admin") {
      navigate("/organizer");
    } else {
      navigate("/participant");
    }
  };

  if (!user) return null;

  const displayEvents = userDetails?.enrolledEvents || [];
  const eventsCount = userDetails?.eventsCount || 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Mobile Backdrop Sheet Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="md:hidden fixed inset-0 z-50 bg-[#0A0A0F]/80 backdrop-blur-sm"
          />

          {/* Desktop & Mobile Render */}
          <motion.div
            ref={dropdownRef}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
            className={`
              z-50 glass-next-gen bg-surface border border-white/10 shadow-2xl text-text-primary overflow-hidden
              /* Mobile: Bottom Sheet */
              fixed bottom-0 left-0 right-0 rounded-t-3xl p-6 max-h-[85vh] overflow-y-auto md:hidden
              /* Desktop: Absolute Dropdown */
              md:absolute md:top-full md:right-0 md:mt-3 md:w-88 md:rounded-2xl md:p-5 md:max-h-[none]
            `}
          >
            {/* Mobile Sheet Handle Bar */}
            <div className="md:hidden flex justify-center mb-5">
              <div className="w-12 h-1.5 bg-white/20 rounded-full" />
            </div>

            {/* Header: User Profile Brief */}
            <div className="flex items-start justify-between pb-5 border-b border-white/10">
              <div className="flex items-center gap-4 min-w-0">
                {/* Avatar with edit button */}
                <div className="relative group shrink-0">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="h-14 w-14 rounded-2xl object-cover ring-2 ring-primary/40"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center font-bold text-white text-xl ring-2 ring-primary/30 shadow-lg shadow-primary/20">
                      {user.name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <button
                    onClick={() => setIsEditingAvatar(!isEditingAvatar)}
                    className="absolute -bottom-1.5 -right-1.5 p-1.5 bg-background hover:bg-surface border border-white/10 rounded-full text-text-secondary hover:text-white transition-colors shadow-md"
                    title="Change Avatar"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="min-w-0">
                  <h4 className="font-heading font-extrabold text-base text-text-primary truncate">{user.name}</h4>
                  <p className="font-sans text-xs text-text-secondary truncate flex items-center gap-1 mt-0.5">
                    <Mail className="h-3 w-3 opacity-70" />
                    <span className="truncate">{user.email}</span>
                  </p>
                  <span className={`inline-block mt-2 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    user.role === "organizer" || user.role === "admin"
                      ? "bg-primary/15 text-primary border border-primary/25"
                      : "bg-secondary/15 text-secondary border border-secondary/25"
                  }`}>
                    {user.role}
                  </span>
                </div>
              </div>

              <button
                onClick={onClose}
                className="text-text-secondary hover:text-text-primary p-1 rounded-lg hover:bg-white/5 transition-colors hidden md:block"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Avatar Edit Form Toggle */}
            <AnimatePresence>
              {isEditingAvatar && (
                <motion.form 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  onSubmit={handleSaveAvatar} 
                  className="py-3 px-3 bg-black/20 rounded-xl border border-primary/20 my-4 space-y-2 overflow-hidden"
                >
                  <label className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    Avatar Image URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="flex-1 bg-background border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder-text-secondary focus:outline-none focus:ring-1 focus:ring-primary"
                      required
                    />
                    <button
                      type="submit"
                      disabled={savingAvatar}
                      className="px-3 py-1.5 bg-gradient-to-r from-primary to-primary-hover rounded-lg text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {savingAvatar ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : "Save"}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-2 gap-3 my-5">
              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 text-center transition-colors hover:bg-white/[0.04]">
                <p className="font-sans text-[10px] uppercase font-semibold text-text-secondary tracking-wider">
                  {user.role === "organizer" ? "Hosted Events" : "Enrolled Events"}
                </p>
                {loadingDetails ? (
                  <div className="h-7 w-12 bg-white/10 rounded animate-pulse mx-auto mt-1"></div>
                ) : (
                  <p className="font-heading text-xl font-black text-text-primary mt-0.5">{eventsCount}</p>
                )}
              </div>
              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 text-center transition-colors hover:bg-white/[0.04]">
                <p className="font-sans text-[10px] uppercase font-semibold text-text-secondary tracking-wider">Account Status</p>
                <p className="font-sans text-xs font-bold text-success mt-1.5 flex items-center justify-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified
                </p>
              </div>
            </div>

            {/* Enrolled / Created Events Brief Section */}
            <div className="space-y-3 mb-5">
              <div className="flex items-center justify-between">
                <span className="font-sans text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                  {user.role === "organizer" ? "Recent Events Hosted" : "Your Active Challenges"}
                </span>
                <span className="font-sans text-[10px] text-text-secondary">{displayEvents.length} Recent</span>
              </div>

              {loadingDetails ? (
                <div className="space-y-2">
                  <div className="h-12 w-full bg-white/5 rounded-xl animate-pulse"></div>
                  <div className="h-12 w-full bg-white/5 rounded-xl animate-pulse"></div>
                </div>
              ) : displayEvents.length === 0 ? (
                <p className="font-sans text-xs text-text-secondary italic py-3 text-center bg-white/[0.01] rounded-xl border border-white/5">
                  No active events listed yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1 no-scrollbar">
                  {displayEvents.map((ev) => {
                    const targetEventId = ev._id || ev.id;
                    return (
                      <div
                        key={targetEventId || ev.title}
                        onClick={() => {
                          if (targetEventId) {
                            onClose();
                            navigate(`/events/${targetEventId}`);
                          }
                        }}
                        className="group flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-white/10 transition-all cursor-pointer"
                      >
                      <div className="min-w-0 pr-3">
                        <p className="font-heading text-[13px] font-bold text-text-primary group-hover:text-primary truncate transition-colors">{ev.title}</p>
                        <p className="font-sans text-[10px] text-text-secondary capitalize mt-0.5">{ev.category}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-text-secondary group-hover:text-text-primary shrink-0 transition-colors" />
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-2.5 border-t border-white/10 pt-5">
              {user?.role === "admin" && (
                <button
                  onClick={() => {
                    onClose();
                    navigate("/admin");
                  }}
                  className="w-full bg-violet-600/10 border border-violet-500/30 hover:border-violet-500 rounded-xl py-3 text-xs flex items-center justify-center gap-2 text-violet-400 hover:text-white mb-1 transition-all"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Admin Control Center</span>
                </button>
              )}

              <button
                onClick={() => {
                  onClose();
                  navigate("/profile");
                }}
                className="w-full btn-ghost py-3 text-xs flex items-center justify-center gap-2 border border-white/10 hover:border-primary/50 text-slate-300 hover:text-white mb-1"
              >
                <User className="h-4 w-4" />
                <span>My Profile</span>
              </button>

              <button
                onClick={goToDashboard}
                className="w-full btn-primary py-3 text-xs flex items-center justify-center gap-2"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>Go to Dashboard</span>
              </button>

              <button
                onClick={handleLogout}
                className="w-full btn-ghost py-3 text-xs flex items-center justify-center gap-2 text-error hover:text-white hover:bg-error/20 hover:border-error/50"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout Session</span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default ProfileDropdown;
