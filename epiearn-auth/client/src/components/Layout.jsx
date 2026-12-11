import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";

export function Header({ user, onUserChange }) {
  const navigate = useNavigate();

  async function handleSignOut() {
    await apiRequest("/api/auth/signout", { method: "POST" });
    onUserChange(null);
    navigate("/signin");
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to={user ? (user.role === "creator" ? "/creator/dashboard" : "/viewer/home") : "/signup"} className="brand">
          epiearn<span>.</span>
        </Link>
        <div className="header-right">
          {user ? (
            <>
              <span className={`role-badge ${user.role}`}>
                {user.role === "creator" ? "Creator" : "Viewer"}
              </span>
              <button type="button" onClick={handleSignOut} className="btn btn-outline btn-sm">
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link to="/signin" className="btn btn-outline btn-sm">Sign in</Link>
              <Link to="/signup" className="btn btn-sm">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SignupProgress({ step }) {
  const steps = ["Choose role", "Your details", "Verify email"];
  return (
    <nav aria-label="Sign up progress" className="steps">
      {steps.map((label, idx) => {
        const num = idx + 1;
        const cls = num < step ? "step done" : num === step ? "step active" : "step";
        return (
          <div key={label} className={cls}>
            {num}. {label}
          </div>
        );
      })}
    </nav>
  );
}
