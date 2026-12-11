import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { createAuthRouter } from "./routes/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ otpService } = {}) {
  const app = express();
  const allowedOrigin = process.env.ALLOWED_ORIGIN || "http://localhost:3000";

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (same-origin / curl / server-to-server) or exact ALLOWED_ORIGIN
        if (!origin || origin === allowedOrigin) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
    })
  );
  app.use(express.json({ limit: "16kb" }));
  app.use(express.static(path.join(__dirname, "public")));

  app.use("/api", otpService ? createAuthRouter(otpService) : createAuthRouter());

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
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`EpiEarn OTP service listening on http://localhost:${port}`);
  });
}
