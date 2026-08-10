import { db } from "@repo/db";

export type PaymentFailure = "INSUFFICIENT_FUNDS" | "NO_WALLET" | "UNKNOWN_MERCHANT";

export class PaymentError extends Error {
  constructor(public readonly reason: PaymentFailure) {
    super(reason);
    this.name = "PaymentError";
  }
}

/// Pays a merchant from a user's wallet.
///
/// Balance is polymorphic, so the two rows involved are keyed by different
/// columns. Locking is therefore ordered by the Balance primary key, which gives
/// the same global ordering property the P2P path gets from userId: any two
/// concurrent payments touching the same pair of rows take them in the same
/// order and cannot deadlock.
export async function payMerchant(
  userId: number,
  merchantId: number,
  amount: number
): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const [userBalance, merchantBalance] = await Promise.all([
        tx.balance.findUnique({ where: { userId }, select: { id: true } }),
        tx.balance.findUnique({ where: { merchantId }, select: { id: true } }),
      ]);

      if (!userBalance) throw new PaymentError("NO_WALLET");
      if (!merchantBalance) throw new PaymentError("UNKNOWN_MERCHANT");

      for (const id of [userBalance.id, merchantBalance.id].sort((a, b) => a - b)) {
        await tx.$queryRaw`SELECT "id" FROM "Balance" WHERE "id" = ${id} FOR UPDATE`;
      }

      // Re-read the payer's balance now that the row is locked.
      const payer = await tx.balance.findUnique({
        where: { userId },
        select: { amount: true },
      });

      if (!payer) throw new PaymentError("NO_WALLET");
      if (payer.amount < amount) throw new PaymentError("INSUFFICIENT_FUNDS");

      await tx.balance.update({
        where: { userId },
        data: { amount: { decrement: amount } },
      });

      await tx.balance.update({
        where: { merchantId },
        data: { amount: { increment: amount } },
      });

      await tx.merchantPayment.create({
        data: { userId, merchantId, amount, status: "Success" },
      });
    },
    { timeout: 20_000 }
  );
}
