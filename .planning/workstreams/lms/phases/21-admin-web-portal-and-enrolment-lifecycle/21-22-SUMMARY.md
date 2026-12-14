---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "22"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
acceptance: accepted
next_task: "plan 21-23"
updated: 2026-12-12
key-files:
  created:
    - apps/lms/e2e/admin-export-production.spec.ts
    - apps/lms/e2e/fixtures/admin-exports.ts
    - apps/lms/e2e/fixtures/admin-exports.test.ts
    - docs/guides/lms-admin-exports.md
    - apps/lms/src/features/admin/exports/actions.ts
    - apps/lms/src/features/admin/exports/export-form.tsx
    - apps/lms/src/features/admin/exports/download.ts
    - apps/lms/src/features/admin/exports/actions.test.ts
    - apps/lms/src/features/admin/exports/export-form.test.tsx
    - apps/lms/src/features/admin/exports/download.test.ts
    - apps/lms/src/app/(protected)/admin/data/export/page.tsx
    - apps/lms/src/app/(protected)/admin/data/export/loading.tsx
    - apps/lms/src/app/(protected)/admin/data/export/error.tsx
    - apps/lms/e2e/admin-exports.spec.ts
  modified:
    - apps/backend/tests/helpers/lms-journey-runtime.ts
    - apps/lms/e2e/real-backend.ts
    - apps/lms/src/features/admin/exports/schema.ts
    - apps/lms/src/features/admin/exports/service.ts
    - apps/lms/src/features/access/route-registry.ts
    - apps/lms/src/features/admin/imports/service.test.ts
    - apps/lms/src/lib/testing/student-accessibility.test.ts
    - apps/lms/e2e/route-inventory.ts
    - apps/lms/e2e/route-inventory.test.ts
    - apps/lms/e2e/admin-import-preview.spec.ts
    - apps/lms/playwright.config.ts
---

# 21-22 execution evidence

Task 1 is committed and host-accepted. Task 2 host evidence rejected streamed action transport on the error path. The bounded byte-action correction is implemented; its current local checks and required host reruns are recorded below. Task 3 has not started. No plan, phase or requirement completion is claimed.

## Task 1 changes and decisions

- Added `/admin/data/export`, loading and error recovery. The server checks exact export capabilities before reading class options and offers only granted kinds. Existing typed class reads supply operational classes across all option pages, including campus, subject level and academic period. Missing class context is refused rather than replaced with a different class. Unavailable references retain recovery; missing reference grants do not become an empty list.
- Export kind radios offer Roster, Gradebook and Results; format radios offer CSV and XLSX. The class GET form carries kind/class context and has an explicit label, disabled autocomplete and keyed form/select. Results requires a period restricted to the selected class; other kinds show the class period read only. Data and selected-class return links are preserved. About this download lists fixed columns, ordering and UTC conventions.
- `prepareExport` validates a strict closed request, including the required Results period, before calling the existing typed export service. Rendering, links, class selection, GET navigation and prefetch do not call the export action. The browser guards double submission synchronously.
- Browser consumption rechecks format MIME, the exact generated filename, optional length and stream presence. The existing checked-stream wrapper validates every chunk and successful EOF. Empty binary bodies, short/oversized bodies, malformed metadata, interruption and cancellation produce no Blob or downloadable URL. A nonempty header-only CSV remains valid. Only full successful receipt constructs the Blob and starts a named browser download; URL cleanup runs after initiation, on failure and on unmount.
- Unknown outcomes retain the same requestId and body in memory and validated session storage before sending. Retry uses those exact details, including across unmount/remount; controls stay locked while the outcome is unresolved. Cancellation or departure cancels an admitted reader, and a stream returned after departure is cancelled. No rollback or completed disk-save claim is made. Definite validation/reference/conflict/size refusals allow selection review; session/access refusals retain pending identity.
- Enabled the export destination and replaced the import journey's missing-link placeholder with exactly one `Export data` link to the new page. Updated the imports capability expectations. Registered exactly the new export page as Admin-only with its named spec, preserving all 158 Student accessibility cells and existing views/states.
- Added the real-backend page slice to the active test selection. It covers both Administrators, all six selections, explicit action counts, class GET/Back context, missing class, Student/no-grant refusals, lost-response same-body retry, keyboard focus and 200-percent text. Each rendered route/state calls `inventoryGate`, which checks 320/375/768/1440 widths; the spec also includes an explicit accessibility scan. This coverage is authored and typechecked, not host-executed.

