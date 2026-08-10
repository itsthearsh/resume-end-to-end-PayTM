import express from "express";
import { webhookRouter } from "./webhook";

// Note the absence of app.use(express.json()): the webhook route needs the raw
// bytes for HMAC verification and mounts its own parser.
export function createApp() {
  const app = express();

  app.get("/health", (_req, res) => {
    res.json({ service: "bank-webhook", status: "ok" });
  });

  app.use(webhookRouter);

  return app;
}
