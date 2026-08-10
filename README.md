# Paytm-style Payments Platform

A wallet, merchant acceptance, and bank on-ramp/off-ramp, built as a Turborepo
monorepo. The point of the project is correctness of money movement, so the
interesting parts are the locking, the idempotency, and what happens when
things fail.

## How money moves

```
bank ──signed webhook──▶ bank-webhook ──▶ Balance.amount     (on-ramp)
wallet ──FOR UPDATE──▶ wallet                                (P2P / merchant payment)
wallet ──▶ Balance.locked ──sweeper──▶ bank ──webhook──▶ gone (off-ramp)
```

Four rules hold everywhere:

1. **Money is `Int` paise.** Rupee strings are parsed by splitting on the decimal
   point and doing integer arithmetic — never `Number(x) * 100`, which cannot
   represent 19.99. Division by 100 happens once, in `formatPaise`, at render time.
2. **A browser redirect never moves money.** The bank's redirect only reports
   what the signed webhook already did.
3. **Every spend takes `SELECT … FOR UPDATE` first**, then reads the balance from
   the locked row. Rows are locked in a fixed global order so opposing transfers
   queue instead of deadlocking.
4. **Webhooks are idempotent.** Settlement claims a transaction with a
   conditional `updateMany` on `status = 'Processing'`; concurrent replays race
   there and exactly one wins.

## Layout

```
apps/user-app          Next.js 14 — auth, balance, add money, P2P, pay merchant, withdraw
apps/merchant-app      Next.js 14 — Google auth, payment QR, payouts
apps/bank-server       Express — dummy bank: netbanking page, signed webhooks, payouts
apps/bank-webhook      Express — verifies signatures, credits and settles idempotently
apps/user-sweeper      batch job — forwards pending withdrawals to the bank
apps/merchant-sweeper  batch job — sweeps merchant balances out on a schedule
packages/db            Prisma schema, migrations, client (@repo/db)
packages/ui            shared components (@repo/ui)
packages/store         Recoil provider and atoms (@repo/store)
```

## Running it

```bash
cp .env.example .env                     # set BANK_WEBHOOK_SECRET
docker compose up -d --build             # postgres, bank-webhook, bank-server
npm install
npm run db:migrate --workspace=@repo/db  # first run only
npm run dev                              # user-app :3000, merchant-app :3001
```

Merchant sign-in needs Google credentials. Without them the console offers a
local-only developer sign-in, which is disabled whenever `NODE_ENV=production`
and additionally requires `ALLOW_DEV_LOGIN=true`.

## Tests

These need Postgres running. They exercise the money paths directly rather than
through the UI.

```bash
npm run test:double-spend -w user-app   # 20 concurrent transfers, only 5 affordable
npm run test:deadlock     -w user-app   # 15 transfers each way, simultaneously
npm run test:offramp      -w user-app   # reserve, then sweep and settle
```

`test:double-spend` is the one worth reading. It fires more concurrent transfers
than the sender can afford and asserts that exactly the affordable number
commit, that the sender never goes negative, and that the total is conserved.
Deleting the `FOR UPDATE` from `apps/user-app/lib/transfer.ts` makes all twenty
commit and drives the sender to −150000 paise, which is what the test exists to
catch.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md).