The existing `prepareAdminEnrolments()` fixture already creates an operational class with campus, subject level and academic period; the new spec uses its `classId` and `academicPeriodId`. It does not use seeded LMS Development Class A, which lacks a campus. No backend harness extension was necessary.

## Resource and contract notes

The existing server stream wrapper remains unchanged. Browser receipt retains the whole file as checked chunks and then a Blob, with temporary copy/allocation overhead. It is not a fixed-memory save path or a measured process-memory bound. No new byte cap, dependency, endpoint or buffered action fallback was introduced. Production action serialization, proxy queues, cancellation propagation and actual browser delivery remain unverified here. Cancelling while the action response is still outstanding cannot interrupt the server action directly; its stream is cancelled on arrival. Once admitted, reader cancellation propagates where the framework supports it.

Safe response metadata supplies no row count. The form therefore explains header-only output conditionally under About this download rather than inferring actual row counts from stale class counts or workbook size. It accepts checked header-only files and does not claim that generation proves the browser saved a file. Actual CSV/XLSX contents, zero/large row cases, release sentinels and audit-before-bytes remain Task 2 host proof.

## Task 1 local validation

The working tree started clean. `git log --oneline HEAD..main -- apps/backend` returned no shared-backend divergence against the checked-out local reference. Remote freshness was not established. No commit, stash, branch switch, history rewrite or backend boot occurred.

The selected checks passed, with zero skipped tests: **407 tests across nine files**, accumulated across the targeted runs below. No full application or backend suite was run.

Initial selected command:

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/exports/export-form.test.tsx src/features/admin/exports/download.test.ts src/features/admin/exports/actions.test.ts src/features/admin/exports/service.test.ts src/features/admin/exports/stream.test.ts e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/admin/imports/service.test.ts
```

That first run passed seven files and found five form-test failures caused by a retained anchor-spy call history. The spy reset was corrected; the form rerun passed 18/18. Later page-admission tests expanded that file to **27/27**, and option/header-only tests expanded download tests to **17/17**, both passing on their final runs. A header-only test initially compared decoded text, whose decoder removes the BOM; it now compares exact bytes. Test typing errors in URL stubbing and missing service options were corrected before the passing checks. These earlier failures are not acceptance evidence.

Exact successful follow-up commands:

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/exports/export-form.test.tsx
pnpm --dir apps/lms exec vitest run src/features/admin/exports/download.test.ts
pnpm --dir apps/lms exec vitest run src/features/admin/exports/export-form.test.tsx src/features/admin/imports/upload-form.test.tsx
```

The extra imports upload-form file passed **20/20**; it directly covers the Data hub/link and export-only admission behavior reached by the destination flag. Its combined run exposed a test-hoisting declaration error in the new form tests; that declaration was corrected and the final separate form run passed 27/27. The remaining seven original files passed **352/352** in total, including download's original nine tests; the final download expansion replaces those nine with 17. Thus final distinct coverage is 352 - 9 + 17 + 27 + 20 = 407 tests in the selected files.

