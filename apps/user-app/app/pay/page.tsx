import Link from "next/link";
import { db } from "@repo/db";
import { Card } from "@repo/ui/card";
import { PayMerchantForm } from "../../components/PayMerchantForm";
import { formatPaise } from "../../lib/money";
import { requireUserId } from "../../lib/session";

export const dynamic = "force-dynamic";

/// Landing page for a scanned merchant QR. Requires a signed-in customer, so an
/// unauthenticated scan is bounced to sign-in first.
export default async function PayPage({
  searchParams,
}: {
  searchParams: { merchantId?: string };
}) {
  const userId = await requireUserId();

  const merchantId = Number(searchParams.merchantId);

  const merchant = Number.isInteger(merchantId)
    ? await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, name: true, email: true },
      })
    : null;

  const balance = await db.balance.findUnique({ where: { userId }, select: { amount: true } });

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">Pay merchant</h1>

        {!merchant ? (
          <Card title="Unknown merchant">
            <p className="text-sm text-slate-600">
              That payment code does not match a merchant.
            </p>
            <Link className="mt-4 inline-block text-sm font-medium underline" href="/dashboard">
              Back to wallet
            </Link>
          </Card>
        ) : (
          <Card title={merchant.name ?? merchant.email}>
            <p className="mb-4 text-sm text-slate-600">
              Balance available: {formatPaise(balance?.amount ?? 0)}
            </p>
            <PayMerchantForm merchantId={merchant.id} />
            <Link className="mt-4 inline-block text-sm font-medium underline" href="/dashboard">
              Back to wallet
            </Link>
          </Card>
        )}
      </div>
    </main>
  );
}
