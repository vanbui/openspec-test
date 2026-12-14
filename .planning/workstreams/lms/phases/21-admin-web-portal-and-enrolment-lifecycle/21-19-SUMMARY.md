---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "19"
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

# 21-19 execution record

Scope: **Tasks 1–3, plan complete**. All three tasks are committed and host-verified. ADM-04/ADM-05 stay pending: commit and the exactly-50 creation proof belong to 21-20, and export to 21-21/21-22.

## Task 1 implementation

- Added `/admin/data` and `/admin/data/import`, with their own loading/error recovery. The hub needs at least one exact import/export capability; no jobs is denied access. Import needs `Admin:Data:Import` plus `POST:/api/v1/lms/admin/imports/preview`. Export visibility needs `Admin:Data:Export` plus an exact roster, gradebook or results export operation. Data navigation uses that union, including a mobile icon and exact clean sign-in return paths.
- The hub links to `/admin/data/import`. **Review change:** the Export data destination is held back by `exportDestinationReady = false` in `route-registry.ts` until plan 21-22 ships `/admin/data/export`; the Administrator role already holds the export grants, so an unconditional link would have led to a missing page. `exportGranted()` keeps the exact grant rule tested; an export-only account sees the denied hub until then. 21-22 flips the flag and restores the link assertion in `admin-import-preview.spec.ts`.
- Added three local, header-only CSV downloads using the exact required and optional section 7 headers. Guidance describes identifier/date/boolean/list syntax, the description-only quoted-newline rule, pending applications, family grouping/consent timing/own-email limitations and existing-Tutor class creation. Effects are explicitly described as effects on commit. Uploaded-file URLs are never published.
- The native file control and initially unselected kind radios show filename/size, removal and clear validation. File and kind controls freeze while pending or unknown. A retry preserves the same File, kind and requestId; a known validation refusal permits correction with a fresh identity. Confirmed 201 follows only the validated returned preview id. Preview alone stores a private temporary review and audit entry, with no application/account/class creation claimed.
- The server action delegates to the validating typed service. It admits the exact current capability, validates kind/UUID/FormData shape and the nonempty 2 MiB file bound, and sends only `file` plus JSON `data` through the generated POST and request-local credentials. Full CSV parsing and domain validation remain in Strapi. A local body serializer supplies FormData without a Content-Type override or manual multipart boundary.
- Existing shared transport already supports the required serializer. **No change to `packages/strapi-client`**; multipart shape, automatic boundary, proxy-prefix retention, credential refresh and cache headers are tested through the LMS service. The shared response helper accepts 200 only, so this service handles the operation's 201 locally without altering other consumers. Session recovery control flow remains outside the transport catch.
- Next server actions now allow 3 MiB for the 2 MiB CSV plus its action envelope. The import service still rejects file bytes above exactly 2 MiB. This is an LMS-only configuration change.
- Added strict upload acknowledgement validation for the existing DTO. Strapi's row numbers start at 1 for the first data row; the schema uses that established convention. Invalid cells remain omitted by the existing server projection, with diagnostics retained. A valid INVALID preview is still a successful review creation. No contract, generated declaration, catalogue, model or backend source changed.
- Registered exactly the two created routes and named them individually in the Student accessibility classification. Existing Student views, states and all 158 matrix cells are preserved. `admin-import-preview.spec.ts` is active in real-backend testMatch and excluded from protocol-mode runs. Its pending host slice uses existing real Strapi fixtures, both Admin personas, the second campus, actual upload/retry/owner refusal, direct restricted/Student URLs, keyboard, reduced motion, 200% text, AxeBuilder and inventoryGate at 320/375/768/1440. It asserts the returned preview destination and owner-scoped API only; preview presentation belongs to Task 2.

## Task 1 changed files