Additional checks:

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
node scripts/lms/check-phase4-contract.mjs --contract
git diff --check
```

- Typecheck passed, including the new E2E spec. Lint passed with zero semantic-style violations. API declarations match the unchanged specification.
- The read-only contract check passed (`contract verified`) against the existing accepted inventory. This is not fresh HTTP evidence or the final phase completion gate.
- Diff whitespace checks passed.

Only the Task 1 files, this summary, the authorized export-destination flag/expectations and the import E2E link assertion changed. Backend source, routes, policies, grants, reference documents, shared transport, stream implementation, spreadsheet writers, package manifests and lockfile are unchanged. No backend compilation, database, authorization matrix, shared-client regression or CSRM performance run is reached by this frontend-only change. Historical Phase 20 evidence/debt is unchanged.

## Task 1 host-pending verification and exact commands

No browser, socket-binding check, production build, real HTTP fixture, deployment proxy or database run was attempted here. A pending check is missing evidence, never a pass. Before running these commands on the host, stop manually started backend/application servers so the isolated harness can own its ports. Run from the repository root.

Both production builds remain pending, including their E2E typechecking and build-worker/network requirements:

```sh
IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
```

Run the Task 1 page slice and the reached import navigation regression under each theme. The existing configuration builds and starts its isolated production application and the specs start the actual disposable backend. `LMS_E2E_JOURNEY_FIXTURE` must be unset:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-exports.spec.ts e2e/admin-import-preview.spec.ts
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-exports.spec.ts e2e/admin-import-preview.spec.ts
```

Record both themes' results and all four widths, actual six download events, missing/grant refusals, Back restoration, lost-response retry identity, keyboard/text zoom and accessibility findings here. If actual production stream serialization fails, retain the failure as evidence; do not claim a stream pass. The full production file-content, memory, proxy and cancellation probe belongs to Task 2 and is not implemented by this page slice.

## Task 1 host verification (2026-12-11)

Reviewed the diff (page, action, download helper, form, inventory and accessibility classification, `exportDestinationReady = true`, the Export data link assertion in `admin-import-preview.spec.ts`). No backend file changed; the spec's fixture classes from `prepareAdminEnrolments` are operational (campus, subject level, period).

| Check | Result |
|---|---|
| LMS Vitest (`src/features/admin`, `src/features/access`, `src/lib/api`, `e2e/route-inventory.test.ts`, `student-accessibility.test.ts`) | 950/950 (41 files) |
| LMS typecheck, lint, api:check | pass |
| Real-backend E2E `admin-exports.spec.ts` + `admin-import-preview.spec.ts`, desktop and mobile, `inventoryGate` at 320/375/768/1440 | edbright 12/12 (21.0 min), bproton 12/12 (20.8 min) |

The browser receives the checked stream through the server action. That production serialization is exactly what Task 2 must prove on a production build; the bounded byte-action fallback stays in reserve.

**Task 1 accepted.** Next: Task 2.

## Task 2 implementation and local verification (2026-12-11)

Task 2 implementation is complete locally. Its production host verification is pending. Task 1 remains accepted and committed; Task 3 was not started. The working tree started clean. `git log --oneline HEAD..main -- apps/backend` returned no divergence against the checked-out integration reference; remote freshness was not checked. No commit, stash, branch switch or history rewrite occurred.

### Fixtures and production probe

