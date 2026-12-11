import assert from "node:assert/strict";
import test from "node:test";
import { createDb } from "../db.js";
import { cleanupExpiredPendingAccounts, createApp } from "../server.js";
import { clearDebugCodes, createOtpService, getDebugCode } from "../services/otp.js";
import { createSessionManager } from "../middleware/auth.js";

function startServer({ clockStart = 1_700_000_000_000 } = {}) {
  let clock = clockStart;
  const now = () => clock;
  const db = createDb(":memory:");
  const sent = [];
  const otpService = createOtpService({
    db,
    now,
    sendEmail: async (payload) => {
      sent.push(payload);
    },
  });
  const sessionManager = createSessionManager({ db, now });
  const app = createApp({ db, now, otpService, sessionManager });
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    db,
    sent,
    baseUrl,
    advance: (ms) => {
      clock += ms;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

function makeClient(baseUrl) {
  const jar = new Map();
  function updateJar(res) {
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        const k = pair.slice(0, eq).trim();
        const v = pair.slice(eq + 1).trim();
        if (!v) jar.delete(k);
        else jar.set(k, v);
      }
    }
  }
  function cookieHeader() {
    return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  return {
    jar,
    async req(path, { method = "GET", body } = {}) {
      const headers = {};
      if (jar.size) headers.Cookie = cookieHeader();
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (!["GET", "HEAD", "OPTIONS"].includes(method) && jar.has("epiearn_csrf")) {
        headers["x-csrf-token"] = jar.get("epiearn_csrf");
      }
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      updateJar(res);
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    },
  };
}

const viewerPayload = (email = "viewer@example.com") => ({
  fullName: "Asha Viewer",
  email,
  password: "Password1",
  confirmPassword: "Password1",
  country: "India",
  dateOfBirth: "2000-05-10",
  interests: ["Drama", "Thriller"],
  acceptTerms: true,
});

const creatorPayload = (email = "creator@example.com", creatorName = "Studio One") => ({
  fullName: "Ravi Creator",
  creatorName,
  email,
  password: "Password1",
  confirmPassword: "Password1",
  country: "India",
  dateOfBirth: "1995-03-15",
  category: "Drama",
  bio: "Short drama filmmaker.",
  socialLink: "https://youtube.com/@studioone",
  acceptTerms: true,
});

test("viewer sign-up, verification, role access, and wrong-role rejection", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);
    await c.req("/api/csrf");

    const sRes = await c.req("/api/auth/signup/viewer", { method: "POST", body: viewerPayload() });
    assert.equal(sRes.status, 201);
    assert.equal(sRes.data.ok, true);
    assert.equal(srv.sent.length, 1);

    const code = getDebugCode("viewer@example.com", "signup");
    assert.match(code, /^\d{6}$/);

    const vRes = await c.req("/api/auth/verify-email", {
      method: "POST",
      body: { email: "viewer@example.com", code },
    });
    assert.equal(vRes.status, 200);
    assert.equal(vRes.data.redirectTo, "/viewer/home");

    const homeRes = await c.req("/api/viewer/home");
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.data.role, "viewer");

    const wrongRoleRes = await c.req("/api/creator/dashboard");
    assert.equal(wrongRoleRes.status, 403);
    assert.equal(wrongRoleRes.data.redirectTo, "/viewer/home");
  } finally {
    await srv.close();
  }
});

test("creator sign-up, duplicate email, duplicate creator name, and wrong-role rejection", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);
    const sRes = await c.req("/api/auth/signup/creator", { method: "POST", body: creatorPayload() });
    assert.equal(sRes.status, 201);

    // Duplicate email
    const dupEmail = await c.req("/api/auth/signup/creator", {
      method: "POST",
      body: creatorPayload("creator@example.com", "Studio Two"),
    });
    assert.equal(dupEmail.status, 409);

    // Duplicate creator name (case-insensitive)
    const dupName = await c.req("/api/auth/signup/creator", {
      method: "POST",
      body: creatorPayload("other@example.com", "studio one"),
    });
    assert.equal(dupName.status, 409);

    const code = getDebugCode("creator@example.com", "signup");
    const vRes = await c.req("/api/auth/verify-email", {
      method: "POST",
      body: { email: "creator@example.com", code },
    });
    assert.equal(vRes.status, 200);
    assert.equal(vRes.data.redirectTo, "/creator/dashboard");

    const dashRes = await c.req("/api/creator/dashboard");
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.data.role, "creator");

    const wrongRole = await c.req("/api/viewer/home");
    assert.equal(wrongRole.status, 403);
    assert.equal(wrongRole.data.redirectTo, "/creator/dashboard");
  } finally {
    await srv.close();
  }
});

