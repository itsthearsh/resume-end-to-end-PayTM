import "dotenv/config";
import { randomUUID } from "node:crypto";
import { db } from "@repo/db";
import { z } from "zod";
import { sendPayoutInstruction } from "./payout-client";

// Batch job: sweeps merchant balances out to their bank accounts. Intended to
// run every couple of days; the cadence lives in the scheduler, not here, so the
// job simply pays out whatever is collectable when it runs.
//
// Unlike the user sweeper, this one creates the off-ramp itself: there is no UI
// step where a merchant asks for a payout. Reserving the funds and recording the
// transaction happen in one locked transaction so a second concurrent run cannot
// reserve the same balance twice.

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BANK_SERVER_URL: z.string().url().default("http://localhost:3002"),
  BANK_WEBHOOK_SECRET: z.string().min(1, "BANK_WEBHOOK_SECRET is required"),
  MIN_PAYOUT_PAISE: z.coerce.number().int().positive().default(10_000), // ₹100
  SWEEP_BATCH_SIZE: z.coerce.number().int().positive().default(100),
});

type Config = z.infer<typeof envSchema>;

/// Reserves a merchant's collectable balance and records the payout as
/// Processing. Returns null when there is nothing to sweep.
async function reservePayout(
  merchantId: number,
  bankAccount: string,
  minimum: number
): Promise<{ token: string; amount: number } | null> {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: number; amount: number }[]>`
      SELECT "id", "amount" FROM "Balance" WHERE "merchantId" = ${merchantId} FOR UPDATE
    `;

    const balance = rows[0];
    if (!balance || balance.amount < minimum) return null;

    const amount = balance.amount;
    const token = randomUUID();

    await tx.balance.update({
      where: { merchantId },
      data: { amount: { decrement: amount }, locked: { increment: amount } },
    });

    await tx.offRampTransaction.create({
      data: { token, merchantId, amount, bankAccount, status: "Processing" },
    });

    return { token, amount };
  });
}

async function main() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    console.error(`[merchant-sweeper] invalid environment:\n${issues.join("\n")}`);
    process.exit(1);
  }

  const config: Config = parsed.data;

  // Retry anything a previous run reserved but never got to the bank.
  const stranded = await db.offRampTransaction.findMany({
    where: { status: "Processing", merchantId: { not: null } },
    orderBy: { startTime: "asc" },
    take: config.SWEEP_BATCH_SIZE,
    select: { token: true, amount: true, bankAccount: true },
  });

  const candidates = await db.merchant.findMany({
    where: {
      bankAccount: { not: null },
      balance: { amount: { gte: config.MIN_PAYOUT_PAISE } },
    },
    take: config.SWEEP_BATCH_SIZE,
    select: { id: true, email: true, bankAccount: true },
  });

  console.log(
    `[merchant-sweeper] ${stranded.length} stranded payout(s), ${candidates.length} merchant(s) to sweep`
  );

  const instructions = [...stranded];

  for (const merchant of candidates) {
    const reserved = await reservePayout(
      merchant.id,
      merchant.bankAccount as string,
      config.MIN_PAYOUT_PAISE
    );

    if (!reserved) {
      console.log(`  ${merchant.email}: nothing collectable`);
      continue;
    }

    console.log(`  ${merchant.email}: reserved ${reserved.amount} paise`);
    instructions.push({
      token: reserved.token,
      amount: reserved.amount,
      bankAccount: merchant.bankAccount as string,
    });
  }

  if (instructions.length === 0) {
    console.log("[merchant-sweeper] nothing to pay out");
    return;
  }

  let accepted = 0;
  for (const instruction of instructions) {
    const ok = await sendPayoutInstruction(config.BANK_SERVER_URL, config.BANK_WEBHOOK_SECRET, {
      token: instruction.token,
      amount: instruction.amount,
      bankAccount: instruction.bankAccount,
    });
    if (ok) accepted++;
  }

  console.log(
    `[merchant-sweeper] ${accepted}/${instructions.length} instruction(s) accepted by the bank`
  );
}

main()
  .then(async () => {
    await db.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[merchant-sweeper] failed", err);
    await db.$disconnect();
    process.exit(1);
  });
