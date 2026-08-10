"use client";

import type { ReactNode } from "react";
import { RecoilRoot } from "recoil";

/// Wrap the app tree in a client component — RecoilRoot cannot live in a Server Component.
export function StoreProvider({ children }: { children: ReactNode }) {
  return <RecoilRoot>{children}</RecoilRoot>;
}
