import "dotenv/config";
import { db } from "@repo/db";
import { requestWithdrawal, WithdrawalError } from "../lib/offramp";

/// Exercises the reservation half of the off-ramp: an unaffordable withdrawal is
/// refused, and affordable ones move money from spendable into locked without it
/// leaving the system.
///
/// Settlement is deliberately not asserted here — only the bank's signed webhook
/// may release locked funds, so finishing the round trip means running the
/// sweeper against a live bank-server and bank-webhook:
///
///   npm run test:offramp -w user-app
///   npm run sweep -w user-sweeper
///
/// After the sweep the 40000 payout settles and the 25000 one is rejected by the
/// dummy bank (any account starting with FAIL is), returning that reservation to
/// the spendable balance.
///
/// Run with: npm run test:offramp -w user-app  (needs Postgres)

const PHONE = "9000000005";
const START = 100_000; // ₹1000
const SETTLES = 40_000;
const FAILS = 25_000;

async function seed() {
  const user = await db.user.upsert({
    where: { phone: PHONE },
    update: {},
    create: { phone: PHONE, email: "offramp@test.local", name: "Off-ramp", password: "x" },
  });

  await db.offRampTransaction.deleteMany({ where: { userId: user.id } });

  await db.balance.upsert({
    where: { userId: user.id },
    update: { amount: START, locked: 0 },
    create: { userId: user.id, amount: START, locked: 0 },
  });

  return user.id;
}

async function walletOf(userId: number) {
  const b = await db.balance.findUnique({ where: { userId } });
  return { amount: b?.amount ?? -1, locked: b?.locked ?? -1 };
}

async function main() {
  const userId = await seed();

  const before = await walletOf(userId);

  let refused = false;
  try {
    await requestWithdrawal(userId, START + 1, "HDFC0001111111");
  } catch (err) {
    refused = err instanceof WithdrawalError && err.reason === "INSUFFICIENT_FUNDS";
  }

  const settleToken = await requestWithdrawal(userId, SETTLES, "HDFC0002222222");
  const failToken = await requestWithdrawal(userId, FAILS, "FAIL0003333333");

  const after = await walletOf(userId);

  const checks: [string, unknown, unknown][] = [
    ["starting spendable", before.amount, START],
    ["starting locked", before.locked, 0],
    ["over-balance refused", refused, true],
    ["spendable after reserving", after.amount, START - SETTLES - FAILS],
    ["locked after reserving", after.locked, SETTLES + FAILS],
    ["total unchanged", after.amount + after.locked, START],
  ];

  let failed = false;
  for (const [label, actual, expected] of checks) {
    const ok = actual === expected;
    if (!ok) failed = true;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${label.padEnd(26)} ${actual}  (expected ${expected})`);
  }

  console.log(`\nnothing has left the system yet — only the webhook may release locked funds`);
  console.log(`run the sweeper to settle these two:`);
  console.log(`  settles: ${settleToken}`);
  console.log(`  fails:   ${failToken}`);
  console.log(`\n${failed ? "FAIL" : "PASS"}`);

  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await db.$disconnect();
  process.exit(1);
});
