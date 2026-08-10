import "dotenv/config";
import { db } from "@repo/db";
import { requestWithdrawal, WithdrawalError } from "../lib/offramp";

/// Exercises the whole off-ramp: reserve, sweep to the bank, settle by webhook.
///
/// Run with: npm run test:offramp -w user-app
/// Needs Postgres, bank-server and bank-webhook running, and the sweeper is
/// invoked separately by the caller between the phases this script prints.

const USER_PHONE = "9990000009";

async function walletOf(userId: number) {
  const b = await db.balance.findUnique({ where: { userId } });
  return { amount: b?.amount ?? -1, locked: b?.locked ?? -1 };
}

async function main() {
  const user = await db.user.findUniqueOrThrow({ where: { phone: USER_PHONE } });

  const before = await walletOf(user.id);
  console.log(`start                 available=${before.amount} locked=${before.locked}`);

  // A withdrawal larger than the balance must be refused outright.
  let refused = false;
  try {
    await requestWithdrawal(user.id, before.amount + 1, "HDFC0001111111");
  } catch (err) {
    refused = err instanceof WithdrawalError && err.reason === "INSUFFICIENT_FUNDS";
  }
  console.log(`over-balance refused  ${refused ? "yes" : "NO"}`);

  const goodToken = await requestWithdrawal(user.id, 40_000, "HDFC0002222222");
  const failToken = await requestWithdrawal(user.id, 25_000, "FAIL0003333333");

  const reserved = await walletOf(user.id);
  console.log(
    `after two requests    available=${reserved.amount} locked=${reserved.locked}  (expect 35000 / 65000)`
  );

  console.log(`\ntokens:\n  settle: ${goodToken}\n  fail:   ${failToken}`);

  await db.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await db.$disconnect();
  process.exit(1);
});
