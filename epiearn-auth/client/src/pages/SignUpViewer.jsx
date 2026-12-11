import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";
import { COUNTRIES, INTEREST_OPTIONS, viewerFormSchema } from "../validation.js";
import { SignupProgress } from "../components/Layout.jsx";
import { PasswordField } from "../components/PasswordField.jsx";

export default function SignUpViewer({ shared, onSharedChange, onPendingEmail }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: shared.fullName || "",
    email: shared.email || "",
    password: "",
    confirmPassword: "",
    country: "India",
    dateOfBirth: "",
    interests: [],
    acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  function setField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (key === "fullName" || key === "email") {
      onSharedChange((prev) => ({ ...prev, [key]: val }));
    }
  }

  function toggleInterest(item) {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(item)
        ? prev.interests.filter((i) => i !== item)
        : [...prev.interests, item],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError("");
    const parsed = viewerFormSchema.safeParse(form);
    if (!parsed.success) {
      const next = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/signup/viewer", { method: "POST", body: form });
      if (!res.ok) {
        setServerError(res.data.error || "Could not create account.");
        return;
      }
      onPendingEmail(res.data.email);
      navigate("/verify-email", { state: { email: res.data.email } });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <SignupProgress step={2} />
      <div className="card">
        <div className="row-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 24 }}>Viewer sign up</h1>
            <p className="muted" style={{ margin: "2px 0 0" }}>Create your viewer account</p>
          </div>
          <Link to="/signup/creator" className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
            Switch role →
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="v-name">Full name</label>
            <input id="v-name" className="input" value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} />
            {errors.fullName && <p className="error-text">{errors.fullName}</p>}
          </div>

          <div className="field">
            <label htmlFor="v-email">Email</label>
            <input id="v-email" type="email" className="input" value={form.email} onChange={(e) => setField("email", e.target.value)} />
            {errors.email && <p className="error-text">{errors.email}</p>}
          </div>

          <PasswordField
            id="v-pass"
            label="Password"
            value={form.password}
            onChange={(v) => setField("password", v)}
            error={errors.password}
            showStrength
          />

          <PasswordField
            id="v-confirm"
            label="Confirm password"
            value={form.confirmPassword}
            onChange={(v) => setField("confirmPassword", v)}
            error={errors.confirmPassword}
          />

          <div className="field">
            <label htmlFor="v-country">Country</label>
            <select id="v-country" className="select" value={form.country} onChange={(e) => setField("country", e.target.value)}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {errors.country && <p className="error-text">{errors.country}</p>}
          </div>

          <div className="field">
            <label htmlFor="v-dob">Date of birth (13+)</label>
            <input id="v-dob" type="date" className="input" value={form.dateOfBirth} onChange={(e) => setField("dateOfBirth", e.target.value)} />
            {errors.dateOfBirth && <p className="error-text">{errors.dateOfBirth}</p>}
          </div>

          <div className="field">
            <label>Interests (optional)</label>
            <div className="chips">
              {INTEREST_OPTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`chip ${form.interests.includes(item) ? "selected" : ""}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <label className="checkbox-row">
            <input type="checkbox" checked={form.acceptTerms} onChange={(e) => setField("acceptTerms", e.target.checked)} />
            <span>I accept the Terms and Privacy Policy</span>
          </label>
          {errors.acceptTerms && <p className="error-text">{errors.acceptTerms}</p>}

          {serverError && <div className="alert-error" role="alert">{serverError}</div>}

          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Creating account..." : "Create viewer account"}
          </button>
        </form>
      </div>
    </div>
  );
}
