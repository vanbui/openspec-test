---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "17"
status: complete
completed: 2026-10-25
---

# 02-17 Summary: namespace-isolated private files and shared delivery

Workstreams affected: **csrm** (attachments run on the shared port in a compatibility mode, with unchanged behaviour), **lms** (private files and delivery are ready for later media, and isolated from CSRM's).

## What changed

- **Storage port (Task 1, `138323a8`): `src/platform/files/namespace.ts` and `storage-port.ts`.**
  - **Application context:** `createPrivateFileStorage` takes its expected application from trusted server code and never from a request.
  - **Keys:** new keys are `<application>/<32 hex>` locally and `<application>/files/<32 hex>` on S3, with an allowed extension.
  - **Refusals:** only canonical, unencoded keys inside the expected namespace are accepted. A foreign, legacy, traversal or percent-encoded key is refused before the transport is looked up. So is any ownership, filename, URL or provider metadata on `put`.
  - **Errors and rollback:** new consumers get closed `PrivateStorageError` codes. A failed record write removes the bytes just written.
  - **CSRM:** `csrm/files/storage-port.ts` runs the port in CSRM compatibility mode. It keeps the `csrm_<32 hex>` keys, the flat local layout, the `csrm/attachments` S3 root, its error vocabulary and its refusal to remove a missing file.
- **Delivery (Task 2, `59e9d18c`): `src/platform/files/send-stored-file.ts`.**
  - **Shared helpers:** digest verification, `Content-Disposition` encoding and the four hardening headers move here unchanged. `csrm/files/send-stored-file.ts` re-exports them and keeps CSRM's read and error mapping.
  - **Signed reads:** `createSignedPrivateReader` is for non-CSRM namespaces and has no default HTTP client. It asks for a 60 s signed URL and accepts only HTTPS URLs carrying `X-Amz-Signature`. It refuses redirects, enforces a 60000 ms deadline and reads at most 26214400 bytes, checking both the declared length and the bytes streamed.
  - **What stays with CSRM:** authorization, record scope, scan and quarantine refusals.
- **`docs/migration/lms/PLATFORM-DELIVERY.md`:** a private-file storage and delivery section is added. The mailer section is unchanged.

Progress observations 36 and 37 are recorded (`f76d25d5`, `0d0e2989`).

### Review finding

The delivery integration test trapped every access to the upload plugin's `provider`. Strapi's upload plugin reads the provider whenever the Document Service populates a media field, to sign private URLs, so a quarantined download returned 500 instead of 409. This is test design, not a regression: CSRM refuses a quarantined download before any byte read. The trap now counts only the provider methods that move bytes (`upload`, `uploadStream`, `replace`, `replaceStream`, `delete`). It still proves that none runs for a refused or foreign file, and the LMS signed reader and HTTP double are never reached.

## Targeted results

| Suite | Result |
|---|---|
| platform-storage.unit | 11 / 11 |
| platform-storage-provider.unit | 7 / 7 |
| attachment-storage.unit | 18 / 18, 1 Windows skip |
| platform-storage-isolation.integration (real Strapi: eight concurrent LMS files round-trip; CSRM and LMS refuse each other's files before transport) | 1 / 1 |
| platform-storage-delivery.integration (unchanged CSRM headers and refusals; a foreign LMS file is refused as an integrity failure with no byte read) | 2 / 2 |
| request-attachments.integration | 49 / 49 |
| attachment-quarantine.integration | 10 / 10 |

## Standing gate

At `0d0e2989` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend | **3,292 passed, 0 failed, 17 skipped** (3,309; 2 h 1 min) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (51.2 min) |
| Phase 8 performance | **11 / 11**; samples `evidence/02-17-perf-desktop-0d0e2989.json` |

This run also confirms the 02-16 companion `3fdef6cf` in the full suite. The skips are the PostgreSQL variants. `git status` was clean after the run.

Gate: **pass**.