- `apps/lms/src/app/(protected)/admin/data/{page,loading,error}.tsx`
- `apps/lms/src/app/(protected)/admin/data/import/{page,loading,error}.tsx`
- `apps/lms/src/features/admin/imports/{templates,schema,service,actions}.ts`
- `apps/lms/src/features/admin/imports/{data-page,upload-form}.tsx`
- `apps/lms/src/features/admin/imports/{service,actions}.test.ts` and `upload-form.test.tsx`
- `apps/lms/src/features/access/route-registry.ts`, `src/components/shell/mobile-navigation.tsx`, `src/lib/auth/return-to.ts`
- `apps/lms/src/lib/testing/student-accessibility.test.ts`
- `apps/lms/e2e/{route-inventory.ts,route-inventory.test.ts,admin-import-preview.spec.ts}`
- `apps/lms/{next.config.ts,playwright.config.ts}`
- This summary and the LMS workstream state.

## Task 1 local validation

Final selected run: **340 tests passed in 10 files**:

```sh
pnpm --dir apps/lms exec vitest run \
  src/features/admin/imports/service.test.ts \
  src/features/admin/imports/actions.test.ts \
  src/features/admin/imports/upload-form.test.tsx \
  e2e/route-inventory.test.ts \
  src/lib/testing/student-accessibility.test.ts \
  src/features/access/navigation.test.ts \
  src/lib/auth/auth.test.ts \
  src/lib/theme/build-theme.test.ts \
  src/lib/testing/scaffold.test.ts \
  src/lib/api/server-client.test.ts
```

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; semantic style checker: zero violations |
| `pnpm --dir apps/lms api:check` | Passed; declarations match local specification |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | Passed; includes host spec |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

The selected tests cover exact multipart parts and authorization, no boundary override, independent current credentials, all three kinds and templates, exact maximum size, absent/empty/oversized files, malformed/duplicate/extra input, strict response failures, 201 and INVALID success, HTTP refusals, unknown outcomes, same-request retry, pending controls, denied/partial Data capabilities, safe returns and route inventory/accessibility classification. Initial local failures in 201 mapping and TypeScript wiring were corrected before the final passing run.

## Standing-gate scope and limitations

- Work began from a clean working tree. Network access and socket binding are unavailable and were not attempted. No fetch, merge, install, server boot, production build or Playwright run is claimed.
- The slice was checked against the integrated 21-17/21-18 import implementation and approved operations record. No `apps/backend` file changed, including `apps/backend/src` and the journey helper. Backend compilation, integration/matrix, served-register regeneration and PostgreSQL runs are not reached by this web-only diff; existing host fixtures are reused. No new operation or retirement is marked served.
- Shared transport, policies, bootstrap, domain writers, design tokens, CSRM source and CSRM measured paths are unchanged. CSRM typecheck passed; CSRM unit/E2E/performance runs are not reached. Shared-client tests are not reached because that package is unchanged.
- Strapi currently returns generic `IMPORT_FILE_INVALID` for parser failures; the form uses the approved safe malformed-CSV message instead of inferring whether it was a header-only or over-500-row file. The explicit size refusal uses the exact size copy. Parser authority and response contract are unchanged.
- The real-backend Playwright/axe run below is **host-pending**, including confirmation that retries and multipart upload work through the production action envelope. No browser/state/width/theme result is inferred from unit or TypeScript checks. The later preview UI, full 50/500-row jobs and no-domain-write browser counts remain owned by Tasks 2–3; commit remains owned by 21-20. The export production download probe remains owned by 21-22.


## Task 1 host verification (2026-12-11)

Host review found and fixed three defects before the gate passed:

1. `/admin/data/import` overflowed at 320 px: header lists joined with bare commas formed one long token, and `break-words` does not lower min-content. Lists now join with `, ` and use `wrap-anywhere` (also on the selected filename).
2. The spec read `getByRole('alert')` page-wide, which also matched Next's route announcer after client navigation; alerts are now read from the upload form only.
3. The refusal rendered two "Access unavailable" headings (page h1 plus `SectionRefusal` h3). Data pages now use the single-heading `PageHeader` + `UnavailableSection` refusal that the other Admin pages use.

