"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { amountSchema } from "../money";
import { requireUserId } from "../session";
import { requestWithdrawal, WithdrawalError } from "../offramp";

export type ActionState = { error?: string; success?: string };

const withdrawSchema = z.object({
  amount: amountSchema,
  bankAccount: z
    .string()
    .trim()
    .min(6, "Enter a valid account number")
    .max(34)
    .regex(/^[A-Za-z0-9]+$/, "Account number must be letters and digits only"),
});

export async function withdraw(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = withdrawSchema.safeParse({
    amount: formData.get("amount"),
    bankAccount: formData.get("bankAccount"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid withdrawal" };
  }

  const { amount, bankAccount } = parsed.data;

  try {
    await requestWithdrawal(userId, amount, bankAccount);
  } catch (err) {
    if (err instanceof WithdrawalError) {
      return {
        error:
          err.reason === "INSUFFICIENT_FUNDS"
            ? "Not enough balance for this withdrawal"
            : "Your wallet is not set up yet",
      };
    }

    console.error("[user-app] withdrawal failed", err);
    return { error: "Withdrawal failed. Nothing was moved." };
  }

  revalidatePath("/dashboard");
  return { success: "Withdrawal requested. Funds are locked until the bank confirms." };
}
