# Build context is the repository root, not this directory:
#   docker build -f apps/bank-server/Dockerfile .

# ---------- build ----------
FROM node:20-alpine AS builder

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

COPY apps/bank-server apps/bank-server

RUN npm run build --workspace=bank-server

# ---------- runtime ----------
FROM node:20-alpine AS runtime

# Never run the service as root.
RUN addgroup -S nodeapp && adduser -S nodeapp -G nodeapp

WORKDIR /app

# Every dependency is bundled into dist, so the runtime carries no node_modules.
COPY --from=builder --chown=nodeapp:nodeapp /app/apps/bank-server/dist ./dist

USER nodeapp

ENV NODE_ENV=production
ENV PORT=3002
EXPOSE 3002

# The dummy bank has no database access by design; it only needs its secret and
# the two webhook URLs, supplied as environment variables at run time.
CMD ["node", "dist/index.js"]
