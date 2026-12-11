import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import defaultDb from "./db.js";
import { createAuthRouter } from "./routes/auth.js";
import { csrfProtection } from "./middleware/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export const PENDING_ACCOUNT_TTL_MS = 24 * 60 * 60 * 1000;

export function cleanupExpiredPendingAccounts(db = defaultDb, nowMs = Date.now()) {
  const cutoff = nowMs - PENDING_ACCOUNT_TTL_MS;
  const info = db
    .prepare("DELETE FROM users WHERE status = 'pending_verification' AND created_at < ?")
    .run(cutoff);
  return info.changes;
}

export function createApp({ db = defaultDb, now = () => Date.now(), otpService, sessionManager } = {}) {
  const app = express();
  const allowedOrigin = process.env.ALLOWED_ORIGIN || "http://localhost:5173";

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origin === allowedOrigin) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "32kb" }));
  app.use(csrfProtection);

  app.use("/api", createAuthRouter({ db, now, otpService, sessionManager }));

  app.use((err, _req, res, _next) => {
    if (err?.message === "Origin not allowed by CORS") {
      return res.status(403).json({ ok: false, error: "CORS origin not allowed." });
    }
    console.error("[server] Unexpected error");
    return res.status(500).json({ ok: false, error: "Internal server error." });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  cleanupExpiredPendingAccounts();
  setInterval(() => cleanupExpiredPendingAccounts(), 60 * 60 * 1000).unref();

  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`EpiEarn Auth server listening on http://localhost:${port}`);
  });
}
