import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3002),
  BANK_WEBHOOK_SECRET: z.string().min(1, "BANK_WEBHOOK_SECRET is required"),
  WEBHOOK_URL: z.string().url("WEBHOOK_URL must be a URL"),
  OFFRAMP_WEBHOOK_URL: z
    .string()
    .url("OFFRAMP_WEBHOOK_URL must be a URL")
    .default("http://localhost:3003/offRampWebhook"),
  // Where the browser is sent after the fake netbanking flow. Fixed by config
  // rather than taken from a query param, which would be an open redirect.
  USER_APP_URL: z.string().url("USER_APP_URL must be a URL").default("http://localhost:3000"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  console.error(`[bank-server] invalid environment:\n${issues}`);
  process.exit(1);
}

export const config = parsed.data;
