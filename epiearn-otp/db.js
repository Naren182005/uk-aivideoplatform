import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function openSqlite(dbPath) {
  try {
    const BetterSqlite3 = require("better-sqlite3");
    const db = new BetterSqlite3(dbPath);
    db.pragma("journal_mode = WAL");
    return db;
  } catch {
    // Fallback to Node.js built-in SQLite (e.g. Node 22.5+/26 without C++ build tools)
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(dbPath);
    if (dbPath !== ":memory:") {
      db.exec("PRAGMA journal_mode = WAL;");
    }
    db.transaction = (fn) => (...args) => {
      db.exec("BEGIN");
      try {
        const res = fn(...args);
        db.exec("COMMIT");
        return res;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    };
    return db;
  }
}

/**
 * Opens (or initializes) the SQLite database for OTP storage and rolling 24h send counts.
 */
export function createDb(dbPath = process.env.SQLITE_DB_PATH || path.join(__dirname, "epiearn-otp.db")) {
  const db = openSqlite(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS otp_codes (
      email       TEXT PRIMARY KEY,
      code_hash   TEXT NOT NULL,
      expires_at  INTEGER NOT NULL,
      attempts    INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_send_log (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      sent_at  INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_email_send_log_sent_at ON email_send_log (sent_at);
  `);

  return db;
}

const defaultDb = createDb();
export default defaultDb;