| Check | Result |
| --- | --- |
| Real-backend `e2e/admin-import-preview.spec.ts` (`LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1`, journey fixture unset, production build), edbright, desktop + mobile, inventoryGate at 320/375/768/1440 | 4/4 passed (5.8 min) |
| Same, bproton | 4/4 passed (5.8 min) |
| LMS Vitest: imports, route inventory, Student accessibility, access, auth, shell, theme, scaffold, server client (14 files) | 407/407 passed |
| `pnpm --dir apps/lms typecheck`, `lint`, `api:check`; `tsc -p tsconfig.e2e.json` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |

Standing gate: no `apps/backend`, `packages/*`, contract or CSRM file changed, so no backend, CSRM unit/E2E or performance run is reached.

## Task 2 implementation (2026-12-11)

- Added `/admin/data/import/[previewId]` as a server-rendered, owner-scoped preview. A typed authenticated GET uses only the approved operation and exact `Admin:Data:Import` Function plus GET grant. Current credentials and Strapi remain the admission boundary; POST permission alone cannot read a preview.
- Added strict paginated DTO validation, including response identity, requested page/size, global row total, page length, source-row ordering, hasMore and diagnostic/status consistency. Zero-row files, unknown fields, mismatched identities/pages and malformed metadata fail closed. Empty out-of-range pages offer first-page recovery without treating the file as empty. Create counts come directly from the server, with no assumption that family counts equal rows.
- Review shows global counts/status on every page, kind, centre-local expiry in Australia/Sydney, all returned normalized values and column/code/message diagnostics. The loaded-page diagnostic index links to stable source row anchors; clean pages retain the full-file blocking error. Server pagination supports 25/50/100 rows with first/previous/next recovery. Page-size changes reset to page 1. URLs and session return paths admit only the opaque preview id and bounded page/pageSize; personal query values and duplicate parameters are refused.
- Values, file keys, diagnostics and recovery text use wrapping; full multiline text stays intact in the named, keyboard-focusable `ScrollableTable`. Family rows retain their returned grouping keys and consent values, with explicit no-own-email guidance only for otherwise valid loaded rows lacking childEmail. Effects are labelled as effects on commit. No editable cells, commit control or success/creation claim is introduced. `exportDestinationReady` remains false.
- Isolated both existing hub and upload pages with their loading/error files into `(hub)` and `(upload)` route groups. Both had ancestor loading boundaries above the new detail path. The detail layout resolves malformed/missing/foreign preview admission before its own loading boundary, sharing the initial owner read through request-local memoization. The parent import not-found boundary handles layout refusals with uniform unavailable copy. Actual document 404 behavior remains a required host assertion.
- Contract limitation confirmed against integrated `apps/backend/src/lms/admin/imports/reads.ts`: foreign, deleted, expired and committed previews all return the same 404 before projection. The UI does not infer which case occurred, expose an owner/file/count, or fabricate a distinct expiry response. An admitted DTO whose expiresAt has passed (or whose status is EXPIRED) shows the specified fresh-upload guidance and suppresses rows. A COMMITTED DTO is read only, without inferring a creation result. Backend behavior and the contract are unchanged.
- Exactly the new preview route is registered in the Admin inventory and named Student accessibility classification; all 158 Student matrix cells are preserved. `admin-import-preview.spec.ts` was already active in real-backend testMatch, so configuration is unchanged. The extended spec retains scoped upload alerts, adds owner preview/foreign and missing document-404 assertions, restricted/Student detail URLs, second-campus values, keyboard/local scroll, 200% text, reduced motion and inventoryGate at 320/375/768/1440. It adds real 50/500-row page journeys, the row-450 error, all page sizes and browser Back. All of this new browser evidence is host-pending.

### Task 2 changed files

