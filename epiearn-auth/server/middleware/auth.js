import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import defaultDb from "../db.js";
import { hashSha256 } from "../services/otp.js";

export const ACCESS_COOKIE = "epiearn_access";
export const REFRESH_COOKIE = "epiearn_refresh";
export const CSRF_COOKIE = "epiearn_csrf";

const ACCESS_TTL_SEC = 15 * 60; // 15 minutes
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getJwtSecret() {
  return process.env.JWT_SECRET || "dev-only-secret-change-in-env";
}

function cookieBaseOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
  };
}

export function ensureCsrfCookie(req, res) {
  let token = req.cookies?.[CSRF_COOKIE];
  if (!token) {
    token = crypto.randomBytes(24).toString("hex");
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
  }
  return token;
}

export function csrfProtection(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }
  // If the client already has a CSRF cookie, require matching x-csrf-token header
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get("x-csrf-token");
  if (cookieToken) {
    if (!headerToken || cookieToken.length !== headerToken.length) {
      return res.status(403).json({ ok: false, error: "Invalid CSRF token." });
    }
    const ok = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
    if (!ok) {
      return res.status(403).json({ ok: false, error: "Invalid CSRF token." });
    }
  }
  return next();
}

export function createSessionManager({ db = defaultDb, now = () => Date.now() } = {}) {
  function issueSessionCookies(res, user) {
    const ts = now();
    const accessToken = jwt.sign(
      { sub: user.id, role: user.role },
      getJwtSecret(),
      { expiresIn: ACCESS_TTL_SEC }
    );

    const rawRefresh = crypto.randomBytes(40).toString("hex");
    const refreshHash = hashSha256(rawRefresh);
    const refreshId = crypto.randomUUID();

    db.prepare(
      "INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at) VALUES (?, ?, ?, ?, NULL)"
    ).run(refreshId, user.id, refreshHash, ts + REFRESH_TTL_MS);

    res.cookie(ACCESS_COOKIE, accessToken, {
      ...cookieBaseOptions(),
      maxAge: ACCESS_TTL_SEC * 1000,
    });
    res.cookie(REFRESH_COOKIE, rawRefresh, {
      ...cookieBaseOptions(),
      maxAge: REFRESH_TTL_MS,
    });
  }

  function clearSessionCookies(req, res) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (rawRefresh) {
      db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL").run(
        now(),
        hashSha256(rawRefresh)
      );
    }
    res.clearCookie(ACCESS_COOKIE, cookieBaseOptions());
    res.clearCookie(REFRESH_COOKIE, cookieBaseOptions());
  }

  function revokeAllUserSessions(userId) {
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(now(), userId);
  }

  function authenticateRequest(req, res) {
    const accessToken = req.cookies?.[ACCESS_COOKIE];
    if (accessToken) {
      try {
        const payload = jwt.verify(accessToken, getJwtSecret());
        const user = db
          .prepare("SELECT id, role, email, full_name, country, date_of_birth, status, created_at, email_verified_at FROM users WHERE id = ?")
          .get(payload.sub);
        if (user && user.status === "active") {
          return user;
        }
        return null;
      } catch {
        // Fall through to refresh token rotation
      }
    }

    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (!rawRefresh) return null;

    const ts = now();
    const tokenHash = hashSha256(rawRefresh);
    const row = db
      .prepare("SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ?")
      .get(tokenHash);

    if (!row || row.revoked_at !== null || ts > row.expires_at) {
      return null;
    }

    const user = db
      .prepare("SELECT id, role, email, full_name, country, date_of_birth, status, created_at, email_verified_at FROM users WHERE id = ?")
      .get(row.user_id);

    if (!user || user.status !== "active") {
      return null;
    }

    // Rotate refresh token
    db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?").run(ts, row.id);
    issueSessionCookies(res, user);
    return user;
  }

  function requireAuth(req, res, next) {
    const user = authenticateRequest(req, res);
    if (!user) {
      return res.status(401).json({ ok: false, error: "Authentication required.", redirectTo: "/signin" });
    }
    req.user = user;
    return next();
  }

  function requireRole(role) {
    return (req, res, next) => {
      const user = authenticateRequest(req, res);
      if (!user) {
        return res.status(401).json({ ok: false, error: "Authentication required.", redirectTo: "/signin" });
      }
      if (user.role !== role) {
        const home = user.role === "creator" ? "/creator/dashboard" : "/viewer/home";
        return res.status(403).json({
          ok: false,
          error: "You do not have access to this page.",
          redirectTo: home,
        });
      }
      req.user = user;
      return next();
    };
  }

  return {
    issueSessionCookies,
    clearSessionCookies,
    revokeAllUserSessions,
    requireAuth,
    requireRole,
  };
}
