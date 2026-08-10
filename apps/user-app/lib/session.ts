import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";

/// The single source of identity for every server action and page. Nothing in
/// this app may take a userId from the request body or query string (rule 8).
export async function requireUserId(): Promise<number> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;

  if (!id) redirect("/signin");

  const userId = Number(id);
  if (!Number.isInteger(userId)) redirect("/signin");

  return userId;
}

export async function getOptionalUserId(): Promise<number | null> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;

  const userId = Number(id);
  return Number.isInteger(userId) ? userId : null;
}
