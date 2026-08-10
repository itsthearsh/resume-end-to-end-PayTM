# Paytm-style Payments Platform

Monorepo payments app: user wallet, merchant acceptance, bank on-ramp/off-ramp.
Resume project — prioritize correctness of money flows over feature count.

## Structure
apps/user-app        Next.js 14 App Router — wallet, P2P transfer, add money, withdraw
apps/merchant-app    Next.js 14 App Router — Google login, QR generation, payout history
apps/bank-server     Express — DUMMY BANK. Fake netbanking page + signed webhook sender
apps/bank-webhook    Express — receives + verifies bank webhooks, credits balance
packages/db          Prisma client, schema, migrations (@repo/db)
packages/ui          Shared React components (@repo/ui)
apps/user-sweeper     Node — batch job: pending user off-ramps → bank-server
apps/merchant-sweeper Node — batch job: merchant payouts every 2 days → bank-server

## Stack
Turborepo (npm workspaces) · Next.js 14 App Router · TypeScript
Prisma v5 + Postgres · next-auth v4 · Recoil (@repo/store) · Tailwind v3 · Express · Zod
Docker + docker-compose for local dev

## Schema (core)
User(id, email, name, phone, password)
Merchant(id, email, name, auth_type)
Balance(id, userId? @unique, merchantId? @unique, amount Int, locked Int)
OnRampTransaction(id, token @unique, userId, amount Int, status, provider, startTime)
OffRampTransaction(id, token @unique, userId?, merchantId?, amount Int, status, bankAccount, startTime)
P2PTransfer(id, fromUserId, toUserId, amount Int, timestamp)
MerchantPayment(id, userId, merchantId, amount Int, status, timestamp)

Status enum: Processing | Success | Failure
Balance is polymorphic: exactly one of userId/merchantId set (enforce with a check constraint).
## Non-negotiable rules
1. Money is ALWAYS Int in paise. Never Float, never rupees.
2. Every balance mutation runs inside `db.$transaction`.
3. P2P transfers use `SELECT ... FOR UPDATE` on the sender's balance row to prevent
   concurrent double-spend. Do not skip this.
4. Webhook handler is idempotent: if OnRampTransaction.status !== "Processing",
   return 200 and do nothing. Replays must not double-credit.
5. Webhook signature: HMAC-SHA256 over the raw body with BANK_WEBHOOK_SECRET.
   Reject on mismatch with 403. Verify BEFORE parsing/trusting anything.
6. The browser redirect from bank-server never credits money. Only the webhook does.
7. Validate every server action / route input with Zod.
8. Never trust userId from the client — always read it from the next-auth session.

## Local dev
`docker compose up -d` starts postgres, bank-server, bank-webhook.
Next.js apps run on host via `npm run dev` (faster HMR than containerized).
Postgres: user=postgres, port 5432, named volume `pgdata`.
Run `npx prisma migrate dev` from packages/db after the container is healthy.

## Docker rules
- Multi-stage Dockerfiles for both Express services (build → slim runtime)
- Run as non-root user in the runtime stage
- Postgres service needs a healthcheck; dependent services use
  `depends_on: condition: service_healthy`
- Never bake secrets into images — env vars only
- .dockerignore must exclude node_modules, .git, .env

## Env
packages/db/.env       DATABASE_URL (points to localhost:5432 in dev, Neon in prod)
apps/user-app          NEXTAUTH_SECRET, NEXTAUTH_URL, BANK_SERVER_URL
apps/merchant-app      NEXTAUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
apps/bank-server       BANK_WEBHOOK_SECRET, WEBHOOK_URL
apps/bank-webhook      BANK_WEBHOOK_SECRET, DATABASE_URL

## Build order
1. Scaffold turborepo + packages/db + schema + migrate
2. bank-webhook (signature verify + idempotent credit) — test with curl first
3. bank-server (netbanking page + webhook sender)
4. user-app: auth → balance → add money (full on-ramp E2E)
5. user-app: P2P transfer with row locking
6. merchant-app: Google auth + QR
7. Off-ramp: withdrawal request → sweeper picks up → bank-server confirms → webhook settles
8. Deploy

## Traps
- Prisma `packages/db/package.json` needs an `exports` field or `@repo/db/client` won't resolve
- Tailwind v4 has no `init` command — install `tailwindcss@3` explicitly
- Express body-parser destroys the raw body needed for HMAC verification.
  Use `express.raw({type:'application/json'})` on the webhook route only.
- next-auth v4 App Router needs the route at `app/api/auth/[...nextauth]/route.ts`
- App name in package.json must match the workspace folder name
- Inside docker-compose, services reach Postgres at host `postgres`, not `localhost`.
  Host-run Next.js apps use `localhost`. Two different DATABASE_URL values.
- Prisma needs `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]` in the
  generator block if the runtime image is Alpine.
- Check constraints on Balance/OffRampTransaction are hand-edited SQL, not
  expressible in schema.prisma. If migrations are ever reset, they must be
  re-added manually — see doc comments in the migration.sql files.