- Extended only the disposable backend test helper and existing process-message client. `prepareAdminExports`, `exportControl` and `exportEvidence` follow the existing counts/clock control pattern. No HTTP control endpoint was added. Private runtime modules are loaded from the running instance's distribution directory.
- The small operational class has campus, subject level and period, two members, published and unreleased submitted writing, fixed millisecond UTC instants, formula-trigger names/titles and roughly 20,000 characters of safe released feedback. Submission bodies, unreleased feedback/score and internal corrections carry exclusion sentinels. Seeded Class A remains non-operational and is used only as a refusal case. A campus reference used as a class reference supplies a separate foreign-record refusal.
- Empty, exactly-10,000 and 10,001 selections exist for every kind. The large classes share 10,001 synthetic users, have one writing homework each, and contain 10,000/10,001 submitted rows respectively. Metadata-owned user, membership, submission and relation tables are inserted in batches of 50; no per-row service loop or production data migration is introduced. Only the small fixture uses ordinary document writes and the existing seed membership capability.
- Test-only response controls preserve real authorization, selection, projection, generation and audit. After the actual handler completes, delayed/error modes replace its generated response body with a byte-mode readable, a 1,024-byte source high-water mark, an explicitly held first chunk and delayed subsequent chunks. The source asserts one committed export event before any byte. Error mode interrupts after the first chunk. Append failure affects only export events. The application-disable switch changes only the disposable child process's existing application flag.
- Event lookup filters `DATA_EXPORTED` by requestId and returns only correlation, format and row count. Source counters describe produced response bytes, completion and interruption; they do not certify delivery. Memory evidence reports process snapshots and lifetime maximum RSS. Browser heap snapshots, sizes, digests and timings are attached separately; neither application-server memory nor deployment-proxy memory is measured.
- Added the production spec to the active real-backend test selection and excluded it from other modes. It downloads all six kind/format combinations through the real page/action and compares exact small-fixture rows and ordering. It covers both formats for every kind at 0/10,000/10,001 rows, including refusal copy, no download and no audit on overflow. Both Administrator personas are used.
- The held response checks no download before completion and one audit before the first chunk. Interrupted bytes and Cancel produce no download and retain the same pending selection. Successful retries keep one audit. A fully server-accepted response is discarded in browser routing; retry must send the identical normalized action body and retain exactly one event. Append failure requires zero source bytes, no download and no event, followed by a successful same-request retry. Application-disabled, revoked-grant, foreign-record and non-operational-class selections refuse through the page action without a file or event.
- CSV inspection checks BOM, record terminator, exact headers/rows, literal formula escapes, UTC `Z` instants and sentinel exclusion. XLSX inspection reads the central directory and uses built-in raw inflation with size bounds; it checks the single sheet, shared/inline/sparse cells, exact headers/rows, numeric UTC dates and formatting, no formulas, hidden sheets, external links or sentinels in any archive part. The installed writer emits no `docProps` entries; their absence is asserted explicitly. No dependency was added.
- Added the operator guide covering kinds, ordering, formats, limits, release privacy, retry/cancellation and the actual buffering costs. Production transport sources remain unchanged. Passing local units provide no reason to implement the reserved byte-action fallback; the host probe decides transport acceptance.

### Local results

Final selected unit command:

```sh
pnpm --dir apps/lms exec vitest run e2e/fixtures/admin-exports.test.ts src/features/admin/exports/stream.test.ts src/features/admin/exports/service.test.ts src/features/admin/exports/actions.test.ts src/features/admin/exports/download.test.ts src/features/admin/exports/export-form.test.tsx e2e/route-inventory.test.ts
```

Passed **123/123 tests across seven files**, zero skips. This includes five new file-inspection checks for quoted/multiline CSV, stored/deflated ZIP, invalid/encrypted/oversized ZIP data, shared/inline XML strings, sparse cells and numeric instants. Existing transport, action, browser receipt, form and inventory checks also pass. The earlier five-file selection passed 86/86; these results are superseded by the final seven-file selection, not added to it.

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
node scripts/lms/check-phase4-contract.mjs --contract
git diff --check
```

All passed. Lint reports zero semantic-style violations. The read-only contract check reports `contract verified` against the existing accepted inventory; it supplies no fresh HTTP evidence. The separate E2E compiler includes the probe and fixture helpers.

A locally generated workbook from the existing compiled writer was inspected without starting a server. The new ZIP/XML helpers correctly read its shared strings, sparse cells, literal formula escape and numeric millisecond UTC instant. This confirmed absent document properties and corrected the probe's initial assumption that those optional parts would exist. It is file-parser evidence only, not a production action/download pass.

Only test harnesses, the new probe/inspection tests, configuration, guide and this summary changed. No backend production source, API specification, references, route, policy, grant definition, dependency, lockfile or shared transport/writer changed. No new page or inventory classification was created. Shared production and measured paths are unchanged, so backend matrices, shared-consumer and performance reruns are not reached by this test-only transport preparation. Historical Phase 20 debt remains unchanged.

### Task 2 host continuation

No backend boot, browser run, socket-binding attempt or production build was performed locally. All actual download, large fixture, cancellation propagation and production serialization observations remain host-pending. These fixtures are prepared and typechecked, not database-executed here. The production probe must pass in both themes before Task 2 acceptance. A configured deployment proxy, if any, remains separately unverified by the loopback harness; browser heap/process snapshots do not establish total memory or concurrency bounds. Held-source tests demonstrate delayed completion, not a measured bound on framework/proxy backpressure queues.

From the repository root, stop manually started application/backend servers first so the isolated harness owns its ports. Compile the current helper once before the browser run:

```sh
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
```

Exact required host commands (each uses the existing isolated production build/start configuration):

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-export-production.spec.ts e2e/admin-exports.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-export-production.spec.ts e2e/admin-exports.spec.ts --project=desktop --project=mobile
```

