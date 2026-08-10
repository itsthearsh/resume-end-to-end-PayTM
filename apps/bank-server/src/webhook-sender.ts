import { createHmac } from "node:crypto";
import { config } from "./config";

// The bank is a separate deployable; the shared secret is the contract, not the
// code. Signing is three lines, so it lives here rather than in a shared package
// that would couple this dummy to the wallet's internals.
function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 250;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/// Notifies the wallet that an on-ramp settled. THIS is what moves money — the
/// browser redirect that follows is cosmetic (rule 6).
///
/// Retries are safe because the receiver is idempotent on the token: a duplicate
/// delivery is answered with 200 "Already processed" and credits nothing.
export async function sendSettlementWebhook(token: string, amount: number): Promise<boolean> {
  // Sign the exact bytes that go on the wire. Re-serializing anywhere between
  // here and the socket would invalidate the digest.
  const body = JSON.stringify({ token, amount });
  const signature = sign(body, config.BANK_WEBHOOK_SECRET);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(config.WEBHOOK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": signature,
        },
        body,
      });

      if (res.ok) {
        console.log(`[bank-server] webhook accepted for ${token} (attempt ${attempt})`);
        return true;
      }

      // 4xx means the wallet rejected the payload itself — a bad signature,
      // an unknown token, an amount that disagrees. Retrying cannot fix that.
      if (res.status >= 400 && res.status < 500) {
        console.error(
          `[bank-server] webhook rejected for ${token}: ${res.status} ${await res.text()}`
        );
        return false;
      }

      console.warn(`[bank-server] webhook attempt ${attempt} got ${res.status}, retrying`);
    } catch (err) {
      console.warn(`[bank-server] webhook attempt ${attempt} failed to send`, err);
    }

    if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS * attempt);
  }

  // The transaction stays Processing on the wallet side, which is the correct
  // resting state for "the bank took the money but we never heard back".
  console.error(`[bank-server] webhook undelivered for ${token} after ${MAX_ATTEMPTS} attempts`);
  return false;
}
