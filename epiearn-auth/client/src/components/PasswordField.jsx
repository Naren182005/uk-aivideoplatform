import { useState } from "react";
import { getPasswordStrength } from "../validation.js";

export function PasswordField({ id, label, value, onChange, error, showStrength = false, autoComplete = "new-password" }) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength && value ? getPasswordStrength(value) : null;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-row">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="toggle-btn"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {strength && (
        <div>
          <div className="strength-bar" aria-hidden="true">
            <div className="strength-fill" style={{ width: `${strength.pct}%`, background: strength.color }} />
          </div>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
            Strength: <strong style={{ color: strength.color }}>{strength.label}</strong> (min 8 chars, 1 letter, 1 number)
          </p>
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
