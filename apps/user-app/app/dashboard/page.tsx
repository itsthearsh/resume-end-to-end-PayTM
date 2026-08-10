import { db } from "@repo/db";
import { Card } from "@repo/ui/card";
import { AppHeader } from "../../components/AppHeader";
import { AddMoneyForm } from "../../components/AddMoneyForm";
import { OnRampStatusBanner } from "../../components/OnRampStatusBanner";
import { formatPaise } from "../../lib/money";
import { requireUserId } from "../../lib/session";

// Balance must reflect a webhook that may have landed a second ago, so this page
// is never served from a cache.
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  Success: "text-emerald-600",
  Processing: "text-amber-600",
  Failure: "text-red-600",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { onramp?: string };
}) {
  const userId = await requireUserId();

  const [user, balance, onRamps] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { name: true, phone: true } }),
    db.balance.findUnique({ where: { userId }, select: { amount: true, locked: true } }),
    db.onRampTransaction.findMany({
      where: { userId },
      orderBy: { startTime: "desc" },
      take: 10,
      select: { id: true, amount: true, status: true, provider: true, startTime: true },
    }),
  ]);

  const amount = balance?.amount ?? 0;
  const locked = balance?.locked ?? 0;

  return (
    <main className="mx-auto max-w-3xl p-8">
      <AppHeader name={user?.name ?? user?.phone ?? "there"} />

      <OnRampStatusBanner status={searchParams.onramp} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Balance">
          <p className="text-3xl font-bold">{formatPaise(amount)}</p>
          <dl className="mt-4 space-y-1 text-sm text-slate-600">
            <div className="flex justify-between">
              <dt>Available</dt>
              <dd>{formatPaise(amount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Locked</dt>
              <dd>{formatPaise(locked)}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Add money">
          <AddMoneyForm />
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Recent transfers from bank">
          {onRamps.length === 0 ? (
            <p className="text-sm text-slate-600">Nothing yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {onRamps.map((txn) => (
                <li key={txn.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{formatPaise(txn.amount)}</p>
                    <p className="text-xs text-slate-500">
                      {txn.provider} · {txn.startTime.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <span className={`text-xs font-medium ${STATUS_TONE[txn.status] ?? ""}`}>
                    {txn.status}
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
