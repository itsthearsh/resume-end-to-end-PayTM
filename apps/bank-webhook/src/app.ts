import express from "express";
import { webhookRouter } from "./webhook";
import { offRampRouter } from "./offramp";

// Note the absence of app.use(express.json()): the webhook route needs the raw
// bytes for HMAC verification and mounts its own parser.
export function createApp() {
  const app = express();

  app.get("/health", (_req, res) => {
    res.json({ service: "bank-webhook", status: "ok" });
  });

  app.use(webhookRouter);
  app.use(offRampRouter);

  return app;
}
