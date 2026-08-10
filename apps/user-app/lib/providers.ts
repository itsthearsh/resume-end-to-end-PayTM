/// Plain module, deliberately not "use server": a file with that directive may
/// only export async functions, so a const exported from one reaches the client
/// as a server-action reference rather than its value.
export const SUPPORTED_PROVIDERS = ["HDFC Bank", "Axis Bank"] as const;

export type Provider = (typeof SUPPORTED_PROVIDERS)[number];
