import { db } from "@repo/db";

export type TransferFailure = "INSUFFICIENT_FUNDS" | "NO_WALLET";

export class TransferError extends Error {
  constructor(public readonly reason: TransferFailure) {
    super(reason);
    this.name = "TransferError";
  }
}

/// Moves `amount` paise between two wallets atomically.
///
/// Plain module rather than a server action so the same code path that the UI
/// uses can be driven directly by concurrency tests.
export async function transferFunds(
  fromUserId: number,
  toUserId: number,
  amount: number
): Promise<void> {
  await db.$transaction(
    async (tx) => {
      // Lock both wallet rows with SELECT ... FOR UPDATE before reading the
      // balance we are about to spend. Without this, two concurrent transfers
      // both read the old balance, both find it sufficient, and both write a
      // decrement computed from stale state — the classic double-spend.
      //
      // Rows are locked in ascending userId order, the same order in every
      // transfer regardless of direction. If A pays B while B pays A, both
      // transactions grab the lower id first, so one waits instead of the two
      // deadlocking against each other.
      const lockOrder = [fromUserId, toUserId].sort((a, b) => a - b);

      const locked: { userId: number; amount: number }[] = [];
      for (const userId of lockOrder) {
        const rows = await tx.$queryRaw<{ userId: number; amount: number }[]>`
          SELECT "userId", "amount" FROM "Balance" WHERE "userId" = ${userId} FOR UPDATE
        `;
        locked.push(...rows);
      }

      const senderRow = locked.find((row) => row.userId === fromUserId);
      const recipientRow = locked.find((row) => row.userId === toUserId);

      if (!senderRow || !recipientRow) throw new TransferError("NO_WALLET");

      // Read the balance from the locked row, never from a value fetched before
      // the lock was held.
      if (senderRow.amount < amount) throw new TransferError("INSUFFICIENT_FUNDS");

      await tx.balance.update({
        where: { userId: fromUserId },
        data: { amount: { decrement: amount } },
      });

      await tx.balance.update({
        where: { userId: toUserId },
        data: { amount: { increment: amount } },
      });

      await tx.p2PTransfer.create({
        data: { fromUserId, toUserId, amount },
      });
    },
    // Concurrent transfers from one wallet serialize behind the lock, so allow
    // more than the 5s default before a queued transaction gives up.
    { timeout: 20_000 }
  );
}
