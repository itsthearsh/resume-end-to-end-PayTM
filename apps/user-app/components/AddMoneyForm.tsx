"use client";

import { useFormState } from "react-dom";
import { startAddMoney, type ActionState } from "../lib/actions/onramp";
import { SUPPORTED_PROVIDERS } from "../lib/providers";
import { SubmitButton } from "./SubmitButton";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function AddMoneyForm() {
  const [state, formAction] = useFormState(startAddMoney, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <label className="block text-sm text-slate-600" htmlFor="amount">
        Amount in rupees
      </label>
      <input className={field} id="amount" name="amount" inputMode="decimal" placeholder="500.00" required />

      <label className="block text-sm text-slate-600" htmlFor="provider">
        Bank
      </label>
      <select className={field} id="provider" name="provider" defaultValue={SUPPORTED_PROVIDERS[0]}>
        {SUPPORTED_PROVIDERS.map((provider) => (
          <option key={provider} value={provider}>
            {provider}
          </option>
        ))}
      </select>

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}

      <SubmitButton label="Continue to bank" pendingLabel="Redirecting…" />
    </form>
  );
}
