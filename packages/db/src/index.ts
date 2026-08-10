import { PrismaClient } from "@prisma/client";

// Next.js dev server hot-reloads modules, which would otherwise open a new pool
// on every reload until Postgres refuses connections. Cache the client globally
// outside production.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

// Alias so either name works at the call site.
export const prisma = db;

// Re-export generated enums/types (Status, AuthType, Prisma namespace, ...).
export * from "@prisma/client";
