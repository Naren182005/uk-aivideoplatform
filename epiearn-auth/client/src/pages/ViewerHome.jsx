import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";

export default function ViewerHome({ user }) {
  const navigate = useNavigate();
  const [msg, setMsg] = useState("Loading viewer home...");

  useEffect(() => {
    apiRequest("/api/viewer/home").then((res) => {
      if (res.status === 401) return navigate("/signin", { replace: true });
      if (res.status === 403) return navigate(res.data.redirectTo || "/creator/dashboard", { replace: true });
      if (res.ok) setMsg(res.data.message);
    });
  }, [navigate]);

  return (
    <div className="card">
      <h1 style={{ margin: "0 0 8px" }}>Viewer Home</h1>
      <p className="muted">{msg}</p>
      {user?.profile?.interests?.length > 0 && (
        <p className="muted" style={{ marginTop: 12 }}>
          Interests: <strong>{user.profile.interests.join(", ")}</strong>
        </p>
      )}
    </div>
  );
}
