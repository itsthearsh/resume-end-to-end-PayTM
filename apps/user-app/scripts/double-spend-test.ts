import "dotenv/config";
import { db } from "@repo/db";
import { transferFunds, TransferError } from "../lib/transfer";

/// Proves rule 3: concurrent transfers cannot spend the same money twice.
///
/// Fires more simultaneous transfers than the sender can afford. Without the
/// SELECT ... FOR UPDATE in transferFunds, several of them read the same stale
/// balance, all conclude there is enough, and the sender ends up negative.
///
/// Run with: npm run test:double-spend -w user-app  (needs Postgres up)

const START = 50_000; // ₹500 in paise
const TRANSFER = 10_000; // ₹100
const ATTEMPTS = 20; // at most 5 can succeed
const EXPECTED_SUCCESSES = START / TRANSFER;

async function seed() {
  const sender = await db.user.upsert({
    where: { phone: "9000000001" },
    update: {},
    create: { phone: "9000000001", email: "spend-sender@test.local", name: "Sender", password: "x" },
  });

  const recipient = await db.user.upsert({
    where: { phone: "9000000002" },
    update: {},
    create: { phone: "9000000002", email: "spend-recipient@test.local", name: "Recipient", password: "x" },
  });

  await db.p2PTransfer.deleteMany({
    where: { OR: [{ fromUserId: sender.id }, { toUserId: sender.id }] },
  });

  await db.balance.upsert({
    where: { userId: sender.id },
    update: { amount: START, locked: 0 },
    create: { userId: sender.id, amount: START, locked: 0 },
  });

  await db.balance.upsert({
    where: { userId: recipient.id },
    update: { amount: 0, locked: 0 },
    create: { userId: recipient.id, amount: 0, locked: 0 },
  });

  return { senderId: sender.id, recipientId: recipient.id };
}

async function main() {
  const { senderId, recipientId } = await seed();

  const results = await Promise.allSettled(
    Array.from({ length: ATTEMPTS }, () => transferFunds(senderId, recipientId, TRANSFER))
  );

  const succeeded = results.filter((r) => r.status === "fulfilled").length;
  const rejectedForFunds = results.filter(
    (r) => r.status === "rejected" && r.reason instanceof TransferError
  ).length;
  const rejectedOther = results.filter(
    (r) => r.status === "rejected" && !(r.reason instanceof TransferError)
  );

  const sender = await db.balance.findUnique({ where: { userId: senderId } });
  const recipient = await db.balance.findUnique({ where: { userId: recipientId } });
  const transferRows = await db.p2PTransfer.count({ where: { fromUserId: senderId } });

  const senderAmount = sender?.amount ?? -1;
  const recipientAmount = recipient?.amount ?? -1;
  const conserved = senderAmount + recipientAmount === START;

  const checks: [string, unknown, unknown][] = [
    ["transfers succeeded", succeeded, EXPECTED_SUCCESSES],
    ["rejected for funds", rejectedForFunds, ATTEMPTS - EXPECTED_SUCCESSES],
    ["rejected for other reasons", rejectedOther.length, 0],
    ["sender balance", senderAmount, 0],
    ["recipient balance", recipientAmount, START],
    ["P2PTransfer rows written", transferRows, EXPECTED_SUCCESSES],
    ["total money in the system", senderAmount + recipientAmount, START],
  ];

  console.log(`${ATTEMPTS} concurrent transfers of ${TRANSFER} paise against a ${START} balance\n`);

  let failed = false;
  for (const [label, actual, expected] of checks) {
    const ok = actual === expected;
    if (!ok) failed = true;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${label.padEnd(28)} ${actual}  (expected ${expected})`);
  }

  if (rejectedOther.length > 0) {
    console.log("\nunexpected rejections:");
    for (const r of rejectedOther) {
      console.log(`  ${String((r as PromiseRejectedResult).reason)}`);
    }
  }

  console.log(`\nsender never went negative: ${senderAmount >= 0 ? "yes" : "NO"}`);
  console.log(`money conserved: ${conserved ? "yes" : "NO"}`);
  console.log(`\n${failed ? "FAIL" : "PASS"}`);

  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await db.$disconnect();
  process.exit(1);
});
