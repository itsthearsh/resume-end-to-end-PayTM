import express, { type Request, type Response, Router } from "express";
import { db, Status } from "@repo/db";
import { z } from "zod";
import { config } from "./config";
import { SIGNATURE_HEADER, verifySignature } from "./signature";

// The bank reports whether the payout left. It identifies the payout by token
// and nothing else — who gets debited comes from the OffRampTransaction row.
const payloadSchema = z.object({
  token: z.string().min(1),
  status: z.enum(["Success", "Failure"]),
});

type SettlementResult =
  | { outcome: "settled"; amount: number }
  | { outcome: "reversed"; amount: number }
  | { outcome: "already_settled"; status: Status }
  | { outcome: "unknown_token" };

async function settle(token: string, status: "Success" | "Failure"): Promise<SettlementResult> {
  return db.$transaction(async (tx) => {
    const txn = await tx.offRampTransaction.findUnique({ where: { token } });
    if (!txn) return { outcome: "unknown_token" };

    // Same atomic claim as the on-ramp: whoever flips Processing wins, so a
    // replayed delivery cannot unlock the same funds twice.
    const claimed = await tx.offRampTransaction.updateMany({
      where: { token, status: Status.Processing },
      data: { status: status === "Success" ? Status.Success : Status.Failure },
    });

    if (claimed.count === 0) return { outcome: "already_settled", status: txn.status };

    const where = txn.userId !== null ? { userId: txn.userId } : { merchantId: txn.merchantId! };

    if (status === "Success") {
      // The money genuinely left the system. Drop it from locked and do not put
      // it back into the spendable balance.
      await tx.balance.update({
        where,
        data: { locked: { decrement: txn.amount } },
      });
      return { outcome: "settled", amount: txn.amount };
    }

    // The payout did not happen, so the reservation is released back to
    // spendable rather than vanishing.
    await tx.balance.update({
      where,
      data: {
        locked: { decrement: txn.amount },
        amount: { increment: txn.amount },
      },
    });

    return { outcome: "reversed", amount: txn.amount };
  });
}

async function handleOffRampWebhook(req: Request, res: Response) {
  const raw = req.body;

  if (!Buffer.isBuffer(raw)) {
    return res.status(400).json({ message: "Expected an application/json body" });
  }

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

  const { token, status } = parsed.data;

  try {
    const result = await settle(token, status);

    switch (result.outcome) {
      case "settled":
        console.log(`[bank-webhook] payout settled for ${token}, ${result.amount} paise left`);
        return res.status(200).json({ message: "Settled" });

      case "reversed":
        console.log(`[bank-webhook] payout failed for ${token}, ${result.amount} paise returned`);
        return res.status(200).json({ message: "Reversed" });

      case "already_settled":
        console.log(`[bank-webhook] off-ramp replay ignored for ${token} (${result.status})`);
        return res.status(200).json({ message: "Already processed" });

      case "unknown_token":
        console.warn(`[bank-webhook] unknown off-ramp token ${token}`);
        return res.status(404).json({ message: "Unknown transaction" });
    }
  } catch (err) {
    console.error("[bank-webhook] off-ramp settlement failed", err);
    return res.status(500).json({ message: "Settlement failed" });
  }
}

export const offRampRouter = Router();

offRampRouter.post(
  "/offRampWebhook",
  express.raw({ type: "application/json" }),
  handleOffRampWebhook
);
