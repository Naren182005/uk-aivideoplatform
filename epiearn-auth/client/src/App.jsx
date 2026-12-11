import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { apiRequest } from "./api.js";
import { Header } from "./components/Layout.jsx";
import RoleSelect from "./pages/RoleSelect.jsx";
import SignUpViewer from "./pages/SignUpViewer.jsx";
import SignUpCreator from "./pages/SignUpCreator.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import SignIn from "./pages/SignIn.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import ViewerHome from "./pages/ViewerHome.jsx";
import CreatorDashboard from "./pages/CreatorDashboard.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [shared, setShared] = useState({ fullName: "", email: "" });
  const [pendingEmail, setPendingEmail] = useState("");

  async function refreshUser() {
    const res = await apiRequest("/api/auth/me");
    setUser(res.ok ? res.data.user : null);
    setAuthLoaded(true);
  }

  useEffect(() => {
    refreshUser();
  }, []);

  function Guard({ role, children }) {
    if (!authLoaded) return <div className="card">Loading...</div>;
    if (!user) return <Navigate to="/signin" replace />;
    if (role && user.role !== role) {
      return <Navigate to={user.role === "creator" ? "/creator/dashboard" : "/viewer/home"} replace />;
    }
    return children;
  }

  return (
    <BrowserRouter>
      <div className="app-shell">
        <Header user={user} onUserChange={setUser} />
        <main className="main-wrap">
          <Routes>
            <Route path="/" element={<Navigate to="/signup" replace />} />
            <Route path="/signup" element={<RoleSelect />} />
            <Route
              path="/signup/viewer"
              element={<SignUpViewer shared={shared} onSharedChange={setShared} onPendingEmail={setPendingEmail} />}
            />
            <Route
              path="/signup/creator"
              element={<SignUpCreator shared={shared} onSharedChange={setShared} onPendingEmail={setPendingEmail} />}
            />
            <Route path="/verify-email" element={<VerifyEmail pendingEmail={pendingEmail} onVerified={refreshUser} />} />
            <Route path="/signin" element={<SignIn onSignedIn={refreshUser} onPendingEmail={setPendingEmail} />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route
              path="/viewer/home"
              element={
                <Guard role="viewer">
                  <ViewerHome user={user} />
                </Guard>
              }
            />
            <Route
              path="/creator/dashboard"
              element={
                <Guard role="creator">
                  <CreatorDashboard user={user} />
                </Guard>
              }
            />
            <Route path="*" element={<Navigate to="/signup" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
