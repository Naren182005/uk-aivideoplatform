import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";
import { SignupProgress } from "../components/Layout.jsx";

export default function VerifyEmail({ pendingEmail, onVerified }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(location.state?.email || pendingEmail || "");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [expiresIn, setExpiresIn] = useState(300); // 5 minutes
  const [resendCooldown, setResendCooldown] = useState(60); // 60 seconds
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const refs = useRef([]);

  useEffect(() => {
    const t = setInterval(() => {
      setExpiresIn((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  function handleDigit(idx, val) {
    const clean = val.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (clean && idx < 5) {
      refs.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx, e) {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
  }

  function handlePaste(e) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    refs.current[focusIdx]?.focus();
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    const code = digits.join("");
    if (code.length !== 6) {
      setError("Enter all 6 digits.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/verify-email", { method: "POST", body: { email, code } });
      if (!res.ok) {
        setError(res.data.error || "Verification failed.");
        return;
      }
      await onVerified();
      navigate(res.data.redirectTo || "/viewer/home", { replace: true });
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/send-code", { method: "POST", body: { email } });
      if (!res.ok) {
        setError(res.data.error || "Could not resend code.");
        return;
      }
      setExpiresIn(300);
      setResendCooldown(60);
      setInfo("A new 6-digit code was sent to your email.");
    } finally {
      setLoading(false);
    }
  }

  const mins = String(Math.floor(expiresIn / 60)).padStart(2, "0");
  const secs = String(expiresIn % 60).padStart(2, "0");

  return (
    <div>
      <SignupProgress step={3} />
      <div className="card">
        <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Verify your email</h1>
        <p className="muted" style={{ margin: "0 0 18px" }}>
          Enter the 6-digit code sent from <strong>epiearnn@gmail.com</strong>.
        </p>

        <form onSubmit={handleVerify} className="form-grid">
          <div className="field">
            <label htmlFor="ve-email">Email</label>
            <input id="ve-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div className="field">
            <label>6-digit code</label>
            <div className="otp-boxes" onPaste={handlePaste}>
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => { refs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={`Digit ${i + 1}`}
                  className="otp-box"
                  value={d}
                  onChange={(e) => handleDigit(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                />
              ))}
            </div>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
              Code expires in <strong>{mins}:{secs}</strong>
            </p>
          </div>

          {error && <div className="alert-error" role="alert">{error}</div>}
          {info && <div className="alert-ok" role="status">{info}</div>}

          <button type="submit" className="btn" disabled={loading || expiresIn === 0}>
            {loading ? "Verifying..." : "Verify & activate account"}
          </button>

          <button type="button" className="btn btn-outline" onClick={handleResend} disabled={loading || resendCooldown > 0}>
            {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : "Resend code"}
          </button>
        </form>
      </div>
    </div>
  );
}
