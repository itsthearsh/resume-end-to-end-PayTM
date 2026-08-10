"use client";

import { signOut } from "next-auth/react";
import { Button } from "@repo/ui/button";

export function AppHeader({ name }: { name: string }) {
  return (
    <header className="mb-8 flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-bold">Wallet</h1>
        <p className="text-sm text-slate-600">Signed in as {name}</p>
      </div>
      <Button variant="secondary" onClick={() => signOut({ callbackUrl: "/signin" })}>
        Sign out
      </Button>
    </header>
  );
}
