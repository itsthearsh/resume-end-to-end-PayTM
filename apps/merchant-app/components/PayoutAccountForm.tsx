"use client";

import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@repo/ui/button";
import { savePayoutAccount, type ActionState } from "../lib/actions/payout-account";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? "Saving…" : "Save payout account"}
    </Button>
  );
}

export function PayoutAccountForm({ current }: { current: string | null }) {
  const [state, formAction] = useFormState(savePayoutAccount, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <label className="block text-sm text-slate-600" htmlFor="bankAccount">
        Bank account number
      </label>
      <input
        className={field}
        id="bankAccount"
        name="bankAccount"
        defaultValue={current ?? ""}
        placeholder="HDFC0009876543"
        required
      />

      <p className="text-xs text-slate-500">
        Payouts are swept here on a schedule. Without an account set, the sweeper skips this
        merchant rather than guessing a destination.
      </p>

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      {state.success ? <p className="text-sm text-emerald-600">{state.success}</p> : null}

      <SaveButton />
    </form>
  );
}
