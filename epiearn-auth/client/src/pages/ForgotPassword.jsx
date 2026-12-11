import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api.js";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/forgot-password", { method: "POST", body: { email } });
      if (!res.ok) {
        setError(res.data.error || "Could not process request.");
        return;
      }
      setMessage(res.data.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Forgot password</h1>
      <p className="muted" style={{ margin: "0 0 18px" }}>Enter your account email to receive a 6-digit reset code.</p>

      <form onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label htmlFor="fp-email">Email</label>
          <input id="fp-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>

        {error && <div className="alert-error" role="alert">{error}</div>}
        {message && (
          <div className="alert-ok" role="status">
            {message} <Link to="/reset-password" state={{ email }}>Enter reset code →</Link>
          </div>
        )}

        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Sending..." : "Send reset code"}
        </button>

        <Link to="/signin" className="muted" style={{ textAlign: "center", fontSize: 14 }}>Back to Sign in</Link>
      </form>
    </div>
  );
}