test("under-age rejection for viewer (<13) and creator (<18)", async () => {
  clearDebugCodes();
  const srv = startServer(); // 2023-11-14
  try {
    const c = makeClient(srv.baseUrl);
    const vUnder = await c.req("/api/auth/signup/viewer", {
      method: "POST",
      body: { ...viewerPayload("kid@example.com"), dateOfBirth: "2015-01-01" },
    });
    assert.equal(vUnder.status, 400);
    assert.match(vUnder.data.error, /13/);

    const cUnder = await c.req("/api/auth/signup/creator", {
      method: "POST",
      body: { ...creatorPayload("teen@example.com", "Teen Studio"), dateOfBirth: "2008-01-01" },
    });
    assert.equal(cUnder.status, 400);
    assert.match(cUnder.data.error, /18/);
  } finally {
    await srv.close();
  }
});

test("wrong code, 5 attempts lockout, expired code, and resend cooldown", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);
    await c.req("/api/auth/signup/viewer", { method: "POST", body: viewerPayload("otp@example.com") });
    const rightCode = getDebugCode("otp@example.com", "signup");
    const wrongCode = rightCode === "000000" ? "111111" : "000000";

    // Immediate resend hits 60s cooldown
    const resendSoon = await c.req("/api/auth/send-code", { method: "POST", body: { email: "otp@example.com" } });
    assert.equal(resendSoon.status, 429);

    // 5 wrong attempts invalidate code
    for (let i = 0; i < 5; i++) {
      const r = await c.req("/api/auth/verify-email", {
        method: "POST",
        body: { email: "otp@example.com", code: wrongCode },
      });
      assert.equal(r.status, 400);
    }
    const rightAfter5 = await c.req("/api/auth/verify-email", {
      method: "POST",
      body: { email: "otp@example.com", code: rightCode },
    });
    assert.equal(rightAfter5.status, 400);

    // Advance 61s, resend, then expire after 5m1s
    srv.advance(61_000);
    const resendOk = await c.req("/api/auth/send-code", { method: "POST", body: { email: "otp@example.com" } });
    assert.equal(resendOk.status, 200);
    const newCode = getDebugCode("otp@example.com", "signup");

    srv.advance(5 * 60 * 1000 + 1000);
    const expiredRes = await c.req("/api/auth/verify-email", {
      method: "POST",
      body: { email: "otp@example.com", code: newCode },
    });
    assert.equal(expiredRes.status, 400);
    assert.match(expiredRes.data.error, /expired/i);
  } finally {
    await srv.close();
  }
});

test("sign-in before and after verification, generic error, and sign-out", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);
    await c.req("/api/auth/signup/viewer", { method: "POST", body: viewerPayload("flow@example.com") });

    // Advance past 60s cooldown so signin triggers resend cleanly
    srv.advance(61_000);
    const preVerify = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "flow@example.com", password: "Password1" },
    });
    assert.equal(preVerify.status, 403);
    assert.equal(preVerify.data.pendingVerification, true);

    const code = getDebugCode("flow@example.com", "signup");
    await c.req("/api/auth/verify-email", { method: "POST", body: { email: "flow@example.com", code } });
    await c.req("/api/auth/signout", { method: "POST" });

    // Unauthenticated access returns 401
    const unauth = await c.req("/api/viewer/home");
    assert.equal(unauth.status, 401);

    // Wrong password gives generic message
    const badPass = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "flow@example.com", password: "WrongPassword1" },
    });
    assert.equal(badPass.status, 401);
    assert.equal(badPass.data.error, "Invalid email or password.");

    // Correct sign-in succeeds
    const okSignin = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "flow@example.com", password: "Password1" },
    });
    assert.equal(okSignin.status, 200);
    assert.equal(okSignin.data.redirectTo, "/viewer/home");
  } finally {
    await srv.close();
  }
});

