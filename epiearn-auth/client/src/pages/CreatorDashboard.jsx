import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api.js";

export default function CreatorDashboard({ user }) {
  const navigate = useNavigate();
  const [msg, setMsg] = useState("Loading creator dashboard...");

  useEffect(() => {
    apiRequest("/api/creator/dashboard").then((res) => {
      if (res.status === 401) return navigate("/signin", { replace: true });
      if (res.status === 403) return navigate(res.data.redirectTo || "/viewer/home", { replace: true });
      if (res.ok) setMsg(res.data.message);
    });
  }, [navigate]);

  return (
    <div className="card">
      <h1 style={{ margin: "0 0 8px" }}>Creator Dashboard</h1>
      <p className="muted">{msg}</p>
      {user?.profile?.category && (
        <p className="muted" style={{ marginTop: 12 }}>
          Channel: <strong>{user.profile.creatorName}</strong> · Category: <strong>{user.profile.category}</strong>
        </p>
      )}
    </div>
  );
}
