import "dotenv/config";
import { db } from "@repo/db";
import { z } from "zod";
import { sendPayoutInstruction } from "./payout-client";

// Batch job: hands every pending user withdrawal to the bank. Run on a schedule,
// not as a long-lived server.
//
// The sweeper never touches a balance. Funds were already moved to `locked` when
// the withdrawal was requested, and only the bank's signed webhook may release
// them. That keeps this job safe to re-run: a transaction it already forwarded
// is either still Processing (forwarding again is harmless, the settle path is
// idempotent) or already terminal and no longer selected.

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BANK_SERVER_URL: z.string().url().default("http://localhost:3002"),
  BANK_WEBHOOK_SECRET: z.string().min(1, "BANK_WEBHOOK_SECRET is required"),
  SWEEP_BATCH_SIZE: z.coerce.number().int().positive().default(100),
});

async function main() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    console.error(`[user-sweeper] invalid environment:\n${issues.join("\n")}`);
    process.exit(1);
  }

  const config = parsed.data;

  const pending = await db.offRampTransaction.findMany({
    where: { status: "Processing", userId: { not: null } },
    orderBy: { startTime: "asc" },
    take: config.SWEEP_BATCH_SIZE,
    select: { token: true, amount: true, bankAccount: true, userId: true },
  });

  if (pending.length === 0) {
    console.log("[user-sweeper] no pending withdrawals");
    return;
  }

  console.log(`[user-sweeper] forwarding ${pending.length} withdrawal(s)`);

  let accepted = 0;
  for (const txn of pending) {
    const ok = await sendPayoutInstruction(config.BANK_SERVER_URL, config.BANK_WEBHOOK_SECRET, {
      token: txn.token,
      amount: txn.amount,
      bankAccount: txn.bankAccount,
    });
    if (ok) accepted++;
  }

  console.log(`[user-sweeper] ${accepted}/${pending.length} instruction(s) accepted by the bank`);
}

main()
  .then(async () => {
    await db.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[user-sweeper] failed", err);
    await db.$disconnect();
    process.exit(1);
  });
