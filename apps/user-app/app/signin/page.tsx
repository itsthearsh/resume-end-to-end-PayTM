import { redirect } from "next/navigation";
import { Card } from "@repo/ui/card";
import { SigninForm } from "../../components/SigninForm";
import { getOptionalUserId } from "../../lib/session";

export default async function SigninPage({
  searchParams,
}: {
  searchParams: { created?: string };
}) {
  if (await getOptionalUserId()) redirect("/dashboard");

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">Wallet</h1>
        <Card title="Sign in">
          <SigninForm justCreated={searchParams.created === "1"} />
        </Card>
      </div>
    </main>
  );
}
