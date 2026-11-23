import React, { useContext } from "react";
import { Navigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";

const RoleGuard = ({ allowedRoles, children }) => {
  const { user, isAuthenticated, loading } = useContext(AuthContext);

  // Show a glassmorphic loading animation while fetching user data
  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="relative flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent shadow-[0_0_15px_rgba(139,92,246,0.3)]" />
          <p className="text-sm font-medium text-slate-400">Loading session context...</p>
        </div>
      </div>
    );
  }

  // Not logged in -> redirect to login screen
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  // Logged in but role is unauthorized -> redirect to home page
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  // Authorized -> render contents
  return children;
};

export default RoleGuard;