Record theme/project results and the `file-and-memory-observations`, `boundary-memory-observations` and `transport-observations` attachments here. Retain actual serialization, incomplete-body or cancellation failures as evidence. Confirm whether source cancellation was observed separately from browser abandonment. If the host transport fails, investigate that failure before changing the reserved fallback seams; no alternative endpoint is authorized.

## Task 2 host findings and bounded byte-action correction (2026-12-11)

This section supersedes the earlier stream/resource/cancellation notes and host-pending statements for the original implementation. The earlier sections are historical evidence, not the current transport contract.

Host observations supplied for the edbright production build/start with the real backend:

- **Proved on the success path:** the delayed multi-chunk streamed server action committed the audit before its first byte, produced at least three chunks and completed a browser download. All refusal controls and both `admin-exports.spec.ts` journeys passed.
- **Disproved on the error path:** after the upstream export stream failed following its first chunk, the application logged `Error: The destination stream closed early.` and aborted the action response. The browser-decoded stream never errored; the page stayed on “Preparing download…” and never offered “Retry download”. Stream transport therefore failed production serialization acceptance. A successful streamed download is not proof of working failure recovery.
- **Probe defect:** the workbook styles assertion incorrectly required UTC formatting for Roster and empty files. Only workbooks with instant cells need that number format. The first-row `All date/time values are UTC instants.` assertion still applies to every workbook.

### Current implementation

- The existing typed POST, strict body parsing, admission, exact capability, metadata checks, private/no-store validation and released projection remain in place. No endpoint, dependency or contract was added. Production backend source, routes, policies, grants and reference documents are untouched.
- The export service now consumes and validates the upstream stream to successful EOF **server-side only**. It reuses `FILE_BYTE_CAP` from `private-file-service.ts`: **26,214,400 bytes (25 MiB)**. Declared oversize bodies are rejected before collection; streamed size is checked before each chunk enters the collector, including when no length is supplied. Empty, short, length-mismatched, interrupted and oversized bodies return a non-file status. Available results contain only safe metadata and a complete `Uint8Array`.
- The browser rechecks metadata, byte type, nonempty content and any declared length before constructing a Blob. Non-file unknown outcomes retain the same requestId and body and offer “Retry download”. The server retains chunks plus assembled bytes; serialization and browser bytes/Blob add copies. The file cap is not a measured process-memory or concurrency ceiling.
- “Cancel download” immediately abandons saving and retains retry identity. Departure and Cancel discard late action results. A late success, non-file result or rejection cannot disturb a newer retry. **The browser cannot cancel an in-flight server action's upstream fetch**; generation, server validation and buffering may continue. No rollback is claimed. The guide and transport comments describe this limit and the bounded byte action explicitly.
- Updated stream, service, action, download and form units cover the byte result and refusal/recovery paths. The production probe retains delayed/no-download-until-release, audit-before-bytes, error retry/no-file, single-event replay and audit-failure assertions. Cancellation asserts no file, immediate retry and completed backend source (see host verification below). UTC style checks run only for populated instant cells, and every workbook retains its first-row UTC note assertion.

### Correction validation

The final selection passed **691/691 tests across 35 files, zero skips**. It includes all five touched export unit files, the complete requested Admin selection and the file-inspection fixture tests:

```sh
pnpm --dir apps/lms exec vitest run src/features/admin e2e/fixtures/admin-exports.test.ts
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
node scripts/lms/check-phase4-contract.mjs --contract
git diff --check
```

All checks above passed. Lint reports zero semantic-style violations. The contract check reports `contract verified` against the existing inventory, not new HTTP acceptance. The initial five touched unit files passed 122 tests and found one empty-body fixture timeout: the fixture neither emitted nor closed on its first pull. The fixture was corrected to close immediately before the successful final selection. That initial run is not acceptance evidence.

