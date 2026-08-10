"use client";

import { useEffect } from "react";
import { useFormState } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signup, type ActionState } from "../lib/actions/signup";
import { SubmitButton } from "./SubmitButton";

const initialState: ActionState = {};

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function SignupForm() {
  const [state, formAction] = useFormState(signup, initialState);
  const router = useRouter();

  useEffect(() => {
    if (state.success) router.push("/signin?created=1");
  }, [state.success, router]);

  return (
    <form action={formAction} className="space-y-3">
      <input className={field} name="name" placeholder="Name" autoComplete="name" required />
      <input className={field} name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input className={field} name="phone" inputMode="numeric" placeholder="10-digit mobile" autoComplete="tel" required />
      <input className={field} name="password" type="password" placeholder="Password (min 8)" autoComplete="new-password" required />

      {state.error ? <p className="text-sm text-red-600">{state.error}</p> : null}

      <SubmitButton label="Create account" pendingLabel="Creating…" />

      <p className="text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link className="font-medium text-slate-900 underline" href="/signin">
          Sign in
        </Link>
      </p>
    </form>
  );
}
