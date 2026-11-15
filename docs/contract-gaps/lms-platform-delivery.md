# Platform mail and private-file delivery contracts

Affected workstreams: **csrm, lms**; **iam** for preserved identity/boot isolation. Status: **PROPOSED; pending whole-batch approval**.

Operator directions from vanbui on 2026-10-23 revise this still-pending batch, not approval. Direction 4 replaces the six private-storage environment settings outright; nothing is deployed. Delivery remains behind unchanged app/function-api/record-scope policies; the general user-bearer strategy supplies trusted identity, never object-key authority. Root `LICENSE` at `afce3c60` clears EdBright source porting with Dylan Bui authorisation to BProton Pty Ltd; no source font assets are included.

## Mail contract and configuration

Curate only `$LMS_SOURCE/apps/backend/src/services/email/transport.ts` message/result/transport seam. Typed EmailMessage carries to/subject/html/text/from optional at caller; resolve from before send. EmailResult carries ok/provider/closed sanitized errorName/statusCode; a stub result explicitly says provider=stub and represents simulated delivery. No source sender defaults, credentials, identity/enrolment/password flows, alert integrations or new public mail API.

IDAMBOX_MAIL_PROVIDER=stub|resend (stub default development/test; unset production is unconfigured), IDAMBOX_MAIL_FROM (valid single mailbox, <=320 UTF-8 bytes), IDAMBOX_MAIL_API_KEY (required only real provider, never logged). Invalid/missing real configuration leaves boot nonfatal but send fails MAIL_NOT_CONFIGURED; never successful no-op. Validate recipient <=320 bytes, subject <=998 bytes and combined html/text <=1 MiB; reject CR/LF headers and malformed address. Provider-compatible adapter uses injected HTTP transport, bounded 10000ms timeout, 64KiB response read limit, no automatic retries and sanitized bounded codes (MAIL_INVALID_MESSAGE, MAIL_NOT_CONFIGURED, MAIL_TIMEOUT, MAIL_PROVIDER_FAILED). No new SDK dependency. Expose no recipient/provider body/token in diagnostics. Per-message context is immutable; concurrency cannot mix senders/recipients. Job callers own any idempotent durable retry; sending mail is at-least-once, never promised exactly-once.

## Single private provider and exact configuration map

Generalize existing one-upload-plugin registration and port. Operator vanbui's direction 4 (2026-10-23) supersedes P2-21's backward-compatible-input wording: replace these six settings outright. No legacy input is accepted, even if empty, equal to the replacement, or specific to an inactive provider. Before defaults or provider installation, presence of any legacy key fails boot with a bounded message naming that key and its replacement key only, never either value. A stale local environment must never silently fall back to defaults.

| Replacement setting | Removed setting (boot rejection only) |
|---|---|
| IDAMBOX_PRIVATE_STORAGE | CSRM_ATTACHMENT_STORAGE |
| IDAMBOX_PRIVATE_LOCAL_DIR | CSRM_ATTACHMENT_LOCAL_DIR |
| IDAMBOX_PRIVATE_S3_BUCKET | CSRM_ATTACHMENT_S3_BUCKET |
| IDAMBOX_PRIVATE_S3_REGION | CSRM_ATTACHMENT_S3_REGION |
| IDAMBOX_PRIVATE_S3_KMS_KEY_ID | CSRM_ATTACHMENT_S3_KMS_KEY_ID |
| IDAMBOX_PRIVATE_S3_ENDPOINT | CSRM_ATTACHMENT_S3_ENDPOINT |

Provider local|s3 only. Development requires NODE_ENV and CSRM_ENVIRONMENT both development; preserves .tmp/attachments local default, ap-southeast-2 S3 region default. Elsewhere unconfigured storage leaves attachments unavailable rather than crashing unrelated boot; malformed/incomplete explicit configuration still fails. Keep CSRM_ATTACHMENT_SCANNER, CSRM_CLAMAV_HOST, CSRM_CLAMAV_PORT, CSRM_CLAMAV_TIMEOUT_MS, size/quarantine policy and CSRM_ENVIRONMENT unchanged and CSRM-owned. No new storage credential env keys: existing provider chain supplies credentials. Keep `csrm.attachments` compatibility config key and boot boundary. Install provider once regardless of app flags; no app can replace the singleton later.

Local root must be outside Strapi public folder, private permissions and generated-key validation retained. S3 requires bucket/KMS key, HTTPS endpoint outside exact development key, private provider, no public baseUrl and no public-read ACL; preserve encryption/signing controls. Empty upload content-API routes at register time and fail boot if that cannot be done. No new public upload, object or LMS file API.

## Namespaces, ownership and byte delivery

No upload-file schema delta or IdamBoxUser relation delta is proposed. Expected owner is trusted application context from an authorized domain service, not a caller-provided object key. New local keys use `<application>/<opaque-generated-key>` under the private root; new S3 keys use `<application>/files/<opaque-generated-key>`. Existing CSRM .tmp/attachments flat keys and csrm/attachments S3 root remain readable only through the CSRM adapter, without renaming data. Any future persisted owner metadata beyond existing keys/domain references requires another approval; do not silently add upload schema fields. Key namespace is necessary but never sufficient authorization. Reject decoded traversal, separators/encoding ambiguity and foreign namespaces before any byte read. Retain CSRM grant/record checks, quarantine/scan and size policy before shared storage access. Another application's key is no access grant.

