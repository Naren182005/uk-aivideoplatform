import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";
import { PasswordField } from "../components/PasswordField.jsx";

export default function SignIn({ onSignedIn, onPendingEmail }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/signin", { method: "POST", body: { email, password } });
      if (res.data?.pendingVerification) {
        onPendingEmail(res.data.email || email);
        navigate("/verify-email", { state: { email: res.data.email || email } });
        return;
      }
      if (!res.ok) {
        setError(res.data.error || "Invalid email or password.");
        return;
      }
      await onSignedIn();
      navigate(res.data.redirectTo || "/viewer/home", { replace: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Sign in to EpiEarn</h1>
      <p className="muted" style={{ margin: "0 0 18px" }}>One sign-in for Viewers and Creators.</p>

      <form onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label htmlFor="si-email">Email</label>
          <input
            id="si-email"
            type="email"
            className="input"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <PasswordField
          id="si-pass"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="row-between">
          <Link to="/forgot-password" style={{ fontSize: 14 }}>Forgot password?</Link>
          <Link to="/signup" style={{ fontSize: 14 }}>New here? Sign up</Link>
        </div>

        {error && <div className="alert-error" role="alert">{error}</div>}

        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