The pre-existing uncommitted Task 2 harness/probe/guide work was preserved. The correction changes only the owned LMS export seams and tests, the production probe, guide and this summary. `git log --oneline HEAD..main -- apps/backend` again showed no divergence against the local integration reference; remote freshness was not checked. No shared transport, writer, backend production source, permission, route, contract or dependency changed. Backend runtime matrices, shared-consumer regressions and measured CSRM performance paths are therefore not reached by this correction. No full application/backend suite was run; historical Phase 20 debt is unchanged.

## Task 2 host verification (2026-12-12)

The corrected production probe passed in both themes on a production build/start with the real backend (SQLite child, OIDC mode, `LMS_E2E_JOURNEY_FIXTURE` unset):

| Theme | `admin-export-production.spec.ts` + `admin-exports.spec.ts`, desktop and mobile | Time |
|---|---|---|
| edbright | 12/12 passed | 9.1 min |
| bproton | 12/12 passed | 9.1 min |

**The bounded byte action is the accepted transport.** The streamed server action stays disproved on the error path (above).

Three probe/fixture defects were found on the host and fixed before the passing runs. None of them was a product change:

- **The error-mode fixture never ended the response.** It replaced the body with a stream that threw after the first chunk. Koa only logs a body-stream error raised after headers are sent, so the chunked response stayed open and no client could observe the interruption. A real interruption drops the connection. The fixture now destroys the response socket before throwing. With that, the byte action reports a non-file outcome and the page offers “Retry download” with the same request identity.
- **The boundary test spent 15 to 40 minutes per large file in assertions.** The backend served each 10,000-row export in under 1 s. `inspect` made one Playwright `expect` per cell and per instant, about 200,000 recorded steps per file. Per-cell checks now collect violations in plain loops and assert once, with the same tolerance (`toBeCloseTo(…, 8)` ≡ |Δ| < 5e-9). The boundary test now takes about 2.2 min per project.
- **The fixture session tokens expired mid-run.** They are minted once at backend boot with a one-hour lifetime, and the slow boundary run outlived it. The page fell back to “Your session has ended”. The journey lifetime is now four hours. Expiration scenarios still mint their own explicit tokens.

The cancellation step no longer waits for the abandoned action's network response to finish. The browser cannot abort a server action, so that wait proved nothing about cancellation and hung the probe. The step still proves the following: no file is offered; Retry appears immediately; the pending request identity is unchanged; the backend source completes after release; and the retry downloads with exactly one audit event.

The line reporter keeps observation attachments in the test result only, so no attachment file was retained. The memory numbers remain the backend snapshots and lifetime maximum RSS recorded by the attachments' own scope notes; no bounded process-memory claim is made.

Rerun after the fixes: `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` and `pnpm --dir apps/lms typecheck` passed. Earlier in this pass, the touched-selection Vitest run (`src/features/admin`, `e2e/fixtures/admin-exports.test.ts`, `e2e/route-inventory.test.ts`) passed 701/701 across 36 files, and lint, `api:check` and the backend test compile passed. No backend production source, route, policy, grant, contract or dependency changed, so backend matrices and CSRM regressions are not reached.

Still unmeasured: deployment-proxy delivery, application-server memory and total concurrency bounds.

**Task 2 accepted.** Next: Task 3.

## Task 3 implementation and local verification (2026-12-12)

Task 3 is implemented and locally checked; its browser/runtime acceptance remains host-pending. Tasks 1 and 2 remain committed and host-accepted. The bounded byte action in the LMS export feature remains the accepted transport. No production transport correction or new streaming claim is made here.

### Journey and inventory changes

