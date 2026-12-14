---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "20"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
task_1_status: complete
task_2_status: complete
task_3_status: complete
host_verification: passed
updated: 2026-12-11
---

# 21-20 execution record

Scope: **Tasks 1–3, plan complete.** All three tasks are committed and host-verified; the dated host records below supersede the earlier pending notes. ADM-04/ADM-05 stay pending until export (21-21/21-22) and audit (21-23) ship.

## Task 1 implementation

- The existing owner-scoped preview page now admits commit only with the exact Import Function and `POST:/api/v1/lms/admin/imports/{previewId}/commit`, READY status, an unexpired preview, zero global errors and every source row counted as a create. A later-page error blocks commit even when the displayed page has no diagnostics. Owner admission remains the existing Strapi read; document/loading boundaries and real-404 handling are unchanged.
- Added an explicit shadcn confirmation with kind, source-row count, exact total creates and the existing kind-specific effects. Students create pending applications without learner accounts or class access. Families create submissions and pending applications, with consent choices deferred until approval. Classes use existing Tutors and add no learners; self-Tutor addition is explicitly refused. The family attestation starts unchecked, uses an explicit `htmlFor`/`id`, and is required before submitting. Opening focuses “Keep preview only”; cancellation restores trigger focus. Pending disables further submissions and makes no optimistic claim.
- Added strict commit input/result schemas, a typed service and a server action. The service re-reads the actor-owned preview and rechecks readiness, version, digest and exact grants. Only `{data:{expectedUpdatedAt,requestId,digest}}` reaches the existing generated commit operation. Deliberate confirmation and family evidence are local preconditions, never invented wire fields. Strapi remains the atomic authorization and write boundary.
- **Integrated count distinction:** preview `counts.creates` counts source rows; a FAMILIES commit also returns the created family submission ids. The service reads every family page through the existing owner-scoped API, verifies its digest/version/readiness and counts unique family keys. Thus two children in one family confirm and acknowledge **three** records. No contract change or guess based on the visible page was introduced.
- The acknowledgement must match preview id, kind, exact expected total and unique valid document ids, with a valid event id. Malformed/mismatched counts remain unconfirmed. Success replaces the old READY summary and private rows with the exact created count and kind-specific effects. Only granted enrolment/class list destinations appear; no raw ids or personal values are added to links. No account, Role or membership success is inferred.
- **Existing destination constraint:** `/admin/audit` is not implemented yet, so “View import in audit” is not a broken link. The result retains the existing read-only Audit guidance. Add the approved filtered Audit destination when its page ships. Export visibility (`exportDestinationReady = false`) is unchanged.
- Explicit server self-administration refusal has safe no-write copy. Other refused, missing, ended-session and blocked results cannot report success. Unknown/malformed acknowledgement freezes this mounted commit and states that creation is unconfirmed. **Task 2 still owns request preservation/retry, replay and detailed stale/expiry recovery**; no automatic retry or new request is issued here.
- Registered confirmation/saved states on the existing Admin-only preview route, preserved every Student matrix assertion, and added the actual `admin-import-commit.spec.ts` to real-backend testMatch and protocol exclusions. It reuses the existing runtime, synthetic CSV builder, domain-count IPC and grant-control helper, without changing backend tests or source.
- The new browser slice covers both administrators and all three small jobs, explicit cancellation/focus, family evidence, creation acknowledgements, permitted links, no User/Role/Student-membership additions, foreign read refusal and read-only Import grants. It imports AxeBuilder and calls inventoryGate at 320/375/768/1440 on confirmations/results, plus reduced motion and family result at 200% text. It adds no 500-row walk. The old preview spec's two obsolete “no commit control” assertions now expect the admitted control; its long preview journey is otherwise unchanged. Traces/screenshots/video remain off and no CSV bytes, emails or dates of birth are deliberately logged.

## Changed files

- `apps/lms/src/features/admin/imports/{schema,service,actions}.ts`
- `apps/lms/src/features/admin/imports/{commit-form,preview-view,preview-page}.tsx`
- `apps/lms/src/features/admin/imports/{commit.test.tsx,service.test.ts,actions.test.ts}`
- `apps/lms/e2e/{admin-import-commit.spec.ts,admin-import-preview.spec.ts,route-inventory.ts,route-inventory.test.ts}`
- `apps/lms/playwright.config.ts`
- `apps/lms/src/lib/testing/student-accessibility.test.ts`
- This summary and the LMS workstream state.

