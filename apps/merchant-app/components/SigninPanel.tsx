"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Button } from "@repo/ui/button";

const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

export function SigninPanel({ google, dev }: { google: boolean; dev: boolean }) {
  const [email, setEmail] = useState("merchant@test.local");

  return (
    <div className="space-y-4">
      {google ? (
        <Button className="w-full" onClick={() => signIn("google", { callbackUrl: "/dashboard" })}>
          Continue with Google
        </Button>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to
          enable it.
        </p>
      )}

      {dev ? (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Local development only</p>
          <input
            className={field}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="merchant@test.local"
          />
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => signIn("dev", { email, callbackUrl: "/dashboard" })}
          >
            Developer sign-in
          </Button>
        </div>
      ) : null}
    </div>
  );
}
