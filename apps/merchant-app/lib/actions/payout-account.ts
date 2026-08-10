"use server";

import { db } from "@repo/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMerchantId } from "../session";

export type ActionState = { error?: string; success?: string };

const accountSchema = z.object({
  bankAccount: z
    .string()
    .trim()
    .min(6, "Enter a valid account number")
    .max(34)
    .regex(/^[A-Za-z0-9]+$/, "Account number must be letters and digits only"),
});

export async function savePayoutAccount(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  // Merchant identity from the session, never from the form.
  const merchantId = await requireMerchantId();

  const parsed = accountSchema.safeParse({ bankAccount: formData.get("bankAccount") });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid account number" };
  }

  await db.merchant.update({
    where: { id: merchantId },
    data: { bankAccount: parsed.data.bankAccount },
  });

  revalidatePath("/dashboard");
  return { success: "Payout account saved" };
}
