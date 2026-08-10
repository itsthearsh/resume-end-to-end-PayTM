import express, { type Request, type Response, Router } from "express";
import { z } from "zod";
import { config } from "./config";
import { sign, SIGNATURE_HEADER, verifySignature } from "./signature";

const payoutSchema = z.object({
  token: z.string().min(1),
  amount: z.number().int().positive(), // paise
  bankAccount: z.string().min(1),
});

// Test hook so the failure path is reachable without breaking anything: an
// account number starting with FAIL is rejected by the dummy bank.
function bankAcceptsPayout(bankAccount: string): boolean {
  return !/^fail/i.test(bankAccount);
}

async function notifyWallet(token: string, status: "Success" | "Failure"): Promise<void> {
  const body = JSON.stringify({ token, status });
  const signature = sign(body, config.BANK_WEBHOOK_SECRET);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(config.OFFRAMP_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", [SIGNATURE_HEADER]: signature },
        body,
      });

      if (res.ok) {
        console.log(`[bank-server] payout result delivered for ${token} (${status})`);
        return;
      }

      if (res.status >= 400 && res.status < 500) {
        console.error(`[bank-server] payout result rejected for ${token}: ${res.status}`);
        return;
      }
    } catch (err) {
      console.warn(`[bank-server] payout notification attempt ${attempt} failed`, err);
    }

    await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }

  // The wallet keeps the transaction Processing and the funds locked, which is
  // the correct resting state for an unconfirmed payout.
  console.error(`[bank-server] payout result undelivered for ${token}`);
}

async function handlePayout(req: Request, res: Response) {
  const raw = req.body;

  if (!Buffer.isBuffer(raw)) {
    return res.status(400).json({ message: "Expected an application/json body" });
  }

  // A payout instruction moves real money out; verify before parsing.
  if (!verifySignature(raw, req.header(SIGNATURE_HEADER), config.BANK_WEBHOOK_SECRET)) {
    return res.status(403).json({ message: "Invalid signature" });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ message: "Malformed JSON" });
  }

  const parsed = payoutSchema.safeParse(json);
  if (!parsed.success) {
    return res.status(400).json({ message: "Invalid payload", issues: parsed.error.flatten() });
  }

  const { token, amount, bankAccount } = parsed.data;
  const accepted = bankAcceptsPayout(bankAccount);

  console.log(
    `[bank-server] payout ${token} for ${amount} paise to ${bankAccount}: ${
      accepted ? "accepted" : "rejected"
    }`
  );

  // Acknowledge the instruction, then report the outcome out of band. The
  // sweeper never learns the result from this response — only the signed
  // webhook settles anything.
  res.status(202).json({ message: "Accepted" });

  void notifyWallet(token, accepted ? "Success" : "Failure");
}

export const payoutRouter = Router();

payoutRouter.post("/payout", express.raw({ type: "application/json" }), handlePayout);
