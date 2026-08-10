import { randomUUID } from "node:crypto";
import { db } from "@repo/db";

export type WithdrawalFailure = "INSUFFICIENT_FUNDS" | "NO_WALLET";

export class WithdrawalError extends Error {
  constructor(public readonly reason: WithdrawalFailure) {
    super(reason);
    this.name = "WithdrawalError";
  }
}

/// Reserves funds for a withdrawal and records it as Processing.
///
/// Money moves from `amount` into `locked` rather than leaving the wallet. It is
/// no longer spendable, but it has not left the system either — only the bank's
/// signed confirmation may do that, via the webhook. If the payout ultimately
/// fails, the settle path returns the locked amount to the spendable balance.
export async function requestWithdrawal(
  userId: number,
  amount: number,
  bankAccount: string
): Promise<string> {
  const token = randomUUID();

  await db.$transaction(
    async (tx) => {
      // Same lock discipline as every other spend path: take the row, then read
      // the balance from it.
      const rows = await tx.$queryRaw<{ userId: number; amount: number }[]>`
        SELECT "userId", "amount" FROM "Balance" WHERE "userId" = ${userId} FOR UPDATE
      `;

      const wallet = rows[0];
      if (!wallet) throw new WithdrawalError("NO_WALLET");
      if (wallet.amount < amount) throw new WithdrawalError("INSUFFICIENT_FUNDS");

      await tx.balance.update({
        where: { userId },
        data: {
          amount: { decrement: amount },
          locked: { increment: amount },
        },
      });

      await tx.offRampTransaction.create({
        data: { token, userId, amount, bankAccount, status: "Processing" },
      });
    },
    { timeout: 20_000 }
  );

  return token;
}
