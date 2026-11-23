import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./context/AuthContext";
import RoleGuard from "./components/auth/RoleGuard";
import ErrorBoundary from "./components/ui/ErrorBoundary";

// Pages
import LandingPage from "./pages/LandingPage";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import VerifyOTP from "./pages/auth/VerifyOTP";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import OrganizerDashboard from "./pages/OrganizerDashboard";
import ParticipantDashboard from "./pages/ParticipantDashboard";
import EventCreate from "./pages/EventCreate";
import EventEdit from "./pages/EventEdit";
import EventDetail from "./pages/EventDetail";
import EventSubmit from "./pages/EventSubmit";
import InvitationResponse from "./pages/InvitationResponse";
import AiOrganizerDashboard from "./pages/AiOrganizerDashboard";
import FormGenerator from "./pages/FormGenerator";
import EmailScheduler from "./pages/EmailScheduler";
import PublicFormView from "./pages/PublicFormView";
import TeamMatching from "./pages/TeamMatching";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";
import EventsDiscovery from "./pages/EventsDiscovery";
import AdminDashboard from "./pages/AdminDashboard";
import PublicProfile from "./pages/PublicProfile";
import MultiStepOnboarding from "./pages/auth/MultiStepOnboarding";

function App() {
  return (
    <ErrorBoundary>
      <Router>
        <AuthProvider>
        {/* Global Toast Notifications */}
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: "#1e293b",
              color: "#ffffff",
              border: "1px solid rgba(255, 255, 255, 0.05)",
              borderRadius: "12px",
            },
            success: {
              iconTheme: {
                primary: "#10b981",
                secondary: "#ffffff",
              },
            },
            error: {
              iconTheme: {
                primary: "#f43f5e",
                secondary: "#ffffff",
              },
            },
          }}
        />
        
        <Routes>
          {/* Public Routing */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/onboarding" element={<MultiStepOnboarding />} />
          <Route path="/verify-otp" element={<VerifyOTP />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/events" element={<EventsDiscovery />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/invitation-response" element={<InvitationResponse />} />
          <Route
            path="/profile"
            element={
              <RoleGuard allowedRoles={["organizer", "participant", "judge", "admin"]}>
                <Profile />
              </RoleGuard>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminDashboard />
              </RoleGuard>
            }
          />

          {/* Organizer Protected Routing */}
          <Route
            path="/organizer"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <OrganizerDashboard />
              </RoleGuard>
            }
          />
          <Route
            path="/organizer/events/create"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <EventCreate />
              </RoleGuard>
            }
          />
          <Route
            path="/organizer/events/:id/edit"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <EventEdit />
              </RoleGuard>
            }
          />
          <Route
            path="/organizer/events/:id/ai-dashboard"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <AiOrganizerDashboard />
              </RoleGuard>
            }
          />
          <Route
            path="/organizer/events/:id/forms"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <FormGenerator />
              </RoleGuard>
            }
          />
          <Route
            path="/organizer/events/:id/emails"
            element={
              <RoleGuard allowedRoles={["organizer", "admin"]}>
                <EmailScheduler />
              </RoleGuard>
            }
          />

          {/* Participant Protected Routing */}
          <Route
            path="/participant"
            element={
              <RoleGuard allowedRoles={["participant"]}>
                <ParticipantDashboard />
              </RoleGuard>
            }
          />
          <Route
            path="/participant/events/:eventId/submit"
            element={
              <RoleGuard allowedRoles={["participant"]}>
                <EventSubmit />
              </RoleGuard>
            }
          />
          <Route
            path="/participant/events/:eventId/team-matching"
            element={
              <RoleGuard allowedRoles={["participant"]}>
                <TeamMatching />
              </RoleGuard>
            }
          />

          {/* Public Form Route (No Auth Required) */}
          <Route path="/forms/:formId" element={<PublicFormView />} />

          {/* D3: Public User Profile */}
          <Route path="/profile/:userId" element={<PublicProfile />} />

          {/* Global Fallback Route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </Router>
    </ErrorBoundary>
  );
}

export default App;
