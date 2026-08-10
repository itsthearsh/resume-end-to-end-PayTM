import express, { type Request, type Response, Router } from "express";
import { z } from "zod";
import { config } from "./config";
import { sendSettlementWebhook } from "./webhook-sender";

// Amounts travel as Int paise everywhere. Dividing by 100 happens here and only
// here, to draw the page (rule 1).
function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}

// token and provider come off the query string and land in markup, so they are
// escaped rather than trusted.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const startSchema = z.object({
  token: z.string().min(1).max(200),
  amount: z.coerce.number().int().positive(), // paise
  provider: z.string().min(1).max(60).default("HDFC Bank"),
});

const confirmSchema = z.object({
  token: z.string().min(1).max(200),
  amount: z.coerce.number().int().positive(),
  action: z.enum(["pay", "cancel"]),
});

function renderNetbankingPage(token: string, amount: number, provider: string): string {
  const safeToken = escapeHtml(token);
  const safeProvider = escapeHtml(provider);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeProvider} — Netbanking</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; background: #f1f5f9; margin: 0;
           min-height: 100vh; display: grid; place-items: center; color: #0f172a; }
    .card { background: #fff; border-radius: 14px; padding: 32px; width: min(420px, 92vw);
            box-shadow: 0 10px 30px rgb(15 23 42 / 0.08); }
    .bank { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: #64748b; }
    .amount { font-size: 34px; font-weight: 700; margin: 6px 0 2px; }
    .token { font-size: 12px; color: #94a3b8; word-break: break-all; margin-bottom: 24px; }
    .dummy { background: #fef3c7; color: #92400e; font-size: 12px; padding: 8px 12px;
             border-radius: 8px; margin-bottom: 20px; }
    .row { display: flex; gap: 12px; }
    button { flex: 1; padding: 11px 16px; border-radius: 9px; font-size: 14px; font-weight: 600;
             cursor: pointer; border: 1px solid transparent; }
    .pay { background: #0f172a; color: #fff; }
    .cancel { background: #fff; color: #0f172a; border-color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="card">
    <div class="dummy">Dummy bank — no real money moves here.</div>
    <div class="bank">${safeProvider}</div>
    <div class="amount">${formatRupees(amount)}</div>
    <div class="token">Ref: ${safeToken}</div>
    <form method="POST" action="/netbanking/confirm">
      <input type="hidden" name="token" value="${safeToken}" />
      <input type="hidden" name="amount" value="${amount}" />
      <div class="row">
        <button class="cancel" type="submit" name="action" value="cancel">Cancel</button>
        <button class="pay" type="submit" name="action" value="pay">Pay</button>
      </div>
    </form>
  </div>
</body>
</html>`;
}

function redirectBack(res: Response, status: string, token: string) {
  // Built from configured origin + fixed path, never from user input.
  const target = new URL("/", config.USER_APP_URL);
  target.searchParams.set("onramp", status);
  target.searchParams.set("token", token);
  res.redirect(303, target.toString());
}

function handleStart(req: Request, res: Response) {
  const parsed = startSchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).send("<h1>Invalid payment request</h1>");
  }

  const { token, amount, provider } = parsed.data;
  res.type("html").send(renderNetbankingPage(token, amount, provider));
}

async function handleConfirm(req: Request, res: Response) {
  const parsed = confirmSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).send("<h1>Invalid confirmation</h1>");
  }

  const { token, amount, action } = parsed.data;

  if (action === "cancel") {
    // No webhook, so the wallet's transaction stays Processing. Nothing here can
    // mark it Failure — only a bank notification could, and none is sent.
    console.log(`[bank-server] user cancelled ${token}`);
    return redirectBack(res, "cancelled", token);
  }

  const delivered = await sendSettlementWebhook(token, amount);

  // The redirect only reports what happened. The balance was moved by the
  // webhook above, never by this response (rule 6).
  return redirectBack(res, delivered ? "success" : "pending", token);
}

export const netbankingRouter = Router();

netbankingRouter.get("/netbanking", handleStart);
netbankingRouter.post(
  "/netbanking/confirm",
  express.urlencoded({ extended: false }),
  handleConfirm
);