- Moved `apps/lms/src/app/(protected)/admin/data/{page,loading,error}.tsx` into `(hub)/` and the upload equivalents into `import/(upload)/`.
- Added `apps/lms/src/app/(protected)/admin/data/import/[previewId]/{page,layout,loading,error}.tsx` and `import/not-found.tsx`.
- Added `apps/lms/src/features/admin/imports/{preview-model.ts,preview-page.tsx,preview-view.tsx,preview.test.tsx,test-data.ts}`; extended `schema.ts`, `service.ts` and `service.test.ts`.
- Updated `apps/lms/src/features/access/route-registry.ts`, `src/lib/auth/return-to.ts`, `src/lib/testing/student-accessibility.test.ts` and `e2e/{route-inventory.ts,route-inventory.test.ts,admin-import-preview.spec.ts}`.
- Updated this summary and the LMS workstream state only among planning files.

### Task 2 local validation

Final targeted run: **373 tests passed in 8 files**:

```sh
pnpm --dir apps/lms exec vitest run \
  src/features/admin/imports/preview.test.tsx \
  src/features/admin/imports/service.test.ts \
  src/features/admin/imports/actions.test.ts \
  src/features/admin/imports/upload-form.test.tsx \
  e2e/route-inventory.test.ts \
  src/lib/testing/student-accessibility.test.ts \
  src/features/access/navigation.test.ts \
  src/lib/auth/auth.test.ts
```

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed; final lint also reruns the same compiler |
| `pnpm --dir apps/lms lint` | Passed; zero semantic style violations |
| `pnpm --dir apps/lms api:check` | Passed; declarations match the local specification |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | Passed; includes the extended host spec and generated routes |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

The tests cover exactly 50 and 500 reachable rows, stable row numbers/keys, row-450 diagnostics with a clean page 1, full-file counts, one/many/empty-later-page states, rejection of a zero-row file, strict malformed response rejection, invalid/clock-expired/EXPIRED/COMMITTED presentation, uniform backend 404s versus permission 403 and session 401, safe URLs/session returns, long and multiline text, normalized arrays/booleans, family server counts and missing email guidance, single-heading refusal, and unavailable/rate-limited recovery.

Initial validation found test-helper typing errors and stale ignored generated route validators after moving pages. These were corrected; route types were regenerated offline with `next typegen` for the existing `.tmp/e2e-bproton-real` and `.tmp/e2e-edbright-real` directories using their matching theme and `LMS_NEXT_DIST_DIR`. No build or server was started. The initial UI test used too many expensive role queries for the 500-row case; it now checks the same complete source-row sequence directly within the semantic table. The semantic checker also identified a raw alert role; the message now uses shared `LiveMessage`.

### Task 2 standing gate and host continuation