- Extended the existing `admin-exports.spec.ts` journey for both `adminOne` and `adminTwo`, preserving the original six kind/format downloads, no-prefetch assertions, same-body lost-response retry, missing-class, Student and missing-grant refusals. Both personas now actually download the second-campus class rather than merely select it; its empty roster is inspected as headings only.
- Added small operational second-campus classes with zero, one and three released result rows, an 85-character class title and about 20,000 characters of released feedback. These fixtures reuse the existing enrolment references and seed membership boundary; they avoid the production probe's bulk fixture. File rows, headings, long class title and complete feedback are inspected using the existing CSV parser. Violations are collected in plain loops and asserted once, with no assertion per cell or row.
- Added a disposable roster-only Administrator fixture using the existing document-service grant-update pattern. It retains the explicit Administrator Role, class/reference grants and other functions while substituting a fixture Function linked only to the existing roster FunctionAPI. No production grant definition changes. Both personas see only Roster, can download it, and are refused Gradebook and Results through the actual page action. Untrusted retained requests exercise that action despite hidden radios; each refusal requires no download and no new export event. No request or response is substituted for these refusal checks.
- Both return links are followed: `Back to class` reaches the selected class and browser Back restores its export context; `Back to Data` reaches Data, whose Export data link returns to an unselected form. The long-title class detail is also rendered and gated.
- Added four-width `inventoryGate` checks, including axe and no page overflow, for second-campus selection, zero/one/many results, partial grants, each exact-operation refusal, missing reference, retry and Data/Class return states. Each of these checks also runs at 200% root text size, with Tab/Shift+Tab focus traversal at every width. Keyboard Enter submits the new downloads and refused retries. This is implemented coverage, not observed browser acceptance.
- The export page intentionally has no feedback preview or report rows. Long feedback is checked intact in downloaded CSV; no on-screen feedback wrapping claim is made. The visible long-title class and the export selection/disclosure/outcome text receive the overflow and text-size checks. The earlier accepted production probe retains its CSV/XLSX content evidence; this task does not claim a new workbook-rendering observation.
- Registered partial export access and supplementary Data/Class return coverage in `route-inventory.ts`. The additional coverage is checked for existing specs, axe and inventory gates alongside the owning specs. The owning Data spec remains unchanged, preserving the independent Student coverage contract. Added page units for roster-only and gradebook/results-only exact grants, an ungranted URL kind, and both return links.

Changed files are limited to the export journey, route inventory and its test, export form test, disposable journey helper, process-message client, and this summary. No production source, specification/reference, route, policy, grant definition, manifest or lockfile changed. No commit, stash, branch switch or history rewrite occurred.

### Local results

```sh
pnpm --dir apps/lms exec vitest run src/features/admin e2e/route-inventory.test.ts src/lib/api/server-client.test.ts src/lib/testing/student-accessibility.test.ts e2e/fixtures/admin-exports.test.ts
pnpm --dir packages/strapi-client exec vitest run src/client.test.ts
```

