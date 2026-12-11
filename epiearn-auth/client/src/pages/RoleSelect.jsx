import { Link } from "react-router-dom";
import { SignupProgress } from "../components/Layout.jsx";

export default function RoleSelect() {
  return (
    <div>
      <SignupProgress step={1} />
      <div className="card">
        <h1 style={{ margin: "0 0 6px" }}>Join EpiEarn</h1>
        <p className="muted" style={{ margin: 0 }}>Choose how you want to use EpiEarn.</p>

        <div className="role-grid">
          <Link to="/signup/viewer" className="role-card">
            <h2>I&apos;m a Viewer</h2>
            <p>Watch vertical short dramas and unlock episodes you love.</p>
          </Link>

          <Link to="/signup/creator" className="role-card">
            <h2>I&apos;m a Creator</h2>
            <p>Publish original short series and earn from every unlock.</p>
          </Link>
        </div>

        <p className="muted" style={{ margin: 0, textAlign: "center" }}>
          Already have an account? <Link to="/signin">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
