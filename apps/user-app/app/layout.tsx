import type { Metadata } from "next";
import { StoreProvider } from "@repo/store/provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wallet",
  description: "User wallet — add money, send, withdraw",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
