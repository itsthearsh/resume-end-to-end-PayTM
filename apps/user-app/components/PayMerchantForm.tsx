"use client";

import { useFormState } from "react-dom";
import { payMerchantAction, type ActionState } from "../lib/actions/pay-merchant";
import { SubmitButton } from "./SubmitButton";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function PayMerchantForm({ merchantId }: { merchantId: number }) {
  const [state, formAction] = useFormState(payMerchantAction, initialState);

  return (
    <form action={formAction} className="space-y-3">
      {/* The merchant is fixed by the scanned code; the amount is the customer's. */}
      <input type="hidden" name="merchantId" value={merchantId} />

      <label className="block text-sm text-slate-600" htmlFor="pay-amount">
        Amount in rupees
      </label>
      <input className={field} id="pay-amount" name="amount" inputMode="decimal" placeholder="250.00" required autoFocus />

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      {state.success ? <p className="text-sm text-emerald-600">{state.success}</p> : null}

      <SubmitButton label="Pay" pendingLabel="Paying…" />
    </form>
  );
}
