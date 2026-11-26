import { readMailConfig, type MailEnvironment } from "./config";
import { assertEmailMessage, isMailbox, type EmailContext, type EmailMessage, type EmailResult, type EmailTransport } from "./contracts";
import { fetchMailHttp } from "./fetch-http";
import { createResendTransport, type MailHttp } from "./resend-transport";

export const stubEmailTransport: EmailTransport = Object.freeze({
  name: "stub",
  async send(): Promise<EmailResult> { return { ok: true, provider: "stub" }; },
});

/** Creation never sends: the Resend transport calls HTTP only from send (lms-platform-delivery). */
function resolveTransport(config: ReturnType<typeof readMailConfig>, http: MailHttp | undefined): EmailTransport | undefined {
  if (config.provider === "stub") return stubEmailTransport;
  if (config.provider === "resend" && !config.errorName) return createResendTransport({ apiKey: config.apiKey, http: http ?? fetchMailHttp });
  return undefined;
}

export function createMailer(options: Readonly<{ environment?: MailEnvironment; transport?: EmailTransport; http?: MailHttp }> = {}) {
  const config = readMailConfig(options.environment);
  const transport = options.transport ?? resolveTransport(config, options.http);
  return Object.freeze({
    async send(message: EmailMessage, context?: EmailContext): Promise<EmailResult> {
      const failure = (errorName: NonNullable<EmailResult["errorName"]>): EmailResult => ({ ok: false, provider: config.provider, errorName });
      try { assertEmailMessage(message); } catch { return failure("MAIL_INVALID_MESSAGE"); }
      const from = message.from ?? config.from;
      if (config.errorName || !isMailbox(from) || !transport || transport.name !== config.provider) {
        return failure("MAIL_NOT_CONFIGURED");
      }
      const composed = Object.freeze({ to: message.to, subject: message.subject, html: message.html, text: message.text, from });
      const appContext = context === undefined ? undefined : Object.freeze({ application: context.application });
      try {
        const result = await transport.send(composed, appContext);
        if (!result || result.provider !== config.provider || typeof result.ok !== "boolean"
          || (result.statusCode !== undefined && (!Number.isInteger(result.statusCode) || result.statusCode < 100 || result.statusCode > 599))) {
          return failure("MAIL_PROVIDER_FAILED");
        }
        const status = result.statusCode === undefined ? {} : { statusCode: result.statusCode };
        if (result.ok) {
          if (result.errorName !== undefined || (result.statusCode !== undefined && (result.statusCode < 200 || result.statusCode >= 300))) {
            return failure("MAIL_PROVIDER_FAILED");
          }
          return { ok: true, provider: config.provider, ...status };
        }
        const errorName = result.errorName;
        return { ok: false, provider: config.provider, ...status,
          errorName: errorName === "MAIL_TIMEOUT" || errorName === "MAIL_NOT_CONFIGURED" || errorName === "MAIL_INVALID_MESSAGE"
            ? errorName : "MAIL_PROVIDER_FAILED" };
      } catch { return failure("MAIL_PROVIDER_FAILED"); }
    },
  });
}
export type Mailer = ReturnType<typeof createMailer>;
