"use server";

import { db } from "@repo/db";
import bcrypt from "bcryptjs";
import { signupSchema } from "../validation";

export type ActionState = { error?: string; success?: boolean };

export async function signup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid details" };
  }

  const { name, email, phone, password } = parsed.data;

  const existing = await db.user.findFirst({
    where: { OR: [{ phone }, { email }] },
    select: { id: true },
  });

  if (existing) {
    return { error: "An account with that phone or email already exists" };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    // User and their wallet are created together — a user without a Balance row
    // would be an account that cannot receive money.
    await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, phone, password: passwordHash },
      });

      await tx.balance.create({
        data: { userId: user.id, amount: 0, locked: 0 },
      });
    });
  } catch {
    // Unique violation from a concurrent signup with the same phone/email.
    return { error: "An account with that phone or email already exists" };
  }

  return { success: true };
}
