import type { MailHttp } from "./resend-transport";

/**
 * MailHttp over the runtime's fetch, looked up at call time so test doubles and network traps apply.
 * No logging, retries or body reads here: the Resend transport owns timeout, size limit and diagnostics.
 */
export const fetchMailHttp: MailHttp = async (url, init) => {
  const response = await globalThis.fetch(url, {
    method: init.method, headers: { ...init.headers }, body: init.body, signal: init.signal, redirect: init.redirect,
  });
  return { status: response.status, body: response.body };
};
