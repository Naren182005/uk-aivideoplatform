import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { issueCode } from "../services/otp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const targetEmail = process.argv[2];
if (!targetEmail) {
  console.error("Usage: npm run test:send-real -- you@example.com");
  process.exit(1);
}

const res = await issueCode(targetEmail, "signup");
if (!res.ok) {
  console.error("Failed:", res.error);
  process.exit(1);
}

console.log(`Real verification code emailed to ${targetEmail} from ${process.env.GMAIL_USER || "epiearnn@gmail.com"}.`);
