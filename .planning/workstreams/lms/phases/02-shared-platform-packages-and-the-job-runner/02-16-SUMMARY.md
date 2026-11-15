---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "16"
status: complete
completed: 2026-10-25
---

# 02-16 Summary: shared private storage and the storage-setting rename

Workstreams affected: **csrm** (attachments now use the shared storage, and the six storage settings are renamed; scanning is unchanged), **lms** (one private store for later media), **iam** (test helpers only).

## What changed

- **Shared config and registration (Task 1, `5214b8fe`): `src/platform/files/config.ts` and `register-storage.ts`.**
  - **Legacy keys:** if any of the six removed settings is present, boot refuses before any default is read, the plugin is touched or anything is registered. This holds even when the setting is empty, sits beside an equal or different replacement, or belongs to the inactive provider. The removed settings are `CSRM_ATTACHMENT_STORAGE`, `_LOCAL_DIR`, `_S3_BUCKET`, `_S3_REGION`, `_S3_KMS_KEY_ID` and `_S3_ENDPOINT`. The message names only the removed and replacement keys. There is no fallback.
  - **Defaults:** `IDAMBOX_PRIVATE_*` keeps `.tmp/attachments` in development and `ap-southeast-2` for S3. Elsewhere, unconfigured storage is unavailable.
  - **Refusals:** a local root inside the public folder, an http endpoint outside development, incomplete S3, a `baseUrl`, an ACL header, missing SSE-KMS, a wrong bucket, key or region, and signing other than 60 s.
  - **Registration:** the upload content-API routes are unmounted, the private local provider is installed once, and any mutation failure fails closed with no retry.
  - CSRM keeps `registerAttachmentStorage` and `attachmentUploadPluginConfig` as adapters over the shared module, with its own error type.
- **Boot and rename (Task 2, `941e617d`).**
  - `src/index.ts` installs the shared storage once, after CSRM's AI, attachment and scanner validation and before identity and grant registration. `config/plugins.ts` takes the S3 block from the shared config.
  - The generic private local provider moved to `src/platform/files/private-local-provider.ts`, and CSRM re-exports it. Existing `csrm_` keys stay valid, because `csrm_` followed by 32 hex characters is a subset of the plugin key pattern. The URL prefix, the 0700 and 0600 modes and no-overwrite writes are unchanged.
  - Every tracked use of the six settings in the plan's files now uses `IDAMBOX_PRIVATE_*`, with every assertion's meaning kept. Those files are the example environment, plugin config, benchmark CLI, Playwright config and 18 backend tests and helpers.
  - `CSRM_ATTACHMENT_SCANNER`, `CSRM_CLAMAV_*` and `CSRM_ENVIRONMENT` are unchanged. Tracked Keycloak flags stay false.
- **Companion (`3fdef6cf`, off every plan's coverage):** `tests/ai-run-boot.unit.test.ts` and `tests/keycloak-provisioning.unit.test.ts`. Their fake upload provider's `extend()` now merges the supplied methods, as Strapi 5.51's own `extend` does (`Object.assign(this, obj)`).

Progress observations 34 and 35 are recorded (`17e27b2b`, `d4b12416`). `--implementation 02-17` passes.

### Review findings

- **Fixed: production S3 boot would always have been refused.** The executor's Task 1 required the aws-s3 provider's `isPrivate()` to be true. In `@strapi/provider-upload-aws-s3`, `isPrivate()` is `params.ACL === "private"`. The approved configuration sends no ACL, because a bucket with ACLs disabled refuses one, so the check could never pass. S3 privacy is now proven by the configuration itself, and a test models the real provider.
- **Reverted: the backend README.** The README still documents the old storage names. A companion edit was reverted (`41c3fc1c`, then `75a69c5d`), because `apps/backend/README.md` is covered by 02-07, which is recorded. It needs an operator amendment, and it is listed in `STATE.md`.

## Local environment

Operator vanbui renamed the six keys in the git-ignored local environment files before the gate. The session never read those files: a local hook refuses any shell access to `.env` files.

## Targeted results

Storage config, registration, attachment config, storage, extraction and benchmark unit suites: 205 passed, 0 failed, 1 skipped (a POSIX-mode check on Windows). After the companion: `ai-run-boot` and `keycloak-provisioning` 34 / 34.

## Standing gate

At `d4b12416` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend | **3,268 passed, 3 failed, 17 skipped** (3,288) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (1.1 h) |
| Phase 8 performance | **11 / 11**; samples `evidence/02-16-perf-desktop-d4b12416.json` |

The three backend failures all come from one cause: the two boot unit suites' fake `extend()` dropped the private provider's methods. The companion `3fdef6cf` fixes them, and both suites pass alone (34 / 34). The full backend suite runs again at the 02-17 gate. E2E boots real Strapi with the shared storage on the renamed settings, and every attachment journey passes. `git status` was clean after the run.

Gate: **pass**, with the three fake-provider failures fixed by companion `3fdef6cf`; full-suite confirmation comes at 02-17.
