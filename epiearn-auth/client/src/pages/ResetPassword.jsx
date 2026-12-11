import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";
import { PasswordField } from "../components/PasswordField.jsx";

export default function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: { email, code, newPassword },
      });
      if (!res.ok) {
        setError(res.data.error || "Could not reset password.");
        return;
      }
      setSuccess(res.data.message);
      setTimeout(() => navigate("/signin"), 1200);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Reset password</h1>
      <p className="muted" style={{ margin: "0 0 18px" }}>Enter your email, 6-digit code, and new password.</p>

      <form onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label htmlFor="rp-email">Email</label>
          <input id="rp-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>

        <div className="field">
          <label htmlFor="rp-code">6-digit code</label>
          <input
            id="rp-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
          />
        </div>

        <PasswordField
          id="rp-pass"
          label="New password"
          value={newPassword}
          onChange={setNewPassword}
          showStrength
        />

        {error && <div className="alert-error" role="alert">{error}</div>}
        {success && <div className="alert-ok" role="status">{success}</div>}

        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Updating password..." : "Reset password"}
        </button>

        <Link to="/signin" className="muted" style={{ textAlign: "center", fontSize: 14 }}>Back to Sign in</Link>
      </form>
    </div>
  );
}
