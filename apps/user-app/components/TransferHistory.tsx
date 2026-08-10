import { formatPaise } from "../lib/money";

export type TransferRow = {
  id: number;
  amount: number;
  timestamp: Date;
  direction: "sent" | "received";
  counterparty: string;
};

export function TransferHistory({ transfers }: { transfers: TransferRow[] }) {
  if (transfers.length === 0) {
    return <p className="text-sm text-slate-600">No transfers yet.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {transfers.map((transfer) => {
        const sent = transfer.direction === "sent";
        return (
          <li key={`${transfer.direction}-${transfer.id}`} className="flex items-center justify-between py-3">
            <div>
              <p className="text-sm font-medium">
                {sent ? "To" : "From"} {transfer.counterparty}
              </p>
              <p className="text-xs text-slate-500">{transfer.timestamp.toLocaleString("en-IN")}</p>
            </div>
            <span className={`text-sm font-medium ${sent ? "text-slate-900" : "text-emerald-600"}`}>
              {sent ? "−" : "+"}
              {formatPaise(transfer.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
