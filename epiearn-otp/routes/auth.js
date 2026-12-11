import { Router } from "express";
import rateLimit from "express-rate-limit";
import { sendCode as defaultSendCode, verifyCode as defaultVerifyCode } from "../services/otp.js";

export function createAuthRouter({ sendCode = defaultSendCode, verifyCode = defaultVerifyCode } = {}) {
  const router = Router();

  const ipSendLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error: "Too many verification requests from this IP. Please try again in an hour.",
      });
    },
  });

  router.post("/send-code", ipSendLimiter, async (req, res) => {
    const result = await sendCode(req.body?.email);
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true });
  });

  router.post("/verify-code", (req, res) => {
    const result = verifyCode(req.body?.email, req.body?.code);
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true });
  });

  return router;
}

export default createAuthRouter();