- Work began from a clean tree. No network, socket binding, install, server boot, production build, fetch/merge or Playwright run was attempted. Task 2 changes are uncommitted.
- No `apps/backend` file, including `apps/backend/src` or the journey helper, changed. No package, generated API declaration, contract, catalogue, design token or CSRM source changed. This consumes the integrated owner/TTL/pagination read without altering persistence, locks, bootstrap, policy or domain writers. Backend compilation/integration/matrix/served-register and PostgreSQL checks are not reached. No operation or retirement is newly marked served.
- CSRM typecheck passed. CSRM unit/E2E/performance and shared-client suites are not reached because their source, shared transport and measured paths are unchanged. Existing real-backend fixtures are reused. Full suites were not substituted for the targeted selection.
- **Host-pending:** production real-backend `admin-import-preview.spec.ts` in both themes and both projects, including inventoryGate at all four widths, axe, keyboard/zoom, actual multipart/page reads and document 404s. Unit checks and route type generation do not establish browser, HTTP status, width or theme results. Real TTL/cleanup remains uniform unavailable per the served read; the expiry-specific DTO presentation has local tests only.
- From the repository root, with `LMS_E2E_JOURNEY_FIXTURE` unset, run each command below. The existing config builds and starts the isolated production app and the real-backend harness. Record results before continuing to Task 3.

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
```

Task 3 still owns the complete three-kind job fixtures, real no-domain-write count assertions and remaining job evidence. Plan 21-20 owns commit/revalidation/recovery and actual creation proof. Plan 21-22 owns the Export link and production download probe; neither is reached here.

## Task 2 host verification (2026-12-11)

- Real-backend `admin-import-preview.spec.ts` (OIDC, production build, desktop and mobile): **edbright 8/8 (15.2 min), bproton 8/8 (15.1 min)**, including inventoryGate at 320/375/768/1440 with axe and overflow on first, later-page diagnostic, last and 100-per-page views of 50- and 500-row previews, by both administrators.
- Review fixes found by the host run:
  - The "Rows per page" label wrapped the select, so its text content included the option text and the exact label match never resolved. The label now uses `htmlFor="preview-page-size"`, matching the other LMS native selects.
  - After Back from a 100-row page, the browser restored the select to 100 while the server rendered 50 rows. The page-size form and select now set `autoComplete="off"` and the select is keyed by the page size, so the control always shows the page size actually rendered.
- Local re-checks after the fixes: imports Vitest 112/112, LMS typecheck, lint (0 style violations) and api:check, CSRM typecheck.

## Task 3 implementation (2026-12-11)

- Extended the existing `admin-import-preview.spec.ts`; retained its page-by-page 50/500 Students jobs for both administrators without duplicating them. Family and class jobs reuse the existing upload session and backend, so the spec still has eight cases per theme across desktop/mobile. Added only the small jobs and expiry state to `inventoryGate` at 320/375/768/1440; retained existing axe, keyboard, reduced-motion and 200% text coverage. No browser timing or pass is claimed for this extension.
- Added `e2e/fixtures/admin-imports.ts` using the exact downloaded-template header vocabulary, including optional headers. Synthetic family rows share a family key, have distinct child keys, normalized true/false consents and no child email. The synthetic class has a unique name, an existing non-self Tutor, second-campus references and a quoted multiline description. No CSV bytes, emails or dates of birth are deliberately logged. The existing retry-body equality assertion now compares hashes, avoiding multipart content in an assertion failure.
- Added numeric snapshots of the actual backend domain store through a test-only IPC read. The shared test helper counts enrolments, IdamBox Users, Roles, classes, family submissions, guardian links, learner consents and profiles, plus User–Role and class Student/Tutor join rows. Snapshots exclude the expected private preview and audit writes. Both administrators compare before/after all three upload kinds and all 50/500 page reads. This is executable host-pending proof, not an inferred no-write result from UI copy.
- Retained real foreign-owner 404 and Student/direct-URL refusals. Added a partial-grant case that keeps the Import Function and exact GET operation while removing POST through the real fixture Document Service: owner GET stays 200, multipart POST is 403 and the upload page is denied. The existing full-grant-removal case now asserts owner GET is 403 too.
- Added expiry coverage by advancing only the disposable backend's `Date.now` by 31 minutes, restoring it in `finally`. The real 30-minute TTL read refuses the previously readable preview; no preview, owner, status or expiry field is patched. INVALID stays a readable diagnostic preview; expired is the contract's uniform unavailable 404; absent grants give denied 403. The UI must not distinguish expired from foreign/missing backend 404s or invent an expiry-specific wire response. Expiry-specific admitted-DTO presentation retains its existing local tests.
- Strengthened Back state: after the 500-row journey, Back returns from page 10 to page 9 at 50 rows with row-450 diagnostics, then Forward restores page 10. Existing page-size Back also asserts the same preview identity, page 1, pageSize=50 and rendered range. No personal filter/query values are introduced.
- Extended the already-existing `lms-admin-import-preview.integration.test.ts`. Shared real-store count assertions now cover 50-row preview/replay, both administrators' 500-row pagination/foreign refusal, both administrators' grouped family/class jobs, and multipart HTTP preview/read/refusal. Added INVALID versus TTL-expired versus wrong-operation assertions; TTL advances the test clock and hashes the stored record before/after to establish no persistence patch without printing row contents.
- Registered explicit `invalid` and `expired` preview inventory states and asserted them alongside `refused`. Existing real-backend testMatch already includes this spec. Route coverage and all existing Student accessibility matrix entries are preserved. No new page is introduced.

### Task 3 changed files

- `apps/backend/tests/helpers/{lms-import-domain-counts.ts,lms-journey-runtime.ts}`
- `apps/backend/tests/lms-admin-import-preview.integration.test.ts`
- `apps/lms/e2e/{admin-import-preview.spec.ts,real-backend.ts,route-inventory.ts,route-inventory.test.ts}`
- `apps/lms/e2e/fixtures/admin-imports.ts`
- This summary and the LMS workstream state.

### Task 3 local validation

Targeted Vitest: **349 tests passed in 7 files** (including imports, route inventory, Student accessibility and reached navigation checks):

```sh
pnpm --dir apps/lms exec vitest run \
  e2e/route-inventory.test.ts \
  src/lib/testing/student-accessibility.test.ts \
  src/features/admin/imports \
  src/features/access/navigation.test.ts
