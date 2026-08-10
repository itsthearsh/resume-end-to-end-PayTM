"use client";

import { useFormState } from "react-dom";
import { sendMoney, type ActionState } from "../lib/actions/p2p";
import { SubmitButton } from "./SubmitButton";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function SendMoneyForm() {
  const [state, formAction] = useFormState(sendMoney, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <label className="block text-sm text-slate-600" htmlFor="phone">
        Recipient mobile
      </label>
      <input className={field} id="phone" name="phone" inputMode="numeric" placeholder="10-digit mobile" required />

      <label className="block text-sm text-slate-600" htmlFor="p2p-amount">
        Amount in rupees
      </label>
      <input className={field} id="p2p-amount" name="amount" inputMode="decimal" placeholder="100.00" required />

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      {state.success ? <p className="text-sm text-emerald-600">{state.success}</p> : null}

      <SubmitButton label="Send money" pendingLabel="Sending…" />
    </form>
  );
}
