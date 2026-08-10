"use server";

import { db } from "@repo/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { amountSchema } from "../money";
import { requireUserId } from "../session";
import { payMerchant, PaymentError } from "../merchant-payment";

export type ActionState = { error?: string; success?: string };

const paySchema = z.object({
  merchantId: z.coerce.number().int().positive(),
  amount: amountSchema,
});

export async function payMerchantAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = paySchema.safeParse({
    merchantId: formData.get("merchantId"),
    amount: formData.get("amount"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid payment" };
  }

  const { merchantId, amount } = parsed.data;

  const merchant = await db.merchant.findUnique({
    where: { id: merchantId },
    select: { name: true, email: true },
  });

  if (!merchant) return { error: "That merchant does not exist" };

  try {
    await payMerchant(userId, merchantId, amount);
  } catch (err) {
    if (err instanceof PaymentError) {
      return {
        error:
          err.reason === "INSUFFICIENT_FUNDS"
            ? "Not enough balance for this payment"
            : "That merchant cannot accept payments yet",
      };
    }

    console.error("[user-app] merchant payment failed", err);
    return { error: "Payment failed. Nothing was moved." };
  }

  revalidatePath("/dashboard");
  return { success: `Paid ${merchant.name ?? merchant.email}` };
}
