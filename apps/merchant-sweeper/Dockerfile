# Batch job image. Runs once and exits — schedule it, do not leave it running.
# Build context is the repository root:
#   docker build -f apps/merchant-sweeper/Dockerfile .

# ---------- build ----------
FROM node:20-alpine AS builder

RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json package-lock.json turbo.json ./
COPY packages/db/package.json packages/db/
COPY packages/ui/package.json packages/ui/
COPY packages/store/package.json packages/store/
COPY apps/bank-webhook/package.json apps/bank-webhook/
COPY apps/bank-server/package.json apps/bank-server/
COPY apps/user-app/package.json apps/user-app/
COPY apps/merchant-app/package.json apps/merchant-app/
COPY apps/user-sweeper/package.json apps/user-sweeper/
COPY apps/merchant-sweeper/package.json apps/merchant-sweeper/

RUN npm ci

COPY packages/db packages/db
COPY apps/merchant-sweeper apps/merchant-sweeper

RUN npm run db:generate
RUN npm run build --workspace=merchant-sweeper

# ---------- runtime ----------
FROM node:20-alpine AS runtime

RUN apk add --no-cache openssl

RUN addgroup -S nodeapp && adduser -S nodeapp -G nodeapp

WORKDIR /app

COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nodeapp:nodeapp /app/apps/merchant-sweeper/dist ./dist
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/.prisma/client/libquery_engine-*.so.node ./

USER nodeapp

ENV NODE_ENV=production

CMD ["node", "dist/index.js"]
