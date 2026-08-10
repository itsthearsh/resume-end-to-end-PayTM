import { redirect } from "next/navigation";
import { getOptionalMerchantId } from "../lib/session";

export default async function Home() {
  const merchantId = await getOptionalMerchantId();
  redirect(merchantId ? "/dashboard" : "/signin");
}
