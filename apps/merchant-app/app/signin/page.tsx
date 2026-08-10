import { redirect } from "next/navigation";
import { Card } from "@repo/ui/card";
import { SigninPanel } from "../../components/SigninPanel";
import { isDevLoginEnabled, isGoogleEnabled } from "../../lib/auth";
import { getOptionalMerchantId } from "../../lib/session";

export default async function SigninPage() {
  if (await getOptionalMerchantId()) redirect("/dashboard");

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">Merchant</h1>
        <Card title="Sign in">
          <SigninPanel google={isGoogleEnabled} dev={isDevLoginEnabled} />
        </Card>
      </div>
    </main>
  );
}