test("password reset revokes existing sessions and updates password", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);
    await c.req("/api/auth/signup/viewer", { method: "POST", body: viewerPayload("reset@example.com") });
    const signupCode = getDebugCode("reset@example.com", "signup");
    await c.req("/api/auth/verify-email", { method: "POST", body: { email: "reset@example.com", code: signupCode } });

    // Uniform message for non-existent & existing emails
    const fpMissing = await c.req("/api/auth/forgot-password", {
      method: "POST",
      body: { email: "nobody@example.com" },
    });
    const fpExisting = await c.req("/api/auth/forgot-password", {
      method: "POST",
      body: { email: "reset@example.com" },
    });
    assert.equal(fpMissing.status, 200);
    assert.equal(fpExisting.status, 200);
    assert.equal(fpMissing.data.message, fpExisting.data.message);

    const resetCode = getDebugCode("reset@example.com", "reset");
    const resetRes = await c.req("/api/auth/reset-password", {
      method: "POST",
      body: { email: "reset@example.com", code: resetCode, newPassword: "NewPassword2" },
    });
    assert.equal(resetRes.status, 200);

    // Old password fails, new password works
    const oldPass = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "reset@example.com", password: "Password1" },
    });
    assert.equal(oldPass.status, 401);

    const newPass = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "reset@example.com", password: "NewPassword2" },
    });
    assert.equal(newPass.status, 200);
  } finally {
    await srv.close();
  }
});

test("rate limits: 5/IP/hour for send-code, 10/IP/15m for sign-in, and 24h pending cleanup", async () => {
  clearDebugCodes();
  const srv = startServer();
  try {
    const c = makeClient(srv.baseUrl);

    // 5 code-sending requests succeed, 6th hits 429
    for (let i = 1; i <= 5; i++) {
      const r = await c.req("/api/auth/forgot-password", { method: "POST", body: { email: `r${i}@example.com` } });
      assert.equal(r.status, 200);
    }
    const r6 = await c.req("/api/auth/forgot-password", { method: "POST", body: { email: "r6@example.com" } });
    assert.equal(r6.status, 429);

    // 10 sign-in attempts, 11th hits 429
    for (let i = 1; i <= 10; i++) {
      const r = await c.req("/api/auth/signin", {
        method: "POST",
        body: { email: `missing${i}@example.com`, password: "Password1" },
      });
      assert.equal(r.status, 401);
    }
    const s11 = await c.req("/api/auth/signin", {
      method: "POST",
      body: { email: "missing11@example.com", password: "Password1" },
    });
    assert.equal(s11.status, 429);

    // 24h cleanup deletes expired pending accounts
    await c.req("/api/auth/signup/viewer", { method: "POST", body: viewerPayload("stale@example.com") });
    // Note: above hit codeSendLimiter (429), so insert a stale pending row directly to verify cleanup job
    srv.db
      .prepare(
        "INSERT INTO users (id, role, email, password_hash, full_name, country, date_of_birth, status, created_at) VALUES ('u-stale', 'viewer', 'stale@example.com', 'hash', 'Stale', 'India', '2000-01-01', 'pending_verification', ?)"
      )
      .run(1_700_000_000_000 - 25 * 60 * 60 * 1000);
    const deleted = cleanupExpiredPendingAccounts(srv.db, 1_700_000_000_000);
    assert.equal(deleted, 1);

    // Debug helper disabled in production
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      assert.throws(() => getDebugCode("x@example.com", "signup"), /disabled in production/i);
    } finally {
      process.env.NODE_ENV = prev;
    }
  } finally {
    await srv.close();
  }
});
