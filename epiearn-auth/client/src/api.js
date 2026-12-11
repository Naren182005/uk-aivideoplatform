function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

async function ensureCsrfToken() {
  let token = readCookie("epiearn_csrf");
  if (!token) {
    const res = await fetch("/api/csrf", { credentials: "include" });
    const data = await res.json();
    token = data.csrfToken || readCookie("epiearn_csrf");
  }
  return token;
}

export async function apiRequest(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers["x-csrf-token"] = csrf;
  }

  const res = await fetch(path, {
    method,
    headers,
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({ ok: false, error: "Unexpected server response." }));
  return { ok: res.ok && data.ok !== false, status: res.status, data };
}
