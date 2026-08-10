const MESSAGES: Record<string, { text: string; tone: string }> = {
  success: {
    text: "Bank confirmed the transfer. Your balance is updated.",
    tone: "bg-emerald-50 text-emerald-700",
  },
  cancelled: {
    text: "You cancelled at the bank. Nothing was charged.",
    tone: "bg-slate-100 text-slate-700",
  },
  pending: {
    text: "The bank could not confirm yet. This transfer stays pending until it does.",
    tone: "bg-amber-50 text-amber-800",
  },
};

/// Reports what the webhook already decided. This banner never reflects a credit
/// on its own — the redirect that produced it carries no authority (rule 6).
export function OnRampStatusBanner({ status }: { status?: string }) {
  const message = status ? MESSAGES[status] : undefined;
  if (!message) return null;

  return <div className={`mb-6 rounded-lg px-4 py-3 text-sm ${message.tone}`}>{message.text}</div>;
}
