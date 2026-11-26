---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "13"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-03"]
---

# 08-13 Summary: Resend transport wired; malformed LMS_PUBLIC_URL warned at boot

Closes review A-CR-01 (operator decision d: Resend, already approved by `lms-platform-delivery.md`) and A-IN-03.

## What changed

- New `apps/backend/src/platform/mailer/fetch-http.ts`: `fetchMailHttp`, a `MailHttp` over `globalThis.fetch` looked up at call time (method, headers, body, signal, `redirect: "error"`), returning status and the web stream body. No logging, retries or body reads.
- `service.ts`: `createMailer({ environment, transport, http })` resolves `options.transport`, else the stub for `stub`, else `createResendTransport({ apiKey, http: options.http ?? fetchMailHttp })` for a fully configured `resend`, else nothing. Creation makes no HTTP call. `send` is unchanged.
- `lms/exam/config.ts`: `EXAM_PUBLIC_URL_WARNING` and `examPublicUrlWarning(environment)`, built on `readExamConfig`; `src/index.ts` logs it with `strapi.log.warn` when LMS is enabled. The value is never echoed.
- `token-service.ts`, `resend-transport.ts` and `pnpm-lock.yaml` unchanged. No SDK added. The approved Issue rule (mail after commit; 503 with the new link committed) is unchanged; refusing a send before the transaction was not taken (it would widen the record) and is listed for 08-20.

## Tests

- New `lms-exam-link-mail.integration` (SQLite): with the three mail variables in `process.env` and a `globalThis.fetch` double that answers only `https://api.resend.com/emails` and passes every other URL to the runtime's `LMS_TEST_NETWORK_FORBIDDEN` trap, `issueExamLink` with no injected mailer posts once with `Bearer test-only-key`, the subject and a 43-character `/exam/` link in text and html; that token opens the session (200). A provider 500 gives 503, the new token opens the session, the earlier one is 404. No captured stdout/stderr line contains the key or either token.
- `platform-mailer-provider.unit`: composition over injected HTTP (creation makes no call), default `fetchMailHttp` with a stubbed fetch (`redirect: "error"`, an `AbortSignal`, fetch restored), stub/unconfigured/explicit-transport results unchanged, broken key or sender is `MAIL_NOT_CONFIGURED` with no call, no private value in failures.
- `lms-exam-token.unit`: the warning for every malformed sample, never containing it; null for valid or unset origins.

## Deviation (recorded)

Two existing cases asserted the old behaviour, that a complete Resend configuration with no transport is `MAIL_NOT_CONFIGURED` (`platform-mailer-provider.unit` line 54, `platform-mailer.unit` line 55). Both now use HTTP doubles. Before the second was changed, one run of `platform-mailer.unit` reached the real runtime fetch, because unit tests have no network trap: one HTTPS request to the Resend API with the dummy value `fixture-key`, sender `sender@example.test` and recipient `reader@example.test`. No real key, address or link was sent. Every test that composes a Resend mailer now injects HTTP or stubs fetch.

## Validation (targeted)

| Check | Result |
|---|---|
| backend build steps, `tsc`, tests `tsc` | pass |
| `platform-mailer-provider.unit` + `platform-mailer.unit` + `lms-exam-token.unit` | 28/28 |
| `lms-exam-link-mail.integration` + `lms-exam-links.integration` | 9 passed, 0 failed, 1 skipped (exam link lifecycle on PostgreSQL), which then passed on the disposable PostgreSQL gate during 08-17 |
| gate: `createResendTransport(` in service.ts | 1 (>= 1) |
| frozen: lockfile, token-service, resend-transport | unchanged |

`createMailer` has one production caller (`issueExamLink`), so no other suite is reached. Not run: authorization matrices, CSRM, the CSRM performance spec, the full backend suite.
