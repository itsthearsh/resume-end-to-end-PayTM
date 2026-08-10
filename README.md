# Paytm-style Payments Platform

A payments monorepo built around correctness of money movement rather than
feature count. It implements four hot paths end to end: **P2P transfer** between
wallets, **merchant QR payment** where a customer scans a code and pays from
their balance, **on-ramp** where money enters only when a signed bank webhook
says so, and **off-ramp withdrawal** where funds are reserved, forwarded to the
bank by a batch sweeper, and released only on the bank's signed confirmation.
Every amount is an integer number of paise, every balance change happens inside
a database transaction, and every spend takes a row lock before it reads the
balance it is about to spend.

## Stack

Turborepo (npm workspaces) · Next.js 14 App Router · TypeScript
Prisma v5 + Postgres · next-auth v4 · Recoil (`@repo/store`) · Tailwind v3 · Express · Zod
Docker + docker-compose for local dev

## What's tested

The money paths are covered by scripts that drive the real code against a real
Postgres, not mocks. They are the most interesting part of this repo.

**Concurrent double-spend is impossible** — `test:double-spend` fires 20
simultaneous transfers against a balance that can only cover 5.

```
  ok   transfers succeeded          5       (expected 5)
  ok   rejected for funds           15      (expected 15)
  ok   sender balance               0       (expected 0)
  ok   total money in the system    50000   (expected 50000)
```

Deleting the `SELECT … FOR UPDATE` from `apps/user-app/lib/transfer.ts` makes all
20 commit and drives the sender to **−150000 paise**. The test exists to catch
exactly that, and it has been verified to fail without the lock.

**Opposing transfers do not deadlock** — `test:deadlock` runs 15 transfers each
way between two wallets at the same time. All 30 commit with 0 deadlock aborts,
because rows are locked in a fixed global order rather than sender-first.

**Withdrawals conserve money** — `test:offramp` reserves funds into `locked`
without letting them leave. Running the sweeper afterwards settles one payout
out of the system and returns a rejected one to spendable: 100000 → reserve
65000 → 40000 `Success`, 25000 `Failure` → 60000 spendable, 0 locked.

**Webhooks are replay-safe** — repeated and even contradictory deliveries answer
`200` and change nothing, because settlement claims a transaction with a
conditional update on `status = 'Processing'`. Unsigned or wrongly signed
requests are refused with `403` before the payload is parsed.

```bash
npm run test:double-spend -w user-app
npm run test:deadlock     -w user-app
npm run test:offramp      -w user-app
```

## Prerequisites

- **Docker** with Compose v2 (`docker compose version`)
- **Node 18+** (developed on 20 and 24)
- **npm 9+** — the repo uses npm workspaces, so npm specifically

## Setup

Takes a few minutes, most of it `npm install`.

```bash
# 1. Clone
git clone https://github.com/itsthearsh/resume-end-to-end-PayTM.git
cd resume-end-to-end-PayTM

# 2. Create local env files from the checked-in examples.
#    A fresh clone has none, and both Compose and Prisma need them.
for f in .env.example packages/db/.env.example apps/*/.env.example; do
  cp -n "$f" "${f%.example}"
done

# 3. Install
npm install

# 4. Start Postgres, bank-webhook and bank-server
docker compose up -d --build

# 5. Wait until Postgres is healthy (Compose already gates the services on it)
docker compose ps

# 6. Create the schema
npm run db:migrate

# 7. Run the two Next.js apps on the host
npm run dev
```

Open http://localhost:3000, create an account, and use **Add money** to run a
full on-ramp through the dummy bank.

A few things worth knowing:

- The default `BANK_WEBHOOK_SECRET` in `.env.example` is a placeholder. It works
  locally because bank-server and bank-webhook share it; generate a real one
  (`openssl rand -hex 32`) for anything else.
- `npm run dev` deliberately starts **only** the Next.js apps. bank-server and
  bank-webhook run in Compose, and starting both would collide on their ports.
  To run them on the host instead, stop those containers and use
  `npm run dev:services`.
- Merchant sign-in uses Google OAuth. Add `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET` to `apps/merchant-app/.env` to enable it — see
  [DEPLOYMENT.md](DEPLOYMENT.md) for the redirect URI.

## Ports

| Service | Port | Runs in |
|---|---|---|
| user-app | 3000 | host (`npm run dev`) |
| merchant-app | 3001 | host (`npm run dev`) |
| bank-server | 3002 | Docker Compose |
| bank-webhook | 3003 | Docker Compose |
| Postgres | 5432 | Docker Compose |

Inside the Compose network, services reach Postgres as `postgres`. The host-run
Next.js apps use `localhost`. That is two different `DATABASE_URL` values, which
is why each app carries its own `.env`.

## Layout

```
apps/user-app          Next.js — auth, balance, add money, P2P, pay merchant, withdraw
apps/merchant-app      Next.js — Google auth, payment QR, payouts
apps/bank-server       Express — dummy bank: netbanking page, signed webhooks, payouts
apps/bank-webhook      Express — verifies signatures, credits and settles idempotently
apps/user-sweeper      batch job — forwards pending withdrawals to the bank
apps/merchant-sweeper  batch job — sweeps merchant balances out on a schedule
packages/db            Prisma schema, migrations, client (@repo/db)
packages/ui            shared components (@repo/ui)
packages/store         Recoil provider and atoms (@repo/store)
```

The sweepers are batch jobs, not servers. Run them by hand with
`npm run sweep -w user-sweeper` or `npm run sweep -w merchant-sweeper`.

## Design rules

1. **Money is `Int` paise.** Rupee input is parsed by splitting the string on the
   decimal point and doing integer arithmetic — never `Number(x) * 100`, which
   cannot represent 19.99. Division by 100 happens once, at render time.
2. **A browser redirect never moves money.** The bank's redirect only reports
   what the signed webhook already did.
3. **Every spend locks first.** `SELECT … FOR UPDATE`, then read the balance from
   the locked row, in a fixed global lock order.
4. **Webhooks are idempotent and verified.** HMAC-SHA256 over the raw request
   bytes, checked before the body is parsed.

## Status

This is a **local-only build**. Nothing is deployed, and there is no live URL.
The deployment path is fully prepared and documented — multi-stage Dockerfiles
running as a non-root user, Compose health gating, and a complete environment
matrix — in [DEPLOYMENT.md](DEPLOYMENT.md). Going live needs accounts for a
managed Postgres, a host for the two Express services, and Google OAuth
credentials.
