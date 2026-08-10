"use server";

import { randomUUID } from "node:crypto";
import { db } from "@repo/db";
import { redirect } from "next/navigation";
import { z } from "zod";
import { amountSchema } from "../money";
import { SUPPORTED_PROVIDERS } from "../providers";
import { requireUserId } from "../session";

export type ActionState = { error?: string };

const onRampSchema = z.object({
  amount: amountSchema,
  provider: z.enum(SUPPORTED_PROVIDERS),
});

export async function startAddMoney(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = onRampSchema.safeParse({
    amount: formData.get("amount"),
    provider: formData.get("provider"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid request" };
  }

  const { amount, provider } = parsed.data;

  // The row is created Processing and carries the authoritative amount. The bank
  // only ever echoes a token back; the webhook credits from this row, so nothing
  // the browser does between here and settlement can change what gets credited.
  const token = randomUUID();

  await db.onRampTransaction.create({
    data: { token, userId, amount, provider, status: "Processing" },
  });

  const bankServerUrl = process.env.BANK_SERVER_URL;
  if (!bankServerUrl) throw new Error("BANK_SERVER_URL is not configured");

  const target = new URL("/netbanking", bankServerUrl);
  target.searchParams.set("token", token);
  target.searchParams.set("amount", String(amount));
  target.searchParams.set("provider", provider);

  // Throws NEXT_REDIRECT — must not be wrapped in a try/catch.
  redirect(target.toString());
}
