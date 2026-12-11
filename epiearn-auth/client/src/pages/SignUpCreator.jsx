import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";
import { COUNTRIES, CREATOR_CATEGORIES, creatorFormSchema } from "../validation.js";
import { SignupProgress } from "../components/Layout.jsx";
import { PasswordField } from "../components/PasswordField.jsx";

export default function SignUpCreator({ shared, onSharedChange, onPendingEmail }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: shared.fullName || "",
    creatorName: "",
    email: shared.email || "",
    password: "",
    confirmPassword: "",
    country: "India",
    dateOfBirth: "",
    category: CREATOR_CATEGORIES[0],
    bio: "",
    socialLink: "",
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

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError("");
    const parsed = creatorFormSchema.safeParse(form);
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
      const res = await apiRequest("/api/auth/signup/creator", { method: "POST", body: form });
      if (!res.ok) {
        setServerError(res.data.error || "Could not create creator account.");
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
            <h1 style={{ margin: 0, fontSize: 24 }}>Creator sign up</h1>
            <p className="muted" style={{ margin: "2px 0 0" }}>Create your creator studio account</p>
          </div>
          <Link to="/signup/viewer" className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
            Switch role →
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="c-name">Full name</label>
            <input id="c-name" className="input" value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} />
            {errors.fullName && <p className="error-text">{errors.fullName}</p>}
          </div>

          <div className="field">
            <label htmlFor="c-channel">Creator or channel name</label>
            <input id="c-channel" className="input" value={form.creatorName} onChange={(e) => setField("creatorName", e.target.value)} />
            {errors.creatorName && <p className="error-text">{errors.creatorName}</p>}
          </div>

          <div className="field">
            <label htmlFor="c-email">Email</label>
            <input id="c-email" type="email" className="input" value={form.email} onChange={(e) => setField("email", e.target.value)} />
            {errors.email && <p className="error-text">{errors.email}</p>}
          </div>

          <PasswordField
            id="c-pass"
            label="Password"
            value={form.password}
            onChange={(v) => setField("password", v)}
            error={errors.password}
            showStrength
          />

          <PasswordField
            id="c-confirm"
            label="Confirm password"
            value={form.confirmPassword}
            onChange={(v) => setField("confirmPassword", v)}
            error={errors.confirmPassword}
          />

          <div className="field">
            <label htmlFor="c-country">Country</label>
            <select id="c-country" className="select" value={form.country} onChange={(e) => setField("country", e.target.value)}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {errors.country && <p className="error-text">{errors.country}</p>}
          </div>

          <div className="field">
            <label htmlFor="c-dob">Date of birth (18+)</label>
            <input id="c-dob" type="date" className="input" value={form.dateOfBirth} onChange={(e) => setField("dateOfBirth", e.target.value)} />
            {errors.dateOfBirth && <p className="error-text">{errors.dateOfBirth}</p>}
          </div>

          <div className="field">
            <label htmlFor="c-cat">Content category</label>
            <select id="c-cat" className="select" value={form.category} onChange={(e) => setField("category", e.target.value)}>
              {CREATOR_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
            {errors.category && <p className="error-text">{errors.category}</p>}
          </div>

          <div className="field">
            <div className="row-between">
              <label htmlFor="c-bio">Short bio</label>
              <span className="muted" style={{ fontSize: 12 }}>{form.bio.length}/300</span>
            </div>
            <textarea
              id="c-bio"
              rows={3}
              maxLength={300}
              className="textarea"
              value={form.bio}
              onChange={(e) => setField("bio", e.target.value)}
            />
            {errors.bio && <p className="error-text">{errors.bio}</p>}
          </div>

          <div className="field">
            <label htmlFor="c-link">Social or portfolio link (optional)</label>
            <input
              id="c-link"
              type="url"
              placeholder="https://youtube.com/@yourchannel"
              className="input"
              value={form.socialLink}
              onChange={(e) => setField("socialLink", e.target.value)}
            />
            {errors.socialLink && <p className="error-text">{errors.socialLink}</p>}
          </div>

          <label className="checkbox-row">
            <input type="checkbox" checked={form.acceptTerms} onChange={(e) => setField("acceptTerms", e.target.checked)} />
            <span>I accept the Terms, Privacy Policy and Creator Guidelines</span>
          </label>
          {errors.acceptTerms && <p className="error-text">{errors.acceptTerms}</p>}

          {serverError && <div className="alert-error" role="alert">{serverError}</div>}

          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Creating account..." : "Create creator account"}
          </button>
        </form>
      </div>
    </div>
  );
}
