import { assertEmailMessage, isMailbox, type EmailResult, type EmailTransport, type ResolvedEmailMessage } from "./contracts";

export const MAIL_TIMEOUT_MS = 10_000;
export const MAIL_RESPONSE_LIMIT_BYTES = 65_536;

type ResponseReader = Readonly<{
  read: () => Promise<{ done: boolean; value?: Uint8Array }>;
  cancel: () => Promise<void>; releaseLock: () => void;
}>;
export type MailHttp = (url: string, init: Readonly<{
  method: "POST"; headers: Readonly<Record<string, string>>; body: string;
  signal: AbortSignal; redirect: "error";
}>) => Promise<Readonly<{ status: number; body: Readonly<{ getReader: () => ResponseReader }> | null }>>;

/** HTTP must be supplied explicitly; creation never sends mail or accesses the network. */
export function createResendTransport(options: Readonly<{ apiKey?: string; http: MailHttp }>): EmailTransport {
  const { apiKey, http } = options;
  return Object.freeze({
    name: "resend",
    async send(message: ResolvedEmailMessage): Promise<EmailResult> {
      const failure = (errorName: NonNullable<EmailResult["errorName"]>, statusCode?: number): EmailResult => ({
        ok: false, provider: "resend", errorName, ...(statusCode === undefined ? {} : { statusCode }),
      });
      try { assertEmailMessage(message); } catch { return failure("MAIL_INVALID_MESSAGE"); }
      if (!isMailbox(message.from) || !apiKey?.trim() || /[\x00-\x1f\x7f]/.test(apiKey) || typeof http !== "function") {
        return failure("MAIL_NOT_CONFIGURED");
      }
      const body = JSON.stringify({ from: message.from, to: [message.to], subject: message.subject, html: message.html, text: message.text });
      const controller = new AbortController();
      let timedOut = false;
      let statusCode: number | undefined;
      let reader: ResponseReader | undefined;
      let complete = false;
      const cancel = () => {
        // Cleanup must not delay the result, even if the injected HTTP ignores abort/cancel.
        try { void reader?.cancel().catch(() => undefined); } catch { /* no provider diagnostics */ }
      };
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<EmailResult>((resolve) => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve(failure("MAIL_TIMEOUT", statusCode));
          controller.abort();
          cancel();
        }, MAIL_TIMEOUT_MS);
      });
      const attempt = async (): Promise<EmailResult> => {
        try {
          const response = await http("https://api.resend.com/emails", {
            method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body, signal: controller.signal, redirect: "error",
          });
          reader = response.body?.getReader();
          if (timedOut) return failure("MAIL_TIMEOUT", statusCode);
          if (!Number.isInteger(response.status) || response.status < 100 || response.status > 599) return failure("MAIL_PROVIDER_FAILED");
          statusCode = response.status;
          if (statusCode < 200 || statusCode >= 300 || !reader) return failure("MAIL_PROVIDER_FAILED", statusCode);
          const chunks: Buffer[] = [];
          let bytes = 0;
          while (true) {
            const chunk = await reader.read();
            if (timedOut) return failure("MAIL_TIMEOUT", statusCode);
            if (chunk.done) { complete = true; break; }
            if (!(chunk.value instanceof Uint8Array)) return failure("MAIL_PROVIDER_FAILED", statusCode);
            bytes += chunk.value.byteLength;
            if (bytes > MAIL_RESPONSE_LIMIT_BYTES) return failure("MAIL_PROVIDER_FAILED", statusCode);
            chunks.push(Buffer.from(chunk.value));
          }
          const result: unknown = JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
          if (typeof result !== "object" || result === null || Array.isArray(result)
            || !("id" in result) || typeof result.id !== "string" || !result.id.trim()) {
            return failure("MAIL_PROVIDER_FAILED", statusCode);
          }
          return { ok: true, provider: "resend", statusCode };
        } catch { return failure(timedOut ? "MAIL_TIMEOUT" : "MAIL_PROVIDER_FAILED", statusCode); }
        finally {
          if (!complete) cancel();
          try { reader?.releaseLock(); } catch { /* a timed-out read may still hold its lock */ }
        }
      };
      try { return await Promise.race([deadline, attempt()]); }
      finally {
        clearTimeout(timer);
        if (!complete) controller.abort();
      }
    },
  });
}
