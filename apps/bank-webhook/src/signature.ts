import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-webhook-signature";

/// HMAC-SHA256 over the RAW request bytes. Signing a re-serialized object would
/// break the moment key order or whitespace differed from what the bank sent.
export function signPayload(rawBody: Buffer, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySignature(
  rawBody: Buffer,
  providedSignature: string | undefined,
  secret: string
): boolean {
  if (!providedSignature) return false;

  const expected = Buffer.from(signPayload(rawBody, secret), "hex");
  // Buffer.from silently truncates invalid hex, so a malformed header lands on
  // the length check below rather than throwing.
  const provided = Buffer.from(providedSignature.trim().replace(/^sha256=/i, ""), "hex");

  // timingSafeEqual throws on length mismatch, so compare lengths first. Length
  // is not a secret — the digest size is fixed and public.
  if (provided.length === 0 || provided.length !== expected.length) return false;

  return timingSafeEqual(expected, provided);
}