## Task 1 local validation

**333 tests passed in 7 files**, including all three listed Task 1 feature files, the existing upload/preview regression files, route inventory and Student accessibility:

```sh
pnpm --dir apps/lms exec vitest run \
  src/features/admin/imports \
  e2e/route-inventory.test.ts \
  src/lib/testing/student-accessibility.test.ts
```

Coverage includes explicit confirmation, cancellation/focus, exact W/digest/body, clean/invalid/expired/committed/foreign/no-grant cases, a global row-450 error on page 1, family attestation, family groups across pages, conditional links, self refusal, pending double-click suppression and safe count mismatch/malformed result handling. Acknowledged success removes the old preview rows.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; zero semantic style violations |
| `pnpm --dir apps/lms api:check` | Passed; declarations match local specification |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | Passed; includes the actual commit spec |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

The first local checks found a DOM-test query option mismatch, corrected before the final pass. The root `pnpm exec tsc -p apps/lms/tsconfig.e2e.json --noEmit --incremental false` selected an older compiler and failed on project options; the project-scoped equivalent above uses the LMS TypeScript and passes.

## Standing gate and host continuation

- Started from a clean tree. Checked the integrated commit/read implementations, family result counting, existing owner/TTL admission and exact operation grants against this plan. No network reconciliation, fetch/merge, install, socket binding, server boot, production build or browser execution was attempted. No runtime pass is claimed from compilation.
- **No `apps/backend` changes**, including source and runtime-compiled test helpers. The existing harness already supplies all Task 1 controls/counts. Therefore backend test compilation, backend integration/matrix/served-register regeneration and a new PostgreSQL run are not reached by this web-only diff. Task 3 retains its selected backend and dual-dialect obligations. No operation or retirement is newly marked served.
- No dependency, shared package/transport, API specification/declaration, production grant/policy/bootstrap, design token or CSRM source changed. CSRM typecheck passed; its unit/E2E/performance and shared-client suites are not reached because their implementations and measured paths are unchanged. Earlier milestone/Phase 20 debt is not relabelled as passing.
- **Host-pending:** actual production real-backend `admin-import-commit.spec.ts`, both themes and desktop/mobile, including all four inventoryGate widths, axe, keyboard/focus, reduced motion, zoom, real acknowledgements/counts and current grant removal. Local tests do not establish actual HTTP/browser/theme/width behavior. The modified preview expectations also need their host regression. Run serially from the repository root, with other backend boots/tests stopped; the existing harness builds the isolated production app and starts its disposable real backend:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-commit.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-commit.spec.ts --project=desktop --project=mobile

