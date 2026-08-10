import QRCode from "qrcode";

/// Builds the URL a customer's wallet opens when they scan, and renders it to a
/// data URL so the page stays self-contained with no image route to serve.
///
/// The QR carries only the merchant id — never an amount the merchant controls
/// and never anything resembling a credential. The paying app resolves the
/// merchant and takes the amount from the customer.
export function buildPaymentUrl(merchantId: number, userAppUrl: string): string {
  const url = new URL("/pay", userAppUrl);
  url.searchParams.set("merchantId", String(merchantId));
  return url.toString();
}

export async function renderQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 260,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}
