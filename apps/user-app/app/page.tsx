import { redirect } from "next/navigation";
import { getOptionalUserId } from "../lib/session";

/// The bank returns the browser to "/" with an ?onramp= status. Forward the query
/// through to the dashboard, otherwise the status banner never has anything to show.
export default async function Home({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const userId = await getOptionalUserId();
  if (!userId) redirect("/signin");

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }

  const query = params.toString();
  redirect(query ? `/dashboard?${query}` : "/dashboard");
}
