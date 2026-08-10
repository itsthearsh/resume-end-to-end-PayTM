import "dotenv/config";
import { db } from "@repo/db";
import { transferFunds } from "../lib/transfer";

/// Proves the lock ordering in transferFunds does not deadlock.
///
/// Two wallets pay each other at the same time. If each transaction locked its
/// own sender first, one would hold A and want B while the other held B and
/// wanted A, and Postgres would abort one with a deadlock error. Locking in
/// ascending userId order regardless of direction makes that impossible.
///
/// Run with: npm run test:deadlock -w user-app  (needs Postgres up)

const START = 100_000; // ₹1000 each
const TRANSFER = 1_000; // ₹10
const PAIRS = 15; // 15 each way, interleaved

async function seed() {
  const a = await db.user.upsert({
    where: { phone: "9000000003" },
    update: {},
    create: { phone: "9000000003", email: "deadlock-a@test.local", name: "A", password: "x" },
  });
  const b = await db.user.upsert({
    where: { phone: "9000000004" },
    update: {},
    create: { phone: "9000000004", email: "deadlock-b@test.local", name: "B", password: "x" },
  });

  await db.p2PTransfer.deleteMany({
    where: { OR: [{ fromUserId: a.id }, { fromUserId: b.id }] },
  });

  for (const id of [a.id, b.id]) {
    await db.balance.upsert({
      where: { userId: id },
      update: { amount: START, locked: 0 },
      create: { userId: id, amount: START, locked: 0 },
    });
  }

  return { a: a.id, b: b.id };
}

async function main() {
  const { a, b } = await seed();

  // Interleave the directions so both orderings are in flight simultaneously.
  const work = Array.from({ length: PAIRS * 2 }, (_, i) =>
    i % 2 === 0 ? transferFunds(a, b, TRANSFER) : transferFunds(b, a, TRANSFER)
  );

  const results = await Promise.allSettled(work);

  const succeeded = results.filter((r) => r.status === "fulfilled").length;
  const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  const deadlocks = rejected.filter((r) => /deadlock/i.test(String(r.reason))).length;

  const balA = (await db.balance.findUnique({ where: { userId: a } }))?.amount ?? -1;
  const balB = (await db.balance.findUnique({ where: { userId: b } }))?.amount ?? -1;

  const checks: [string, unknown, unknown][] = [
    ["transfers succeeded", succeeded, PAIRS * 2],
    ["deadlock aborts", deadlocks, 0],
    ["other rejections", rejected.length - deadlocks, 0],
    ["wallet A", balA, START],
    ["wallet B", balB, START],
    ["total money", balA + balB, START * 2],
  ];

  console.log(`${PAIRS} transfers each way between two wallets, all in flight at once\n`);

  let failed = false;
  for (const [label, actual, expected] of checks) {
    const ok = actual === expected;
    if (!ok) failed = true;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${label.padEnd(22)} ${actual}  (expected ${expected})`);
  }

  if (rejected.length > 0) {
    console.log("\nrejections:");
    for (const r of rejected.slice(0, 5)) console.log(`  ${String(r.reason).slice(0, 160)}`);
  }

  console.log(`\n${failed ? "FAIL" : "PASS"}`);

  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await db.$disconnect();
  process.exit(1);
});
