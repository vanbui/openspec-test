---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "15"
status: complete
completed: 2026-10-25
---

# 02-15 Summary: the shared transactional mailer

Workstreams affected: **lms** (one mailer for later journeys), **csrm** and **iam** (none at runtime: nothing calls the mailer yet, and no identity or password flow sends mail in this phase).

Before this plan: amendment 7 (operator vanbui, 2026-10-24, reviewed revision `53430695`) admitted the merge of `main` (`b94c2162`) and its correction `815f8852`. The gate at the merge is in `02-MERGE-GATE.md`.

## What changed

- **`src/platform/mailer/contracts.ts`, `config.ts`, `service.ts` (Task 1, `e4222e2a`):** `createMailer` validates `to`, `subject`, `html`, `text` and an optional `from`, resolves the configured sender, and sends through an injected transport.
  - **Configuration:** `IDAMBOX_MAIL_PROVIDER` (`stub` or `resend`), `IDAMBOX_MAIL_FROM` and `IDAMBOX_MAIL_API_KEY`, as named in `docs/contract-gaps/lms-platform-delivery.md`. `stub` is the default only when `NODE_ENV` is development or test.
  - **Failure:** unset production, an invalid sender or a missing real key never fails creation or boot. Each send then returns `MAIL_NOT_CONFIGURED`.
  - **Stub:** a stub success always reports `provider: "stub"` (simulated delivery).
  - **Bounds:** single mailboxes of at most 320 UTF-8 bytes. The subject is at most 998 bytes with no control characters, so no header injection. The html and text bodies are at most 1 MiB combined.
  - **Results:** transport results are checked and closed to `MAIL_INVALID_MESSAGE`, `MAIL_NOT_CONFIGURED`, `MAIL_TIMEOUT` and `MAIL_PROVIDER_FAILED`. Nothing is logged and nothing is retried.
- **`src/platform/mailer/resend-transport.ts` (Task 2, `87a19d43`):** `createResendTransport({ apiKey, http })` makes one POST to the Resend send endpoint through an HTTP function the caller supplies. There is no default client.
  - The request carries only `from`, `to` (one element), `subject`, `html` and `text`, with Bearer authorization, and redirects are refused.
  - A 10000 ms deadline covers the request and the streamed body read, and it resolves even if the client ignores abort. At most 64 KiB is read.
  - Success needs a 2xx response whose JSON has a nonempty `id`. Provider bodies and ids are discarded.
- **`apps/backend/.env.example`:** adds the three mail keys. The provider line is commented out, so development keeps the stub default and a copied production file fails closed rather than stubbing. The executor's draft set `IDAMBOX_MAIL_PROVIDER=stub` uncommented; review changed that.
- **`docs/migration/lms/PLATFORM-DELIVERY.md`:** the mailer's configuration, the request shape, the result codes and at-least-once delivery. Retry and idempotency belong to the calling job. Storage is documented by 02-16.

Progress observations 32 (Task 1) and 33 (Task 2) are in the batch manifest (`847b0dd3`, `c62749ad`). `--approved` and `--implementation 02-15` pass.

## Targeted results

- `platform-mailer.unit`: 7 / 7. Covers stub tracer, approved keys and defaults, missing and invalid configuration, address and header refusal, exact UTF-8 boundaries, concurrent isolation and closed transport results.
- `platform-mailer-provider.unit`: 10 / 10. Covers request shape and no retry, no HTTP without configuration, rejections, bounded JSON, the byte cap across chunks, sanitized exceptions, a deadline when the client ignores abort and a stalled read, and concurrent isolation.
- No network call, real key or live delivery. Provider tests use injected HTTP doubles only.

## Standing gate

At `c62749ad` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend (`pnpm --dir apps/backend test`) | **3,171 passed, 0 failed, 17 skipped** (3,188; 2 h 9 min) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (59.9 min) |
| Phase 8 performance | **11 / 11** within budget; samples `evidence/02-15-perf-desktop-c62749ad.json` |

Against the merge gate, all 33 backend failures are gone, so the amendment-7 correction holds in the full suite, and the E2E flake did not recur. The skips are the PostgreSQL variants, unchanged from 02-14. `git status` was clean after the run.

Gate: **pass**.

## Deviations

- Executor runs on this Windows host must close stdin (`codex exec … < /dev/null`). Otherwise the run waits for input with no output. The first Task 1 run stalled that way for about an hour, wrote nothing and was stopped.
- `.env.example` provider line, as above.
