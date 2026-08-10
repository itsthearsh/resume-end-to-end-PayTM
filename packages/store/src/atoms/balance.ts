import { atom } from "recoil";

/// All amounts are PAISE (Int). Rupee formatting belongs at the render edge.
export type WalletBalance = {
  amount: number;
  locked: number;
};

export const balanceAtom = atom<WalletBalance>({
  key: "balanceAtom",
  default: { amount: 0, locked: 0 },
});
