import crypto from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import defaultDb from "../db.js";
import { createOtpService } from "../services/otp.js";
import { createSessionManager, ensureCsrfCookie } from "../middleware/auth.js";

const BCRYPT_COST = 12;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const MAX_SIGNIN_FAILS = 5;

function calculateAge(dobStr, nowMs) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr);
  if (!match) return -1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (dob.getUTCFullYear() !== year || dob.getUTCMonth() !== month - 1 || dob.getUTCDate() !== day) {
    return -1;
  }
  const today = new Date(nowMs);
  let age = today.getUTCFullYear() - year;
  const mDiff = today.getUTCMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getUTCDate() < day)) {
    age--;
  }
  return age;
}

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password is too long.")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must contain at least one letter and one number.");

const baseSignupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: passwordSchema,
  confirmPassword: z.string(),
  country: z.string().trim().min(2, "Select your country.").max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth (YYYY-MM-DD)."),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the terms." }) }),
});

const viewerSignupSchema = baseSignupSchema
  .extend({
    interests: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const creatorSignupSchema = baseSignupSchema
  .extend({
    creatorName: z.string().trim().min(2, "Creator/channel name must be at least 2 characters.").max(60),
    category: z.string().trim().min(2, "Select a content category.").max(60),
    bio: z.string().trim().min(1, "Short bio is required.").max(300, "Bio must be 300 characters or fewer."),
    socialLink: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === "" ? undefined : v))
      .refine((v) => !v || /^https?:\/\/.+/i.test(v), "Social link must be a valid URL starting with http:// or https://"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const verifyEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

const emailOnlySchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

const signinSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email or password."),
  password: z.string().min(1, "Invalid email or password."),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  newPassword: passwordSchema,
});

export function createAuthRouter({ db = defaultDb, now = () => Date.now(), otpService, sessionManager } = {}) {
  const otp = otpService || createOtpService({ db, now });
  const sessions = sessionManager || createSessionManager({ db, now });
  const router = Router();

  const codeSendLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ ok: false, error: "Too many code requests from this IP. Please try again in an hour." });
    },
  });

  const signinLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ ok: false, error: "Too many sign-in attempts. Please try again in 15 minutes." });
    },
  });

  router.get("/csrf", (req, res) => {
    const token = ensureCsrfCookie(req, res);
    res.json({ ok: true, csrfToken: token });
  });

  async function handleSignup(req, res, role) {
    const schema = role === "creator" ? creatorSignupSchema : viewerSignupSchema;
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "Invalid input." });
    }

    const d = parsed.data;
    const ts = now();
    const minAge = role === "creator" ? 18 : 13;
    const age = calculateAge(d.dateOfBirth, ts);
    if (age < minAge) {
      return res.status(400).json({
        ok: false,
        error: `You must be at least ${minAge} years old to sign up as a ${role}.`,
      });
    }

    const existingEmail = db.prepare("SELECT id FROM users WHERE email = ?").get(d.email);
    if (existingEmail) {
      return res.status(409).json({ ok: false, error: "An account with this email already exists." });
    }

    if (role === "creator") {
      const existingCreator = db
        .prepare("SELECT user_id FROM creator_profiles WHERE creator_name_norm = ?")
        .get(d.creatorName.toLowerCase());
      if (existingCreator) {
        return res.status(409).json({ ok: false, error: "This creator/channel name is already taken." });
      }
    }

    const passwordHash = await bcrypt.hash(d.password, BCRYPT_COST);
    const userId = crypto.randomUUID();

    const createTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, role, email, password_hash, full_name, country, date_of_birth, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_verification', ?)`
      ).run(userId, role, d.email, passwordHash, d.fullName, d.country, d.dateOfBirth, ts);

      if (role === "viewer") {
        db.prepare("INSERT INTO viewer_profiles (user_id, interests) VALUES (?, ?)").run(
          userId,
          JSON.stringify(d.interests)
        );
      } else {
        db.prepare(
          "INSERT INTO creator_profiles (user_id, creator_name, creator_name_norm, category, bio, social_link) VALUES (?, ?, ?, ?, ?, ?)"
        ).run(userId, d.creatorName, d.creatorName.toLowerCase(), d.category, d.bio, d.socialLink ?? null);
      }
    });
    createTx();

    const mailRes = await otp.issueCode(d.email, "signup");
    if (!mailRes.ok) {
      // Clean up pending user if email failed to send so they can retry cleanly
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
      return res.status(mailRes.status).json({ ok: false, error: mailRes.error });
    }

    return res.status(201).json({ ok: true, email: d.email, role });
  }

  router.post("/auth/signup/viewer", codeSendLimiter, (req, res) => handleSignup(req, res, "viewer"));
  router.post("/auth/signup/creator", codeSendLimiter, (req, res) => handleSignup(req, res, "creator"));

  router.post("/auth/send-code", codeSendLimiter, async (req, res) => {
    const parsed = emailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "Invalid email." });
    }
    const user = db.prepare("SELECT status FROM users WHERE email = ?").get(parsed.data.email);
    if (!user || user.status !== "pending_verification") {
      return res.status(400).json({ ok: false, error: "Account is not pending verification." });
    }
    const mailRes = await otp.issueCode(parsed.data.email, "signup");
    if (!mailRes.ok) {
      return res.status(mailRes.status).json({ ok: false, error: mailRes.error });
    }
    return res.json({ ok: true });
  });

  router.post("/auth/verify-email", (req, res) => {
    const parsed = verifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "Invalid input." });
    }
    const { email, code } = parsed.data;
    const user = db.prepare("SELECT id, role, email, full_name, status FROM users WHERE email = ?").get(email);
    if (!user) {
      return res.status(400).json({ ok: false, error: "No pending account found for this email." });
    }

    const vRes = otp.verifyCode(email, code, "signup");
    if (!vRes.ok) {
      return res.status(vRes.status).json({ ok: false, error: vRes.error });
    }

    const ts = now();
    db.prepare("UPDATE users SET status = 'active', email_verified_at = ? WHERE id = ?").run(ts, user.id);
    sessions.issueSessionCookies(res, user);

    const redirectTo = user.role === "creator" ? "/creator/dashboard" : "/viewer/home";
    return res.json({ ok: true, role: user.role, redirectTo });
  });

  router.post("/auth/signin", signinLimiter, async (req, res) => {
    const parsed = signinSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(401).json({ ok: false, error: "Invalid email or password." });
    }
    const { email, password } = parsed.data;
    const ts = now();

    const user = db
      .prepare("SELECT id, role, email, password_hash, full_name, status, failed_attempts, locked_until FROM users WHERE email = ?")
      .get(email);

    if (!user) {
      return res.status(401).json({ ok: false, error: "Invalid email or password." });
    }

    if (user.locked_until && ts < user.locked_until) {
      const mins = Math.ceil((user.locked_until - ts) / 60_000);
      return res.status(423).json({
        ok: false,
        error: `Too many failed sign-in attempts. Try again in ${mins} minute(s).`,
      });
    }

    const passwordOk = await bcrypt.compare(password, user.password_hash);
    if (!passwordOk) {
      const nextFails = (user.locked_until && ts >= user.locked_until ? 0 : user.failed_attempts) + 1;
      if (nextFails >= MAX_SIGNIN_FAILS) {
        db.prepare("UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?").run(
          nextFails,
          ts + LOCK_DURATION_MS,
          user.id
        );
        return res.status(423).json({
          ok: false,
          error: "Too many failed sign-in attempts. Account locked for 15 minutes.",
        });
      }
      db.prepare("UPDATE users SET failed_attempts = ?, locked_until = NULL WHERE id = ?").run(nextFails, user.id);
      return res.status(401).json({ ok: false, error: "Invalid email or password." });
    }

    // Reset failed attempts on valid password
    db.prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?").run(user.id);

    if (user.status === "suspended") {
      return res.status(403).json({ ok: false, error: "This account has been suspended." });
    }

    if (user.status === "pending_verification") {
      await otp.issueCode(email, "signup");
      return res.status(403).json({
        ok: false,
        pendingVerification: true,
        email,
        redirectTo: "/verify-email",
        error: "Please verify your email first. We sent a new verification code.",
      });
    }

    sessions.issueSessionCookies(res, user);
    const redirectTo = user.role === "creator" ? "/creator/dashboard" : "/viewer/home";
    return res.json({ ok: true, role: user.role, redirectTo });
  });

  router.post("/auth/forgot-password", codeSendLimiter, async (req, res) => {
    const parsed = emailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "Invalid email." });
    }
    const email = parsed.data.email;
    const user = db.prepare("SELECT id, status FROM users WHERE email = ?").get(email);
    if (user && user.status === "active") {
      const mailRes = await otp.issueCode(email, "reset");
      if (!mailRes.ok && mailRes.status === 429) {
        return res.status(429).json({ ok: false, error: mailRes.error });
      }
    }
    return res.json({
      ok: true,
      message: "If an active account exists for that email, we sent a 6-digit password reset code.",
    });
  });

  router.post("/auth/reset-password", async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "Invalid input." });
    }
    const { email, code, newPassword } = parsed.data;
    const user = db.prepare("SELECT id, status FROM users WHERE email = ?").get(email);
    if (!user || user.status !== "active") {
      return res.status(400).json({ ok: false, error: "Invalid or expired reset code." });
    }

    const vRes = otp.verifyCode(email, code, "reset");
    if (!vRes.ok) {
      return res.status(vRes.status).json({ ok: false, error: vRes.error });
    }

    const nextHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    db.prepare("UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?").run(
      nextHash,
      user.id
    );
    sessions.revokeAllUserSessions(user.id);
    sessions.clearSessionCookies(req, res);

    return res.json({ ok: true, message: "Password updated. Please sign in with your new password." });
  });

  router.post("/auth/signout", (req, res) => {
    sessions.clearSessionCookies(req, res);
    return res.json({ ok: true });
  });

  router.get("/auth/me", sessions.requireAuth, (req, res) => {
    const u = req.user;
    let profile = null;
    if (u.role === "viewer") {
      const vp = db.prepare("SELECT interests FROM viewer_profiles WHERE user_id = ?").get(u.id);
      profile = { interests: vp ? JSON.parse(vp.interests) : [] };
    } else {
      const cp = db
        .prepare("SELECT creator_name, category, bio, social_link FROM creator_profiles WHERE user_id = ?")
        .get(u.id);
      profile = cp
        ? { creatorName: cp.creator_name, category: cp.category, bio: cp.bio, socialLink: cp.social_link }
        : null;
    }
    res.json({
      ok: true,
      user: {
        id: u.id,
        role: u.role,
        email: u.email,
        fullName: u.full_name,
        country: u.country,
        status: u.status,
        profile,
      },
    });
  });

  router.get("/viewer/home", sessions.requireRole("viewer"), (req, res) => {
    res.json({ ok: true, role: "viewer", message: `Welcome to EpiEarn Viewer Home, ${req.user.full_name}!` });
  });

  router.get("/creator/dashboard", sessions.requireRole("creator"), (req, res) => {
    const cp = db.prepare("SELECT creator_name, category FROM creator_profiles WHERE user_id = ?").get(req.user.id);
    res.json({
      ok: true,
      role: "creator",
      creatorName: cp?.creator_name ?? req.user.full_name,
      category: cp?.category ?? null,
      message: `Welcome to EpiEarn Creator Dashboard, ${cp?.creator_name ?? req.user.full_name}!`,
    });
  });

  return router;
}
