# Build context is the repository root, not this directory:
#   docker build -f apps/bank-webhook/Dockerfile .

# ---------- build ----------
FROM node:20-alpine AS builder

# Prisma's engines are dynamically linked against OpenSSL.
RUN apk add --no-cache openssl

WORKDIR /app

# Manifests first so a source-only change does not reinstall the world.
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
COPY apps/bank-webhook apps/bank-webhook

# The schema declares linux-musl-openssl-3.0.x, so the Alpine engine is fetched here.
RUN npm run db:generate
RUN npm run build --workspace=bank-webhook

# ---------- runtime ----------
FROM node:20-alpine AS runtime

RUN apk add --no-cache openssl

# Never run the service as root.
RUN addgroup -S nodeapp && adduser -S nodeapp -G nodeapp

WORKDIR /app

# Everything except Prisma is bundled into dist, so only the generated client and
# its engines come across.
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nodeapp:nodeapp /app/apps/bank-webhook/dist ./dist

# Bundling moves the code away from the generated client, and Prisma then looks
# for its engine in the working directory rather than in .prisma. Every built
# target is copied, so one image works on x64 and arm64 without pinning a path
# to a single architecture.
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules/.prisma/client/libquery_engine-*.so.node ./

USER nodeapp

ENV NODE_ENV=production
ENV PORT=3003
EXPOSE 3003

# Secrets are supplied as environment variables at run time, never baked in.
CMD ["node", "dist/index.js"]
