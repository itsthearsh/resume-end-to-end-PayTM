import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";

/// Merchant identity comes from the session only, never from a query parameter.
export async function requireMerchantId(): Promise<number> {
  const session = await getServerSession(authOptions);
  const merchantId = session?.user?.merchantId;

  if (typeof merchantId !== "number") redirect("/signin");

  return merchantId;
}

export async function getOptionalMerchantId(): Promise<number | null> {
  const session = await getServerSession(authOptions);
  return typeof session?.user?.merchantId === "number" ? session.user.merchantId : null;
}
