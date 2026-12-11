import "dotenv/config";
import { sendCode } from "../services/otp.js";

const targetEmail = process.argv[2];

if (!targetEmail) {
  console.error("Usage: npm run test:send-real -- you@example.com");
  process.exit(1);
}

const result = await sendCode(targetEmail);
if (!result.ok) {
  console.error("Failed:", result.error);
  process.exit(1);
}

console.log(`Real verification code emailed to ${targetEmail} from ${process.env.GMAIL_USER || "epiearnn@gmail.com"}.`);
