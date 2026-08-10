"use server";

import { db } from "@repo/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { amountSchema } from "../money";
import { phoneSchema } from "../validation";
import { requireUserId } from "../session";
import { transferFunds, TransferError } from "../transfer";

export type ActionState = { error?: string; success?: string };

const transferSchema = z.object({
  phone: phoneSchema,
  amount: amountSchema,
});

export async function sendMoney(_prev: ActionState, formData: FormData): Promise<ActionState> {
  // Sender identity comes from the session only — never from the form (rule 8).
  const fromUserId = await requireUserId();

  const parsed = transferSchema.safeParse({
    phone: formData.get("phone"),
    amount: formData.get("amount"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid transfer" };
  }

  const { phone, amount } = parsed.data;

  const recipient = await db.user.findUnique({ where: { phone }, select: { id: true, name: true } });

  if (!recipient) return { error: "No account found with that number" };
  if (recipient.id === fromUserId) return { error: "You cannot send money to yourself" };

  try {
    await transferFunds(fromUserId, recipient.id, amount);
  } catch (err) {
    if (err instanceof TransferError) {
      return {
        error:
          err.reason === "INSUFFICIENT_FUNDS"
            ? "Not enough balance for this transfer"
            : "That account has no wallet yet",
      };
    }

    console.error("[user-app] transfer failed", err);
    return { error: "Transfer failed. Nothing was moved." };
  }

  revalidatePath("/dashboard");
  return { success: `Sent ${formData.get("amount")} to ${recipient.name ?? phone}` };
}