```

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; zero semantic style violations |
| `pnpm --dir apps/lms api:check` | Passed; local specification matches declarations |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | Passed; includes the extended spec and fixtures |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false --noEmit --incremental false` | Passed; checks the integration test and runtime-compiled journey helper without booting Strapi |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

### Task 3 standing gate and exact host continuation

- Started from a clean tree and checked the integrated preview/TTL/admission/class validation seams. Network and sockets are unavailable, so no fetch/merge, install, backend boot, integration execution, production build or Playwright run was attempted. No passing runtime evidence is claimed from compilation. Changes are uncommitted.
- No `apps/backend/src`, shared package, API contract/declaration, catalogue, production policy/grant/route, design token or CSRM source changed. Only test fixtures adjust grants. Therefore a new production authorization matrix, served-register regeneration, shared-client suites and CSRM unit/E2E/performance runs are not reached. CSRM typecheck passed. No operation or retirement is newly marked served; previously recorded PostgreSQL and unrelated milestone debt is unchanged.
- **Host-pending:** the selected backend integration test, including real counts and TTL assertions, plus production real-backend Playwright in both themes and desktop/mobile. Compile from the same backend instance consumed by the runtime helper, after stopping other backend boots/tests. Run the following commands serially from the repository root:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js

env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 \
  pnpm --dir apps/lms exec playwright test e2e/admin-import-preview.spec.ts --project=desktop --project=mobile
```

- The selected integration file already uses the dual-dialect harness. Its PostgreSQL branch remains **host-pending**, not satisfied by a SQLite pass or a configuration skip. With `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE` supplied for the disposable database, require it explicitly:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js
```

## Task 3 host verification (2026-12-11)

- Backend `lms-admin-import-preview.integration.test.ts`, compiled with the project TypeScript, using `IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>` and `--test-force-exit`, run against the disposable PostgreSQL gate (throwaway shell credentials, tmpfs container, `LMS_PG_GATE_REQUIRED=true`): **24/24 pass, 0 skipped**, on SQLite and PostgreSQL. This includes the new INVALID/TTL/wrong-operation case and the domain-count snapshots for both administrators and all three kinds.
- Real-backend `admin-import-preview.spec.ts` (OIDC, production build, desktop and mobile): **edbright 8/8 (16.1 min), bproton 8/8 (15.8 min)**. This covers family and class template jobs, real expiry on the disposable backend clock, the POST-only grant refusal, Back/Forward state on later pages, and unchanged domain counts after every preview. inventoryGate ran at 320/375/768/1440 with axe.
- Review fix found by the host run: a family row shows the child key both in the key cell and among the listed values, so the spec now asserts on the key cell and on exactly one matching value.
- Local checks: LMS Vitest 284/284 (route inventory, student accessibility, imports), E2E TypeScript, backend test TypeScript.

## Exact continuation

Plan 21-19 is complete. Next: **plan 21-20** (import commit recovery and exactly-50-Student real portal proof). The Export link stays hidden (`exportDestinationReady = false`) until 21-22.