env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
```

The existing preview spec takes about 16 minutes per theme; the new slice intentionally uses only small jobs and reuses existing helpers. The exactly-50 creation/event proof, self/race/late-row rollback/bypass proof and replay recovery belong to Tasks 2–3 and are not claimed here. Export download proof remains with 21-22.

## Task 1 host verification (2026-12-11)

- Real-backend `admin-import-commit.spec.ts` together with `admin-import-preview.spec.ts` (OIDC, production build, desktop and mobile): **edbright 12/12 (21.1 min), bproton 12/12 (20.9 min)**. Each administrator commits real Students, Families and Classes jobs. The checks: domain counts are unchanged until confirmation, then match the confirmed create count exactly. No user, role or class membership is created. Results show only granted links. The other administrator gets 404 on the committed preview. Removing the commit operation hides the control. inventoryGate ran at 320/375/768/1440 with axe, plus the 200 percent text check.
- Review: no findings needed changes. The commit service re-reads the owner preview, checks the version and digest, and for families counts submissions across every page before posting. The self-Tutor refusal code matches the backend (`SELF_ADMINISTRATION_REFUSED`).

## Task 2 implementation (2026-12-11)

- Unknown outcomes retain one confirmation request identity, body, `expectedUpdatedAt` and digest. An explicit “Retry import commit” uses those unchanged values, never a new request id. Concurrent clicks are suppressed. The initial submission still reads the owner preview and verifies readiness/version/digest and the family-inclusive count. **Recovery deliberately skips that GET:** committed previews return 404, while the atomic Strapi commit operation rechecks current authorization and can replay the recorded summary before status/TTL checks. The strict retry review metadata validates acknowledgement kind/count; it is not authorization and never enters the wire envelope. Only the existing `{data:{expectedUpdatedAt,requestId,digest}}` reaches Strapi.
- Recovery is saved in this tab's session storage **before sending**, with strict schemas admitting only the fixed envelope, confirmation/consent booleans and kind/count metadata. No CSV bytes, filenames, emails, dates of birth or preview rows are stored or logged. An unresolved identity cannot be overwritten with a changed digest/new identity. If storage cannot save the request, nothing is sent. An ordinary tab close ends this local recovery storage; no durable cross-tab or cross-device receipt is claimed.
- The mounted dialog restores the saved attempt without automatically sending. Unmount/navigation does not assert rollback or discard an unresolved request, even if the abandoned action later resolves. The admitted Import CSV page also offers saved-request recovery, so a now-hidden committed preview or deleted private rows cannot block replay. Fresh upload is blocked while a commit remains unresolved. Authentication, grant and rate-limit interruptions retain the identity for recovery after access is restored; no automatic resend occurs.
- Explicit `IMPORT_PREVIEW_STALE` and changed preview version/digest require “Create a fresh preview” at `/admin/data/import`, with the exact contract stale copy. Expiry is rechecked at click time, including an already-open confirmation, and uses the exact expiry copy. Stale/expired controls stay read only. `REQUEST_REPLAY_CONFLICT`, uniform unavailable preview, current grant refusal, ended session, self refusal and malformed acknowledgements remain distinct, with no unacknowledged creation/rollback claim. Malformed summaries retain unknown outcome and identify that the response could not be validated.
- Closing recovery returns focus to its still-focusable outcome trigger; success focuses the result heading. Existing associated family controls, error summary/row links and reachable paginated diagnostics remain. Refused/session-ended/unavailable outcomes remove private preview content. Success remains the exact safe count/effects and currently granted links.
- Registered preview stale/unknown states and Import CSV commit recovery in the existing Admin route inventory, preserving the Student coverage assertions. The existing small commit E2E now drops the Students action response **after** the real backend response, visits Import CSV, retries the stored request and compares actual domain counts before/after replay, for both administrators. Alerts are read inside the dialog/recovery region. The existing inventoryGate checks cover unknown outcome and the result in the same small job; there is no added large-file walk or backend helper/source change.

Task 2 changed files (in addition to this summary and workstream state):

- `apps/lms/src/features/admin/imports/{recovery.ts,recovery.test.ts,pending-commit.tsx}`
- `apps/lms/src/features/admin/imports/{commit-form.tsx,commit.test.tsx,service.ts,service.test.ts,actions.ts,actions.test.ts}`
- `apps/lms/src/features/admin/imports/{preview-view.tsx,data-page.tsx,upload-form.tsx,upload-form.test.tsx}`
- `apps/lms/e2e/{admin-import-commit.spec.ts,route-inventory.ts,route-inventory.test.ts}`
- `apps/lms/src/lib/testing/student-accessibility.test.ts`

## Task 2 local validation

**365 tests passed in 8 files**, including the listed recovery/commit/action tests, existing imports tests, service regressions, route inventory and Student accessibility:

```sh
pnpm --dir apps/lms exec vitest run \
  src/features/admin/imports \
  e2e/route-inventory.test.ts \
  src/lib/testing/student-accessibility.test.ts
