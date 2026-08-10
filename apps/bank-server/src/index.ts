import express from "express";

// DUMMY BANK. Serves the fake netbanking page and sends signed webhooks.
// Nothing here touches the wallet database — money is only credited by the
// webhook receiver, never by this service or by a browser redirect.

const app = express();
const port = Number(process.env.PORT ?? 3002);

app.get("/health", (_req, res) => {
  res.json({ service: "bank-server", status: "ok" });
});

app.listen(port, () => {
  console.log(`[bank-server] listening on http://localhost:${port}`);
});