Shared put/read/remove port and server-mediated send require trusted expected application; closed errors map back to unchanged CSRM attachment vocabulary. Keep response headers/filename handling, presigned read TTL 60 seconds, HTTPS-only signed remote URL validation, redirect refusal and existing 60000ms read timeout and 26214400-byte (25 MiB) read cap from attachment-policy, without widening. Object transport injected; no real S3/mail call in execution. Preserve all CSRM scan/download refusal behavior. No new content type, JDL or specification change in this record.

## Migration, restart, rollback, tests and compatibility

Deploy shared config/registration and all tracked setting renames together; reject leftover legacy environment keys before defaults or provider installation, retaining existing object keys, root paths and file bytes across restart. At execution time after approval, the operator/orchestrator renames the six keys in local git-ignored environment files before boot; the executor never reads or prints those files or their values. No local environment file is changed in this batch. No data relocation or source migration. Rollback stops writes, reconciles any new namespace usage and returns CSRM wrappers/settings coherently, including an operator/orchestrator-managed reverse environment-key rename for the restored revision without reading or printing values; old code may not serve other application's new namespaces, which remain private and retained until forward repair. Never delete private objects to roll back. Mail rollback restores previous caller adapter without replaying uncertain sends. Real configuration errors remain bounded and nonfatal for mail; legacy storage key presence and malformed/incomplete explicit storage configuration are boot-fatal to protect privacy.

Unit tests cover each of the six legacy keys present alone, empty, alongside an equal or different replacement, and for an inactive provider: every case fails before defaults/provider registration and names the replacement without leaking sentinel values. Replacement-only tests cover development local `.tmp/attachments`, default S3 region `ap-southeast-2`, unavailable storage elsewhere, and malformed/incomplete explicit configuration. Retain tests for local/public path refusal, S3 privacy/encryption doubles, singleton registration, disabled public routes, unavailable behavior, mailbox validation/timeouts/body bounds/sanitization, simulated provider and concurrent messages. Orchestrator integrations cover legacy reads, cross-app zero-byte denial through actual authorized service seam, preserved scanning/headers and both local/provider-double delivery. Full backend/CSRM standing gate remains pending; no live delivery or object requests are authorized by tests.

## Exact affected paths by implementation plan

Proposed scope only; no implementation changes occur here. Paths are bound by the pending manifest, with overlapping paths covered in every owning plan.

### 02-15

- `apps/backend/src/platform/mailer/contracts.ts`
- `apps/backend/src/platform/mailer/config.ts`
- `apps/backend/src/platform/mailer/service.ts`
- `apps/backend/tests/platform-mailer.unit.test.ts`
- `apps/backend/src/platform/mailer/resend-transport.ts`
- `apps/backend/tests/platform-mailer-provider.unit.test.ts`
- `apps/backend/.env.example`
- `docs/migration/lms/PLATFORM-DELIVERY.md`

### 02-16

- `apps/backend/src/platform/files/config.ts`
- `apps/backend/src/platform/files/register-storage.ts`
- `apps/backend/src/csrm/files/register-attachment-storage.ts`
- `apps/backend/tests/platform-storage-config.unit.test.ts`
- `apps/backend/tests/platform-storage-registration.unit.test.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/csrm/files/attachment-config.ts`
- `apps/backend/src/platform/files/private-local-provider.ts`
- `apps/backend/src/csrm/files/private-local-provider.ts`
- `apps/backend/.env.example`
- `apps/backend/config/plugins.ts`
- `apps/backend/scripts/lms-benchmark/cli.mjs`
- `apps/backend/tests/attachment-config.unit.test.ts`
- `apps/backend/tests/attachment-extraction.unit.test.ts`
- `apps/backend/tests/attachment-storage.unit.test.ts`
- `apps/backend/tests/harness-environment.integration.test.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/backend/tests/helpers/iam-process-runner.ts`
- `apps/backend/tests/helpers/strapi-http-harness.ts`
- `apps/backend/tests/iam-database-invariants.integration.test.ts`
- `apps/backend/tests/iam-identity.integration.test.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/tests/iam-ownership.integration.test.ts`
- `apps/backend/tests/iam-scim-auth.integration.test.ts`
- `apps/backend/tests/iam-scim-patch.integration.test.ts`
- `apps/backend/tests/iam-scim-query.integration.test.ts`
- `apps/backend/tests/iam-scim-token.integration.test.ts`
- `apps/backend/tests/iam-service-isolation.integration.test.ts`
- `apps/backend/tests/iam-source-registration.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.integration.test.ts`
- `apps/backend/tests/lms-benchmark.unit.test.ts`
- `apps/csrm/playwright.config.ts`

### 02-17

- `apps/backend/src/platform/files/storage-port.ts`
- `apps/backend/src/platform/files/namespace.ts`
- `apps/backend/tests/platform-storage.unit.test.ts`
- `apps/backend/tests/platform-storage-isolation.integration.test.ts`
- `apps/backend/src/csrm/files/storage-port.ts`
- `apps/backend/src/platform/files/send-stored-file.ts`
- `apps/backend/src/csrm/files/send-stored-file.ts`
- `apps/backend/tests/platform-storage-provider.unit.test.ts`
- `apps/backend/tests/platform-storage-delivery.integration.test.ts`
- `docs/migration/lms/PLATFORM-DELIVERY.md`

### 02-18

- `scripts/lms/verify-phase2-evidence.mjs`
- `scripts/lms/verify-phase2-evidence.test.mjs`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md`
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`
- `docs/adr/0009-swappable-design-tokens.md`
