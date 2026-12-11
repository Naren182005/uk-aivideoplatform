// Local stand-in for bKash Tokenized Checkout, for testing APP_MODE=prod
// without merchant credentials. NOT used in production.
//
//   node scripts/mock-bkash.mjs            (listens on :4010)
//   BKASH_BASE_URL=http://localhost:4010  BKASH_APP_KEY=k BKASH_APP_SECRET=s
//   BKASH_USERNAME=u BKASH_PASSWORD=p  APP_MODE=prod NEXT_PUBLIC_APP_MODE=prod  npm run dev
//
// The hosted "bKash page" has Approve / Cancel / Fail buttons that redirect to
// the merchant callbackURL exactly like bKash does.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const PORT = Number(process.env.MOCK_BKASH_PORT ?? 4010);
const payments = new Map(); // paymentID → state

const json = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => resolve(d ? JSON.parse(d) : {}));
  });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname.replace(/^\/v1\.2\.0-beta/, "");
  console.log(req.method, p);

  if (req.method === "POST" && p === "/tokenized/checkout/token/grant") {
    if (!req.headers.username || !req.headers.password) return json(res, 401, { statusMessage: "Unauthorized" });
    return json(res, 200, { statusCode: "0000", id_token: `tok_${randomBytes(8).toString("hex")}`, expires_in: 3600, token_type: "Bearer" });
  }

  if (req.method === "POST" && p.startsWith("/tokenized/checkout/")) {
    if (!req.headers.authorization || !req.headers["x-app-key"]) return json(res, 401, { statusMessage: "Unauthorized" });
    const body = await readBody(req);
    const op = p.slice("/tokenized/checkout/".length);

    if (op === "create") {
      const paymentID = `TR00${randomBytes(6).toString("hex").toUpperCase()}`;
      payments.set(paymentID, { ...body, paymentID, transactionStatus: "Initiated" });
      return json(res, 200, {
        statusCode: "0000", statusMessage: "Successful", paymentID,
        bkashURL: `http://localhost:${PORT}/pay/${paymentID}`, amount: body.amount, currency: "BDT", transactionStatus: "Initiated",
      });
    }
    const pay = payments.get(body.paymentID);
    if (!pay) return json(res, 200, { statusCode: "2056", statusMessage: "Invalid Payment ID" });

    if (op === "execute") {
      if (pay.transactionStatus === "Approved") {
        pay.transactionStatus = "Completed";
        pay.trxID = `MCK${randomBytes(4).toString("hex").toUpperCase()}`;
        pay.customerMsisdn = "01770618575";
      }
      if (pay.transactionStatus !== "Completed") return json(res, 200, { statusCode: "2062", statusMessage: "The payment has already been completed/failed" });
      return json(res, 200, { statusCode: "0000", statusMessage: "Successful", ...pay });
    }
    if (op === "payment/status") {
      return json(res, 200, { statusCode: "0000", statusMessage: "Successful", ...pay, transactionStatus: pay.transactionStatus === "Approved" ? "Initiated" : pay.transactionStatus });
    }
    return json(res, 404, { statusMessage: "unknown op" });
  }

  // Hosted payment page (what the user sees on bKash).
  const m = p.match(/^\/pay\/([A-Z0-9]+)(?:\/(approve|cancel|fail))?$/);
  if (req.method === "GET" && m) {
    const pay = payments.get(m[1]);
    if (!pay) return json(res, 404, { error: "unknown payment" });
    if (m[2]) {
      const status = m[2] === "approve" ? "success" : m[2] === "cancel" ? "cancel" : "failure";
      pay.transactionStatus = m[2] === "approve" ? "Approved" : m[2] === "cancel" ? "Cancelled" : "Failed";
      res.writeHead(302, { Location: `${pay.callbackURL}?paymentID=${pay.paymentID}&status=${status}&signature=mock` });
      return res.end();
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><title>Mock bKash</title><body style="font-family:sans-serif;background:#e2136e;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="background:#fff;color:#222;padding:32px;border-radius:16px;min-width:320px;text-align:center">
<p style="color:#e2136e;font-weight:bold;margin:0">MOCK bKash (local test)</p>
<h1 style="margin:8px 0">৳${pay.amount}</h1><p>Invoice ${pay.merchantInvoiceNumber}</p>
<p><a id="approve" href="/pay/${pay.paymentID}/approve" style="display:block;background:#e2136e;color:#fff;padding:12px;border-radius:8px;text-decoration:none;margin:8px 0">Approve</a>
<a id="cancel" href="/pay/${pay.paymentID}/cancel" style="display:block;padding:12px;color:#222">Cancel</a>
<a id="fail" href="/pay/${pay.paymentID}/fail" style="display:block;padding:12px;color:#999">Fail</a></p></div></body>`);
  }
  json(res, 404, { error: "not found" });
}).listen(PORT, () => console.log(`mock bKash on http://localhost:${PORT}`));
