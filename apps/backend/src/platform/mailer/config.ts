import { isMailbox, type EmailProvider } from "./contracts";

export type MailEnvironment = Readonly<Record<string, string | undefined>>;
export type MailConfig = Readonly<{
  provider: EmailProvider; from?: string; apiKey?: string; errorName?: "MAIL_NOT_CONFIGURED";
}>;

/** Configuration is resolved at service creation; unavailable mail never prevents boot. */
export function readMailConfig(environment: MailEnvironment = process.env): MailConfig {
  const raw = environment.IDAMBOX_MAIL_PROVIDER
    ?? (["development", "test"].includes(environment.NODE_ENV ?? "") ? "stub" : undefined);
  const provider = raw === "stub" || raw === "resend" ? raw : "unconfigured";
  const from = environment.IDAMBOX_MAIL_FROM;
  const apiKey = provider === "resend" ? environment.IDAMBOX_MAIL_API_KEY : undefined;
  if (provider === "unconfigured" || (from !== undefined && !isMailbox(from))
    || (provider === "resend" && (!apiKey?.trim() || /[\x00-\x1f\x7f]/.test(apiKey)))) {
    return Object.freeze({ provider, errorName: "MAIL_NOT_CONFIGURED" });
  }
  return Object.freeze({ provider, from, apiKey });
}
