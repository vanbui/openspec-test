import type { ApplicationSlug } from "../application-config";

export type EmailProvider = "stub" | "resend" | "unconfigured";
export type EmailErrorName = "MAIL_INVALID_MESSAGE" | "MAIL_NOT_CONFIGURED" | "MAIL_TIMEOUT" | "MAIL_PROVIDER_FAILED";
export type EmailMessage = Readonly<{ to: string; subject: string; html: string; text: string; from?: string }>;
export type ResolvedEmailMessage = EmailMessage & Readonly<{ from: string }>;
export type EmailContext = Readonly<{ application: ApplicationSlug }>;
/** provider=stub always means simulated delivery, including on success. */
export type EmailResult = Readonly<{
  ok: boolean; provider: EmailProvider; errorName?: EmailErrorName; statusCode?: number;
}>;
export type EmailTransport = Readonly<{
  name: Exclude<EmailProvider, "unconfigured">;
  send: (message: ResolvedEmailMessage, context?: EmailContext) => Promise<EmailResult>;
}>;

/** Single ASCII addr-spec, optionally prefixed by an unquoted display name. No address lists. */
export function isMailbox(value: unknown): value is string {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 320 || /[\x00-\x1f\x7f]/.test(value)) return false;
  const display = /^[^<>@,;:\\"\[\]]+ <([^<>]+)>$/.exec(value);
  const address = display ? display[1] : value;
  const parts = address.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  return local.length > 0 && local.length <= 64 && /^[A-Za-z0-9!#$%&'*+\/=?^_`{|}~.-]+$/.test(local)
    && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..")
    && domain.length <= 253 && domain.includes(".")
    && domain.split(".").every((label) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}

export function assertEmailMessage(value: unknown): asserts value is EmailMessage {
  if (typeof value !== "object" || value === null) throw new Error("MAIL_INVALID_MESSAGE");
  const row = value as Record<string, unknown>;
  if (!isMailbox(row.to) || (row.from !== undefined && !isMailbox(row.from))
    || typeof row.subject !== "string" || /[\x00-\x1f\x7f]/.test(row.subject)
    || Buffer.byteLength(row.subject, "utf8") > 998
    || typeof row.html !== "string" || typeof row.text !== "string"
    || Buffer.byteLength(row.html, "utf8") + Buffer.byteLength(row.text, "utf8") > 1_048_576) {
    throw new Error("MAIL_INVALID_MESSAGE");
  }
}
