"use client";

import { useFormState } from "react-dom";
import { withdraw, type ActionState } from "../lib/actions/withdraw";
import { SubmitButton } from "./SubmitButton";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function WithdrawForm() {
  const [state, formAction] = useFormState(withdraw, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <label className="block text-sm text-slate-600" htmlFor="withdraw-amount">
        Amount in rupees
      </label>
      <input className={field} id="withdraw-amount" name="amount" inputMode="decimal" placeholder="250.00" required />

      <label className="block text-sm text-slate-600" htmlFor="bankAccount">
        Bank account number
      </label>
      <input className={field} id="bankAccount" name="bankAccount" placeholder="HDFC0001234567" required />

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      {state.success ? <p className="text-sm text-emerald-600">{state.success}</p> : null}

      <SubmitButton label="Withdraw" pendingLabel="Requesting…" />
    </form>
  );
}
