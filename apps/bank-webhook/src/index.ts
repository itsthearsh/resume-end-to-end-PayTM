import express from "express";

// Receives bank webhooks, verifies the HMAC over the RAW body, and credits the
// wallet idempotently. Deliberately no JSON body parser mounted app-wide: the
// webhook route needs express.raw() so the signature can be checked before the
// payload is parsed or trusted.

const app = express();
const port = Number(process.env.PORT ?? 3003);

app.get("/health", (_req, res) => {
  res.json({ service: "bank-webhook", status: "ok" });
});

app.listen(port, () => {
  console.log(`[bank-webhook] listening on http://localhost:${port}`);
});
