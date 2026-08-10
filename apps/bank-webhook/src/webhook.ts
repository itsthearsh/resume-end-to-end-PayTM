import express, { type Request, type Response, Router } from "express";
import { db, Status } from "@repo/db";
import { z } from "zod";
import { config } from "./config";
import { SIGNATURE_HEADER, verifySignature } from "./signature";

// The bank tells us WHICH on-ramp settled and for how much. It does not get to
// tell us WHO to credit — that comes from the OnRampTransaction row the user-app
// created when the transfer was initiated (rule 8: never trust a client-supplied
// userId, and the bank is a client here too).
const payloadSchema = z.object({
  token: z.string().min(1),
  amount: z.number().int().positive(), // paise
});

type SettlementResult =
  | { outcome: "credited"; userId: number; amount: number }
  | { outcome: "already_settled"; status: Status }
  | { outcome: "unknown_token" }
  | { outcome: "amount_mismatch"; expected: number; received: number };

async function settle(token: string, amount: number): Promise<SettlementResult> {
  return db.$transaction(async (tx) => {
    const txn = await tx.onRampTransaction.findUnique({ where: { token } });

    // No row means no one initiated this on-ramp. Crediting here would mint money.
    if (!txn) return { outcome: "unknown_token" };

    // The row is the source of truth for the amount. A disagreement is an anomaly,
    // so refuse and leave the row Processing for investigation rather than guessing.
    if (txn.amount !== amount) {
      return { outcome: "amount_mismatch", expected: txn.amount, received: amount };
    }

    // Idempotency guard. The conditional updateMany is atomic: two concurrent
    // replays race here and exactly one sees count === 1, so the credit below
    // runs at most once. A read-then-write would let both pass the check.
    const claimed = await tx.onRampTransaction.updateMany({
      where: { token, status: Status.Processing },
      data: { status: Status.Success },
    });

    if (claimed.count === 0) return { outcome: "already_settled", status: txn.status };

    await tx.balance.upsert({
      where: { userId: txn.userId },
      update: { amount: { increment: txn.amount } },
      create: { userId: txn.userId, amount: txn.amount, locked: 0 },
    });

    return { outcome: "credited", userId: txn.userId, amount: txn.amount };
  });
}

async function handleWebhook(req: Request, res: Response) {
  const raw = req.body;

  // express.raw only fills a Buffer for the matching content-type; anything else
  // arrives as {} and must not reach the verifier.
  if (!Buffer.isBuffer(raw)) {
    return res.status(400).json({ message: "Expected an application/json body" });
  }

  // Verify BEFORE parsing — nothing in the payload is trustworthy until this passes.
  if (!verifySignature(raw, req.header(SIGNATURE_HEADER), config.BANK_WEBHOOK_SECRET)) {
    return res.status(403).json({ message: "Invalid signature" });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ message: "Malformed JSON" });
  }

  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) {
    return res.status(400).json({ message: "Invalid payload", issues: parsed.error.flatten() });
  }

  const { token, amount } = parsed.data;

  try {
    const result = await settle(token, amount);

    switch (result.outcome) {
      case "credited":
        console.log(`[bank-webhook] credited ${result.amount} paise to user ${result.userId}`);
        return res.status(200).json({ message: "Captured" });

      // Already terminal. Return 200 so the bank stops retrying a replay.
      case "already_settled":
        console.log(`[bank-webhook] replay ignored for token ${token} (${result.status})`);
        return res.status(200).json({ message: "Already processed" });

      case "unknown_token":
        console.warn(`[bank-webhook] unknown token ${token}`);
        return res.status(404).json({ message: "Unknown transaction" });

      case "amount_mismatch":
        console.error(
          `[bank-webhook] amount mismatch for ${token}: expected ${result.expected}, got ${result.received}`
        );
        return res.status(400).json({ message: "Amount does not match the initiated transaction" });
    }
  } catch (err) {
    // The transaction rolled back, so nothing was credited. 500 invites a retry,
    // which the idempotency guard makes safe.
    console.error("[bank-webhook] settlement failed", err);
    return res.status(500).json({ message: "Settlement failed" });
  }
}

export const webhookRouter = Router();

// Raw parser scoped to this route only — a global JSON parser would consume the
// bytes the HMAC is computed over.
webhookRouter.post("/hdfcWebhook", express.raw({ type: "application/json" }), handleWebhook);