Passed **871/871 tests across 38 LMS files**, and **38/38 shared-client tests**, zero skips. The LMS selection includes every export form/action/download/service/stream test and the complete Admin feature selection. An initial selection passed 869 tests and failed one existing Student inventory assertion because Data's owning-spec list was extended. Supplementary return-context coverage now preserves that list and is independently validated by the inventory tests; the final full selection passes.

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm typecheck
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
node scripts/lms/check-phase4-contract.mjs --contract
git diff --check
```

All passed. Lint reports zero semantic-style violations; API declarations match the local specification. The contract check reports `contract verified` and provides no new HTTP observation. The first backend test compile caught a missing required `published` field in the new seed write; it was added before the passing compile. No backend boot, integration execution, browser run or socket-binding attempt occurred locally.

### Shared-consumer reconciliation

```sh
git diff 41d6a3f6f..HEAD --stat -- packages apps/backend/src apps/csrm
git diff 41d6a3f6f..HEAD --stat -- pnpm-lock.yaml
git diff HEAD --stat -- pnpm-lock.yaml
node -p "require('./apps/backend/node_modules/write-excel-file/package.json').version"
```

All three diffs are empty. The installed writer reports **4.1.1**, unchanged, with no lockfile delta. The current task likewise changes no shared production package, backend source or CSRM path.

Under the standing gate in `docs/migration/lms/PHASES.md`, backend `lms-admin-exports.integration.test.ts` and `exports.integration.test.ts` writer regressions are **not reached**: no selector, writer, handler or backend production behavior changed. Their runtime execution was not performed and is not claimed as a pass. The changed disposable helper is typechecked and must execute in the pending real-backend journey. Routes, policies, grant definitions and permissions are unchanged, so the production authorization matrix is not reached. CSRM `e2e/performance.spec.ts` is **not reached** because no measured shared path changed; CSRM E2E/output regressions likewise have no changed production consumer. CSRM typecheck and both requested transport unit selections nevertheless passed. Export has no matching legacy operational row to retire; authoring imports and CSRM exports are preserved. Existing milestone debt is unchanged.

### Host continuation and production limits

The new journey assertions and fixtures have not been runtime-executed. Required Task 3 host commands, from the repository root with manually started servers stopped so the isolated harness owns its ports:

```sh
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-exports.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-exports.spec.ts --project=desktop --project=mobile
```

The existing configuration builds and starts the isolated production application. Record both themes/projects, both personas, both campuses, four widths (320/375/768/1440), ordinary and 200% text gates, keyboard traversal, exact-grant action refusals, actual files and return-context outcomes here. A product failure must stop acceptance and be recorded; it does not authorize a production fix within this task.

For an explicitly requested supplementary backend writer regression run, the exact host commands are below. These socket-binding tests remain unrun locally and are not required by this unchanged shared path:

```sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-exports.integration.test.js .tmp/tests-dist/tests/exports.integration.test.js
```

Task 2's accepted host production probe remains the evidence for the bounded byte action, all six CSV/XLSX outputs, row boundaries, interrupted receipt, immediate abandonment and same-request replay. Task 3 has not rerun that unchanged probe. Deployment-proxy delivery, application-server memory and concurrency limits remain **unmeasured**. Backend memory snapshots do not establish those limits; the 25 MiB file cap does not bound total process memory. Browser cancellation abandons saving and cannot cancel an in-flight server action's upstream work. No successful disk-save or deployment-proxy claim is made.

## Task 3 host verification (2026-12-12)

The real-backend journey ran with the import preview spec on a production build/start (SQLite child, OIDC mode, `LMS_E2E_JOURNEY_FIXTURE` unset):

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=<edbright|bproton> pnpm --dir apps/lms exec playwright test e2e/admin-exports.spec.ts e2e/admin-import-preview.spec.ts --project=desktop --project=mobile --reporter=line
```

| Theme | Result | Time |
|---|---|---|
| edbright | 12/12 passed | 23.8 min |
| bproton | 12/12 passed | 24.2 min |

The run covered both personas, both campuses, and the zero, one and three-row results files with the long class title and feedback intact. Exact-grant Administrators saw only Roster, downloaded it, and were refused Gradebook and Results through the real page action, with no file and no new export event. Both return links and browser Back restored their context. Every new state passed `inventoryGate` at 320/375/768/1440 (axe, no overflow), at ordinary and 200% text, with Tab/Shift+Tab traversal.

The first host run passed every functional step but failed one assertion in each test. `getByRole('alert')` also matched Next's empty route announcer, which is `role=alert`. The refusal text was already on screen. The assertion now targets the exact refusal text. This was a test fix only.

Local reruns after the fix: backend test compile and E2E TypeScript passed, as did LMS Vitest 709/709 (37 files: `src/features/admin`, route inventory, export fixtures, server client), LMS typecheck and lint, and CSRM typecheck.

Shared-consumer reconciliation stands as recorded above: no shared package, backend source, CSRM path or lockfile changed in 21-22. The writer stays at 4.1.1. Backend writer regressions, the authorization matrices and CSRM performance are not reached, and were not run.

Still unmeasured: deployment-proxy delivery, application-server memory and concurrency limits. No disk-save claim is made beyond the browser download events.

**Task 3 accepted. Plan 21-22 complete.** Next: plan 21-23 (audit portal, history retirement and final operation/retirement parity).

## Exact stop/resume point

Plan 21-22 is complete; all three tasks are committed and host-accepted. Resume with plan 21-23.
