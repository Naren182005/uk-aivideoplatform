import assert from "node:assert/strict";
import test from "node:test";
import { createDb } from "../db.js";
import { createApp } from "../server.js";
import { clearDebugCodes, createOtpService, DAILY_EMAIL_CAP, getDebugCode } from "../services/otp.js";

function startTestServer({ nowFn = () => Date.now(), mockMailer } = {}) {
  const db = createDb(":memory:");
  const sent = [];
  const sendEmail =
    mockMailer ||
    (async (payload) => {
      sent.push(payload);
    });
  const otpService = createOtpService({ db, now: nowFn, sendEmail });
  const app = createApp({ otpService });
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    db,
    sent,
    baseUrl,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test("send-code and verify-code succeed with right code and enforce single use", async () => {
  clearDebugCodes();
  const srv = startTestServer();
  try {
    const sendRes = await postJson(`${srv.baseUrl}/api/send-code`, { email: "  User@Example.COM " });
    assert.equal(sendRes.status, 200);
    assert.deepEqual(sendRes.data, { ok: true });
    assert.equal(srv.sent.length, 1);
    assert.equal(srv.sent[0].to, "user@example.com");

    const code = getDebugCode("user@example.com");
    assert.match(code, /^\d{6}$/);

    const verifyRes = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "USER@example.com", code });
    assert.equal(verifyRes.status, 200);
    assert.deepEqual(verifyRes.data, { ok: true });

    // Single-use: second verification must fail
    const replayRes = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "user@example.com", code });
    assert.equal(replayRes.status, 400);
    assert.equal(replayRes.data.ok, false);
  } finally {
    await srv.close();
  }
});

test("verify-code rejects wrong code and invalidates after 5 wrong attempts", async () => {
  clearDebugCodes();
  const srv = startTestServer();
  try {
    await postJson(`${srv.baseUrl}/api/send-code`, { email: "attempts@example.com" });
    const rightCode = getDebugCode("attempts@example.com");
    const wrongCode = rightCode === "000000" ? "111111" : "000000";

    for (let i = 1; i <= 4; i++) {
      const res = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "attempts@example.com", code: wrongCode });
      assert.equal(res.status, 400);
      assert.match(res.data.error, /attempt\(s\) remaining/);
    }

    // 5th wrong attempt invalidates the code
    const fifth = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "attempts@example.com", code: wrongCode });
    assert.equal(fifth.status, 400);
    assert.match(fifth.data.error, /Too many wrong attempts/);

    // Even the right code must now be rejected
    const afterLock = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "attempts@example.com", code: rightCode });
    assert.equal(afterLock.status, 400);
    assert.equal(afterLock.data.ok, false);
  } finally {
    await srv.close();
  }
});

test("verify-code rejects expired code after 5 minutes", async () => {
  clearDebugCodes();
  let clock = 1_700_000_000_000;
  const srv = startTestServer({ nowFn: () => clock });
  try {
    await postJson(`${srv.baseUrl}/api/send-code`, { email: "expiry@example.com" });
    const code = getDebugCode("expiry@example.com");

    // Advance 5 minutes + 1 second
    clock += 5 * 60 * 1000 + 1000;

    const res = await postJson(`${srv.baseUrl}/api/verify-code`, { email: "expiry@example.com", code });
    assert.equal(res.status, 400);
    assert.match(res.data.error, /expired/i);
  } finally {
    await srv.close();
  }
});

test("send-code enforces 60s per-email cooldown and 5/hour IP rate limit", async () => {
  clearDebugCodes();
  let clock = 1_700_000_000_000;
  const srv = startTestServer({ nowFn: () => clock });
  try {
    // 1st request succeeds
    const r1 = await postJson(`${srv.baseUrl}/api/send-code`, { email: "cooldown@example.com" });
    assert.equal(r1.status, 200);

    // Immediate repeat for same email hits 60s cooldown (429)
    const rCooldown = await postJson(`${srv.baseUrl}/api/send-code`, { email: "cooldown@example.com" });
    assert.equal(rCooldown.status, 429);

    // 3 more distinct emails (total 5 requests from this IP including rCooldown)
    for (let i = 1; i <= 3; i++) {
      const r = await postJson(`${srv.baseUrl}/api/send-code`, { email: `user${i}@example.com` });
      assert.equal(r.status, 200);
    }

    // 6th request from same IP within 1 hour hits IP rate limit (429)
    const rIpLimit = await postJson(`${srv.baseUrl}/api/send-code`, { email: "user4@example.com" });
    assert.equal(rIpLimit.status, 429);
    assert.match(rIpLimit.data.error, /Too many verification requests/);
  } finally {
    await srv.close();
  }
});

test("send-code enforces rolling 450/day Gmail cap", async () => {
  clearDebugCodes();
  const clock = 1_700_000_000_000;
  const srv = startTestServer({ nowFn: () => clock });
  try {
    const insert = srv.db.prepare("INSERT INTO email_send_log (sent_at) VALUES (?)");
    const tx = srv.db.transaction(() => {
      for (let i = 0; i < DAILY_EMAIL_CAP; i++) insert.run(clock - 1000);
    });
    tx();

    const res = await postJson(`${srv.baseUrl}/api/send-code`, { email: "capped@example.com" });
    assert.equal(res.status, 429);
    assert.match(res.data.error, /Daily email limit reached/);
  } finally {
    await srv.close();
  }
});

test("getDebugCode is disabled when NODE_ENV=production", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    assert.throws(() => getDebugCode("user@example.com"), /disabled in production/i);
  } finally {
    process.env.NODE_ENV = prev;
  }
});
