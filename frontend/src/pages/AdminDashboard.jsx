import React, { useState, useEffect, useContext } from "react";
import Navbar from "../components/layout/Navbar";
import PageHeader from "../components/ui/PageHeader";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import StatusBadge from "../components/ui/StatusBadge";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import api from "../services/api";
import { toast } from "react-hot-toast";
import { Users, Calendar, FolderOpen, Shield, Settings, UserCheck } from "lucide-react";

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Role Edit States
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState("");
  const [updatingRole, setUpdatingRole] = useState(false);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/users")
      ]);
      setStats(statsRes.data.stats);
      setUsersList(usersRes.data.users);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to retrieve administrator dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  const handleRoleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUser || !selectedRole) return;

    setUpdatingRole(true);
    try {
      const res = await api.put(`/admin/users/${selectedUser._id}/role`, { role: selectedRole });
      if (res.data && res.data.success) {
        toast.success(res.data.message || "User role updated successfully.");
        
        // Update local list
        setUsersList(prev => prev.map(u => u._id === selectedUser._id ? { ...u, role: selectedRole } : u));
        
        // Refetch stats in case admin count changed
        const statsRes = await api.get("/admin/stats");
        setStats(statsRes.data.stats);

        setSelectedUser(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update user role.");
    } finally {
      setUpdatingRole(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-dashboard text-white">
        <Navbar />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-24">
          <LoadingSpinner label="Syncing platform accounts..." />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dashboard text-white relative overflow-hidden pb-16">
      {/* Background glow overlay */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-24 relative z-10">
        
        <PageHeader 
          title="Admin Operations Control" 
          description="Manage platform accounts, audit security scopes, and monitor platform activity."
        />

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="glass-card p-6 border border-white/5 bg-white/[0.01] flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Total Accounts</p>
              <p className="text-3xl font-black mt-1 font-mono text-white">{stats?.users}</p>
            </div>
          </div>

          <div className="glass-card p-6 border border-white/5 bg-white/[0.01] flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-secondary/10 border border-secondary/20 flex items-center justify-center text-secondary shrink-0">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Events Hosted</p>
              <p className="text-3xl font-black mt-1 font-mono text-white">{stats?.events}</p>
            </div>
          </div>

          <div className="glass-card p-6 border border-white/5 bg-white/[0.01] flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <FolderOpen className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Total Deliverables</p>
              <p className="text-3xl font-black mt-1 font-mono text-white">{stats?.submissions}</p>
            </div>
          </div>
        </div>

        {/* User Account Registry Table */}
        <div className="glass-card p-6 border border-white/5 bg-white/[0.01] space-y-4">
          <h3 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
            <Shield className="h-4.5 w-4.5 text-primary" />
            <span>Platform User Registry</span>
          </h3>

          {usersList.length === 0 ? (
            <EmptyState title="No users registered" description="There are currently no accounts on the platform." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="pb-3 pl-2">User Name</th>
                    <th className="pb-3">Email Address</th>
                    <th className="pb-3">Role Authority</th>
                    <th className="pb-3">Registered At</th>
                    <th className="pb-3 text-right pr-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usersList.map((u) => (
                    <tr key={u._id} className="hover:bg-white/[0.02] transition-all">
                      <td className="py-4 font-bold text-slate-200 pl-2">{u.name}</td>
                      <td className="py-4 text-slate-400 font-mono">{u.email}</td>
                      <td className="py-4">
                        <StatusBadge status={u.role} />
                      </td>
                      <td className="py-4 text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric"
                        })}
                      </td>
                      <td className="py-4 text-right pr-2">
                        <button
                          onClick={() => {
                            setSelectedUser(u);
                            setSelectedRole(u.role);
                          }}
                          className="px-3 py-1.5 bg-slate-900 border border-white/10 hover:border-primary/50 text-slate-300 hover:text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 ml-auto"
                        >
                          <Settings className="h-3.5 w-3.5" />
                          <span>Modify Role</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Modify Role Modal */}
      <Modal
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        title={`Change Authority: ${selectedUser?.name}`}
      >
        <form onSubmit={handleRoleUpdateSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Select Role Scope</label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
              disabled={updatingRole}
            >
              <option value="participant">Participant (Hacker/Submitter)</option>
              <option value="organizer">Organizer (Event Host)</option>
              <option value="judge">Judge (Manual Evaluator)</option>
              <option value="admin">Administrator (Full Scoped Ops)</option>
            </select>
          </div>

          <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl flex items-start gap-2.5">
            <UserCheck className="h-4.5 w-4.5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-400 leading-normal">
              Changing this account's role changes their dashboard accesses. They will immediately lose access to their current dashboard context.
            </p>
          </div>

          <div className="flex gap-3 pt-3">
            <button
              type="submit"
              className="flex-1 btn-primary py-2.5 text-xs font-bold"
              disabled={updatingRole}
            >
              {updatingRole ? "Saving Changes..." : "Apply Role Switch"}
            </button>
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-white rounded-xl py-2.5 text-xs font-bold transition-all"
              disabled={updatingRole}
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminDashboard;
