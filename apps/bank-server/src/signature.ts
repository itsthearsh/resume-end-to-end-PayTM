import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-webhook-signature";

export function sign(body: string | Buffer, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

/// Used on the inbound payout instruction. The bank must not act on a payout
/// request just because it arrived on the right port.
export function verifySignature(
  rawBody: Buffer,
  providedSignature: string | undefined,
  secret: string
): boolean {
  if (!providedSignature) return false;

  const expected = Buffer.from(sign(rawBody, secret), "hex");
  const provided = Buffer.from(providedSignature.trim().replace(/^sha256=/i, ""), "hex");

  if (provided.length === 0 || provided.length !== expected.length) return false;

  return timingSafeEqual(expected, provided);
}
