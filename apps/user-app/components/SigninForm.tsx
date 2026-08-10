"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@repo/ui/button";

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function SigninForm({ justCreated }: { justCreated: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      phone: String(form.get("phone") ?? ""),
      password: String(form.get("password") ?? ""),
      redirect: false,
    });

    setPending(false);

    // One message for every failure mode — distinguishing "no such number" from
    // "wrong password" would hand out a list of registered users.
    if (!result?.ok) {
      setError("Incorrect phone number or password");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {justCreated ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Account created. Sign in to continue.
        </p>
      ) : null}

      <input className={field} name="phone" inputMode="numeric" placeholder="10-digit mobile" autoComplete="tel" required />
      <input className={field} name="password" type="password" placeholder="Password" autoComplete="current-password" required />

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>

      <p className="text-center text-sm text-slate-600">
        New here?{" "}
        <Link className="font-medium text-slate-900 underline" href="/signup">
          Create an account
        </Link>
      </p>
    </form>
  );
}
