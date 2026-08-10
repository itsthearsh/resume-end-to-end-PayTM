import { db } from "@repo/db";
import { Card } from "@repo/ui/card";
import { formatPaise } from "@repo/ui/money";
import { MerchantHeader } from "../../components/MerchantHeader";
import { PayoutAccountForm } from "../../components/PayoutAccountForm";
import { buildPaymentUrl, renderQrDataUrl } from "../../lib/qr";
import { requireMerchantId } from "../../lib/session";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  Success: "text-emerald-600",
  Processing: "text-amber-600",
  Failure: "text-red-600",
};

export default async function DashboardPage() {
  const merchantId = await requireMerchantId();

  const [merchant, balance, payments] = await Promise.all([
    db.merchant.findUnique({
      where: { id: merchantId },
      select: { name: true, email: true, bankAccount: true },
    }),
    db.balance.findUnique({ where: { merchantId }, select: { amount: true, locked: true } }),
    db.merchantPayment.findMany({
      where: { merchantId },
      orderBy: { timestamp: "desc" },
      take: 15,
      select: {
        id: true,
        amount: true,
        status: true,
        timestamp: true,
        user: { select: { name: true, phone: true } },
      },
    }),
  ]);

  const paymentUrl = buildPaymentUrl(merchantId, process.env.USER_APP_URL ?? "http://localhost:3000");
  const qrDataUrl = await renderQrDataUrl(paymentUrl);

  const collected = payments
    .filter((p) => p.status === "Success")
    .reduce((sum, p) => sum + p.amount, 0);

  return (
    <main className="mx-auto max-w-3xl p-8">
      <MerchantHeader name={merchant?.name ?? merchant?.email ?? "Merchant"} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Payout balance">
          <p className="text-3xl font-bold">{formatPaise(balance?.amount ?? 0)}</p>
          <dl className="mt-4 space-y-1 text-sm text-slate-600">
            <div className="flex justify-between">
              <dt>Awaiting payout</dt>
              <dd>{formatPaise(balance?.locked ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Collected all time</dt>
              <dd>{formatPaise(collected)}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Collect a payment">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt="Payment QR code" width={260} height={260} className="mx-auto" />
          <p className="mt-3 break-all text-center text-xs text-slate-500">{paymentUrl}</p>
        </Card>

        <Card title="Payout account">
          <PayoutAccountForm current={merchant?.bankAccount ?? null} />
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Payments received">
          {payments.length === 0 ? (
            <p className="text-sm text-slate-600">Nothing yet. Show the QR to take a payment.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {payments.map((payment) => (
                <li key={payment.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{formatPaise(payment.amount)}</p>
                    <p className="text-xs text-slate-500">
                      {payment.user.name ?? payment.user.phone} ·{" "}
                      {payment.timestamp.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <span className={`text-xs font-medium ${STATUS_TONE[payment.status] ?? ""}`}>
                    {payment.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
