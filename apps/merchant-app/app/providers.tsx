"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";
import { StoreProvider } from "@repo/store/provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <StoreProvider>{children}</StoreProvider>
    </SessionProvider>
  );
}
