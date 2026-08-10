import { z } from "zod";

// Fail fast at boot rather than at the first webhook: a missing secret must not
// degrade into "accept everything".
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3003),
  BANK_WEBHOOK_SECRET: z.string().min(1, "BANK_WEBHOOK_SECRET is required"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  console.error(`[bank-webhook] invalid environment:\n${issues}`);
  process.exit(1);
}

export const config = parsed.data;
