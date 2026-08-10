import express from "express";
import { netbankingRouter } from "./netbanking";
import { payoutRouter } from "./payout";

// DUMMY BANK. It has no database access by design: it never learns who owns a
// token, and it cannot credit anything. All it does is collect a click and send
// a signed notification to the wallet.
export function createApp() {
  const app = express();

  app.get("/health", (_req, res) => {
    res.json({ service: "bank-server", status: "ok" });
  });

  app.use(netbankingRouter);
  app.use(payoutRouter);

  return app;
}
