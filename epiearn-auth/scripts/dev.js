import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const server = spawn("npm", ["run", "dev"], { cwd: path.join(root, "server"), stdio: "inherit", shell: true });
const client = spawn("npm", ["run", "dev"], { cwd: path.join(root, "client"), stdio: "inherit", shell: true });

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