```

Coverage includes transport loss before/after simulated server commit, malformed acknowledgement, replay behind committed-preview 404, byte-identical POST bodies, changed-digest replay conflict, changed preview version/digest, expiry while confirmation is open and after unknown outcome, revoked grant, mounted/remounted and in-flight unmounted recovery, concurrent click suppression, storage failure/overwrite refusal, focus return and fresh-upload prevention. Transport doubles establish local request behavior; they do not establish real Strapi transaction/replay behavior.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; zero semantic style violations |
| `pnpm --dir apps/lms api:check` | Passed; declarations match the local specification |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

Local failures caught a cached render-time expiry check and order-sensitive comparison of stored schema values; both were corrected and the complete targeted selection passed afterward. Inventory expectations and action mock arguments were updated for the new recovery seam.

## Task 2 standing gate and host continuation

Started from a clean tree. Read the Task 1 host evidence and rechecked integrated Strapi commit/read/replay behavior locally. No network, fetch/merge, install, socket binding, server boot, production build or browser run was attempted. No changes to `apps/backend` (including `src`), dependencies, shared transport/policy/bootstrap, contract/generated declarations, CSRM source or design tokens. Backend compilation/integration/matrix/served-register regeneration and CSRM unit/E2E/performance suites are not reached by this web-only change; mandatory CSRM typecheck passed. No new operation or retirement is marked served. Earlier Phase 20 debt is not relabelled as passing. Task 3's backend, exactly-50, genuine race/rollback and dual-dialect obligations remain unstarted.

**Host-pending:** Task 2 real-backend commit recovery (lost response, navigation to Import CSV, identical replay and unchanged actual domain counts), both administrators, both themes, desktop/mobile, all four inventoryGate widths, axe, keyboard/focus and reduced motion. The modified upload path also reaches the existing preview regression. Run serially from the repository root with other backend boots/tests stopped, using the existing disposable production harness:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-commit.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-commit.spec.ts --project=desktop --project=mobile

env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
```

Task 1's host passes predate this recovery change and do not satisfy Task 2's pending evidence. Real reference-stale/expiry, atomicity and exactly-50 proofs remain part of Task 3's planned host coverage, not results claimed here.

## Task 2 host verification (2026-12-11)

- Real-backend `admin-import-commit.spec.ts` with `admin-import-preview.spec.ts` (OIDC, production build, desktop and mobile): **edbright 12/12 (22.2 min), bproton 12/12 (21.6 min)**. The new recovery step lets the real backend accept a Students commit and drops only the action response. The page then shows the unknown outcome. From Import CSV, the retry resends the same request identity, and the server replays its recorded summary with domain counts unchanged by the retry. inventoryGate ran on the unknown-outcome state.
- Review: no findings needed changes. The retry skips the client-side preview read because a committed preview returns 404, and the server endpoint still enforces version, digest, readiness and grant. The pending entry in session storage holds only ids, the version, the digest and the expected kind and count, never row data. The client's stale and replay-conflict codes match the backend (`IMPORT_PREVIEW_STALE`, `REQUEST_REPLAY_CONFLICT` in `details.code`).

## Task 3 host verification (2026-12-11)

- Backend integration, compiled with the project TypeScript, using `IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>` and `--test-force-exit`, against SQLite and the disposable PostgreSQL gate (throwaway shell credentials, `LMS_PG_GATE_REQUIRED=true`), with **no skips**:
  - `lms-admin-import-commit.integration.test.ts` **30/30**: exactly 50 pending applicants with no accounts, races, late-row and append rollback, replay, the TTL edge, a grant re-read inside the transaction, and the new direct managed-applicant bypass negatives.
  - `lms-admin-import-classes.integration.test.ts` **20/20**: Content Manager and generic content-API import bypasses refuse with unchanged counts, while the retained DOCX authoring import and the offline exam recognition still work.
  - `lms-admin-import-cleanup.integration.test.ts` **10/10**: Document Service, db.query, bulk, relation-manager and Content Manager paths on private previews preserve rows and evidence; no writable inverse relation exists.
- Real-backend `admin-import-commit.spec.ts` with `admin-import-preview.spec.ts` (OIDC, production build, desktop and mobile): **edbright 12/12 (21.5 min), bproton 12/12 (24.2 min)**. On desktop each administrator uploads, inspects, confirms and commits exactly 50 Students. The checks:
  - 50 new pending, unprovisioned applicants and 50 per-enrolment `IMPORT_COMMITTED` events, plus one for the preview.
  - Domain and event counts unchanged by the lost-response identical replay.
  - The foreign administrator's read and commit of the READY preview both return 404, with no delta.
  - Family and class jobs produce their exact effect counts, including children without their own email.
  - No user, role, guardian link, consent, profile or class-student change.
- Review fix found by the host run: the managed-applicant bypass test matched the code against the error message. A raw `LmsDomainError` carries its code separately, and the Document Service wraps it in a `ValidationError` message, so the assertion now accepts either form. The guard itself refused every path.
- No open bypass found; no backend production source changed.

## Exact continuation

Plan 21-20 is complete. Next: **plan 21-21** (released-only CSV/XLSX exports and typed streaming transport).
