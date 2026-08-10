# Deployment

Everything here is prepared and locally verified. The steps that create accounts
or issue credentials need you — they are marked **[you]**.

## Topology

| Component | Runs as | Suggested host |
|---|---|---|
| `user-app` | Next.js 14 | Vercel |
| `merchant-app` | Next.js 14 | Vercel (second project) |
| `bank-webhook` | Express, Docker | Render / Fly / Railway |
| `bank-server` | Express, Docker | Render / Fly / Railway |
| `user-sweeper` | batch job, Docker | scheduled job, every few minutes |
| `merchant-sweeper` | batch job, Docker | scheduled job, every 2 days |
| Postgres | managed | Neon |

Both Express images are multi-stage, run as the non-root `nodeapp` user, and take
every secret from the environment. Nothing is baked in.

## 1. Database — **[you]**

Create a Neon project and copy the pooled connection string.

```bash
# From packages/db, against the production URL:
DATABASE_URL="postgresql://…neon.tech/paytm?sslmode=require" npx prisma migrate deploy
```

Use `migrate deploy`, never `migrate dev`, against a real database — `dev` can
propose a reset.

> The initial migration carries two hand-written CHECK constraints that the
> schema file cannot express (`balance_owner_exactly_one`,
> `offramp_owner_exactly_one`). They ship inside `migration.sql`, so
> `migrate deploy` applies them. If the migration history is ever regenerated
> from the schema, re-add them by hand — the SQL is in the doc comments above
> `Balance` and `OffRampTransaction`.

Verify after deploying:

```sql
SELECT conname FROM pg_constraint WHERE contype = 'c';
-- expect balance_owner_exactly_one and offramp_owner_exactly_one
```

## 2. Secrets — **[you]**

```bash
openssl rand -hex 32   # BANK_WEBHOOK_SECRET, shared by bank-server and bank-webhook
openssl rand -hex 32   # NEXTAUTH_SECRET, one per Next.js app
```

`BANK_WEBHOOK_SECRET` must be **identical** in bank-server and bank-webhook, or
every webhook is rejected with 403. That is the intended failure mode: a
mismatched secret must never fall back to accepting unsigned requests.

## 3. Google OAuth — **[you]**

Google Cloud Console → Credentials → OAuth client ID (Web application).

Authorised redirect URI:

```
https://<merchant-app-domain>/api/auth/callback/google
```

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on merchant-app. Until they are
set, Google sign-in is hidden and the console says so on the sign-in page.

> **Do not set `ALLOW_DEV_LOGIN` in any deployed environment.** It enables a
> local sign-in shim that takes an email and no password. It is already ignored
> whenever `NODE_ENV=production`, so a normal production build cannot expose it,
> but do not rely on that alone.

## 4. Environment variables

**user-app**
```
DATABASE_URL           Neon pooled connection string
NEXTAUTH_SECRET        generated above
NEXTAUTH_URL           https://<user-app-domain>
BANK_SERVER_URL        https://<bank-server-domain>
```

**merchant-app**
```
DATABASE_URL           Neon pooled connection string
NEXTAUTH_SECRET        generated above (distinct from user-app)
NEXTAUTH_URL           https://<merchant-app-domain>
USER_APP_URL           https://<user-app-domain>   (encoded into payment QRs)
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
```

**bank-webhook**
```
PORT                   3003
DATABASE_URL           Neon pooled connection string
BANK_WEBHOOK_SECRET    generated above
```

**bank-server**
```
PORT                   3002
BANK_WEBHOOK_SECRET    same value as bank-webhook
WEBHOOK_URL            https://<bank-webhook-domain>/hdfcWebhook
OFFRAMP_WEBHOOK_URL    https://<bank-webhook-domain>/offRampWebhook
USER_APP_URL           https://<user-app-domain>
```

**both sweepers**
```
DATABASE_URL           Neon pooled connection string
BANK_SERVER_URL        https://<bank-server-domain>
BANK_WEBHOOK_SECRET    same value as bank-server
MIN_PAYOUT_PAISE       merchant-sweeper only, default 10000 (₹100)
```

## 5. Building the images

Build context is always the repository root, because the services depend on
workspace packages:

```bash
docker build -f apps/bank-webhook/Dockerfile     -t paytm-bank-webhook .
docker build -f apps/bank-server/Dockerfile      -t paytm-bank-server .
docker build -f apps/user-sweeper/Dockerfile     -t paytm-user-sweeper .
docker build -f apps/merchant-sweeper/Dockerfile -t paytm-merchant-sweeper .
```

The schema declares both `linux-musl-openssl-3.0.x` and
`linux-musl-arm64-openssl-3.0.x`, so the same Dockerfile works whether the image
is built on x64 CI or Apple Silicon. A missing target does not fail the build —
it fails at runtime, inside the container, on the first query.

## 6. Scheduling the sweepers — **[you]**

They run once and exit, so they belong on a scheduler, not a web service.

```
user-sweeper       every 5 minutes
merchant-sweeper   every 2 days
```

Both are safe to run concurrently with themselves: a payout already forwarded is
either still `Processing`, where a repeated instruction is absorbed by the
idempotent settle path, or already terminal and no longer selected.

## 7. Deploying the Next.js apps — **[you]**

Two Vercel projects from the same repository:

| Setting | user-app | merchant-app |
|---|---|---|
| Root directory | `apps/user-app` | `apps/merchant-app` |
| Build command | `cd ../.. && npm run build --workspace=user-app` | `cd ../.. && npm run build --workspace=merchant-app` |
| Install command | `npm install` (at repo root) | `npm install` (at repo root) |

`@repo/db` ships raw TypeScript and is compiled by Next through
`transpilePackages`, so `prisma generate` must run before the build. Both apps
depend on `@repo/db`, whose `build` script is `prisma generate`, and turbo runs
it first via `dependsOn: ["^build"]`.

## 8. Post-deploy checks

```bash
curl https://<bank-webhook-domain>/health   # {"service":"bank-webhook","status":"ok"}
curl https://<bank-server-domain>/health    # {"service":"bank-server","status":"ok"}

# An unsigned webhook must be refused:
curl -i -X POST https://<bank-webhook-domain>/hdfcWebhook \
  -H 'Content-Type: application/json' -d '{"token":"probe","amount":1}'
# expect 403
```

Then run one real ₹1 on-ramp through the UI and confirm the balance moves only
after the webhook lands, not on the browser redirect.

## Local stack

```bash
cp .env.example .env          # then edit BANK_WEBHOOK_SECRET
docker compose up -d --build  # postgres + bank-webhook + bank-server
npm run dev                   # both Next.js apps on the host
```

Compose fails fast if `BANK_WEBHOOK_SECRET` is unset rather than starting with a
blank secret. Inside the network, services reach Postgres as `postgres`; the
host-run Next.js apps use `localhost`.
