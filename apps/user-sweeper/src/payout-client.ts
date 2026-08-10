import { createHmac } from "node:crypto";

/// Sends a signed payout instruction to the bank. The bank replies 202 and
/// reports the real outcome later over its own signed webhook, so a true return
/// here means "the bank accepted the instruction", never "the money moved".
export async function sendPayoutInstruction(
  bankServerUrl: string,
  secret: string,
  payout: { token: string; amount: number; bankAccount: string }
): Promise<boolean> {
  const body = JSON.stringify(payout);
  const signature = createHmac("sha256", secret).update(body, "utf8").digest("hex");

  try {
    const res = await fetch(new URL("/payout", bankServerUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-webhook-signature": signature },
      body,
    });

    if (!res.ok) {
      console.error(`  instruction rejected for ${payout.token}: ${res.status}`);
      return false;
    }

    return true;
  } catch (err) {
    console.error(`  instruction failed to send for ${payout.token}`, err);
    return false;
  }
}
