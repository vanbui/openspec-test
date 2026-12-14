---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "23"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
acceptance: host-accepted
next_task: "Phase 21 operator UAT (configured delivery, family conversation, authoring smoke)"
updated: 2026-12-12
key-files:
  created:
    - apps/lms/src/features/admin/audit/schema.ts
    - apps/lms/src/features/admin/audit/service.ts
    - apps/lms/src/features/admin/audit/audit-view.tsx
    - apps/lms/src/features/admin/audit/event-changes.tsx
    - apps/lms/src/features/admin/audit/service.test.ts
    - apps/lms/src/features/admin/audit/audit.test.tsx
    - apps/lms/src/app/(protected)/admin/audit/page.tsx
    - apps/lms/src/app/(protected)/admin/audit/loading.tsx
    - apps/lms/src/app/(protected)/admin/audit/error.tsx
    - apps/lms/e2e/admin-audit.spec.ts
  modified:
    - apps/backend/tests/helpers/lms-journey-runtime.ts
    - apps/lms/e2e/real-backend.ts
    - apps/lms/e2e/route-inventory.ts
    - apps/lms/e2e/route-inventory.test.ts
    - apps/lms/playwright.config.ts
    - apps/lms/src/lib/testing/student-accessibility.test.ts
    - apps/backend/tests/lms-admin-audit.integration.test.ts
    - apps/backend/tests/lms-family-admin.integration.test.ts
    - apps/lms/e2e/admin-people-family.spec.ts
---

# 21-23 execution evidence

Tasks 1 and 2 are committed and host-accepted, including rebuilt post-retirement proof. Task 3 is locally reconciled with final host checks pending; its dated continuation below is the current stop point. Task 3, plan 21-23 and Phase 21 remain incomplete. Earlier stop points are historical. No commit, stash, branch switch or history rewrite occurred in the Task 3 continuation.

## Task 1 changes and decisions

- Created `/admin/audit` with page-local loading and error boundaries, the existing page header, section recovery, live messages, labelled native controls and a named scrollable table. Only this page was added to the inventory and exact Admin-only accessibility classification. The independent Student matrix remains unchanged.
- Closed query validation admits only actor/action/target type/target reference/learner/from/to/page/pageSize. GET forms disable autocomplete, key their controls and reset pagination when filters are applied. Dates use Sydney calendar bounds, including daylight-saving changes; default selection is the most recent 30 centre calendar days, including today. Conversion produces UTC instants before checking the 366-day elapsed maximum. Invalid input never falls back to an unfiltered request.
- The typed audit service requires the exact read operation and Function, makes private uncached reads, validates the safe DTO and checks page identity, row limits, unique references, date bounds, filter correspondence and descending time/reference order. Safe changes accept only the existing scalar-field allowlist. Unknown/private DTO fields are refused.
- Actor and learner choices come from every admitted People page. Missing People access or a failed secondary read keeps the audit events and selected references visible, with an explicit choices-unavailable message. Historical actor names are retained exactly as supplied.
- Stored target snapshots are text. The safe DTO has no target-existence indicator; no target link is fabricated for archived records, and this page performs no speculative target reads. No additional contract field or operation is needed. Subjectless rows remain intelligible. Correlation groups link to every loaded event without changing chronological row order or event counts; they explicitly disclaim completeness across pages. Scalar changes, full reasons and event references are keyboard-accessible disclosures. No editing, deletion, file rows, private payload or download control is offered.
- The disposable audit fixture appends 27 historical events through the existing append seam loaded from the running distribution instance. It includes historical and system actors, an archived class snapshot, a shared correlation, scalar changes, long reasons and excluded-content sentinels. The journey also performs a real subjectless rejection and checks its trusted actor, reason, target and correlation. Existing operational enrolment fixtures supply campus, subject level and academic period for any classes used by that transition.
- The new real-backend journey covers both Administrator personas, populated/empty/invalid/partial/refused pages, filtering, pagination, Back/reset, expanded details, nonrecursive reads, missing exact grants and Student refusal. It calls the inventory gate at all four widths with ordinary and 200% text, plus keyboard and accessibility checks. Disposable role-link controls are audit-journey-only and expose no HTTP control endpoint. This is implemented coverage, not observed runtime evidence.

## Local verification

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/audit/service.test.ts src/features/admin/audit/audit.test.tsx
pnpm --dir apps/lms exec vitest run src/features/admin e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts
```

Final audit selection: **32/32 tests passed across two files**. Final complete Admin/inventory/Student selection: **894/894 tests passed across 38 files**, zero skips. Coverage includes default/max/reversed/date bounds, both daylight-saving transitions, strict enum/id/query validation, repeated numeric values, pagination/order, legacy/system/subjectless events, scalar safety, excluded sentinels, absence of mutation controls and fabricated target links, related-event references, all People option pages, exact-grant refusal, secondary-read failure and whole-view retry without duplicate forms/headings. The Student matrix remains 158 cells.

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
pnpm --dir apps/csrm typecheck
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
git diff --check
```

All passed. Lint reports zero semantic-style violations. API declarations match the local specification. The backend helper compile passed after its final change. Final LMS typecheck, lint and E2E compile include the new journey and page-recovery tests. A scope check confirmed exactly 17 changed/new files: the 16 Task 1 files plus this summary, with no trailing whitespace.

The first broad selection passed 888 tests. Review added strict rejection of single-value numeric arrays, complete People option pagination and three page-state tests before the final 894-test run. Intermediate compiles caught an unsupported live-message prop, a numeric-coercion input type and an overly narrow test-grant type; these were corrected before the successful final checks. Intermediate failures are not acceptance evidence. No full application/backend suite or socket-binding check was run.

## Standing gate and shared consumers

No production backend, shared package, contract, permission definition, reference, dependency or lockfile changed. Only Task 1's listed files and this summary were edited. Backend production authorization matrices and writer suites are not reached; the changed disposable helper requires compile and host execution. No shared measured path or consumer behavior changed, so shared-consumer runtime/performance suites are not reached. The requested shared-consumer typecheck is still run. Existing milestone debt remains unchanged.

`git log --oneline HEAD..main -- apps/backend` returned no divergence against the local integration reference. Remote freshness was not checked. No backend boot, browser run or socket-binding attempt occurred locally.

## Host continuation

Run from the repository root, with manually started servers stopped so the isolated harness owns its ports:

```sh
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts --project=desktop --project=mobile --reporter=line
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts --project=desktop --project=mobile --reporter=line
```

Record actual results for both themes/projects, both personas, all four widths (320/375/768/1440), ordinary/200% text, keyboard disclosures/filtering, exact-grant refusals, safe historical and subjectless rows, pagination and nonrecursive reads. Pending checks are missing evidence, never a pass. A runtime failure must be recorded and corrected within the authorized Task 1 files.

## Task 1 host verification (2026-12-12)

Real-backend `admin-audit.spec.ts` ran on a production build/start (SQLite child, OIDC mode, `LMS_E2E_JOURNEY_FIXTURE` unset): edbright 4/4 (9.3 min) and bproton 4/4 (9.3 min), desktop and mobile projects, `inventoryGate` at 320/375/768/1440.

The host gate found three page defects. All were fixed in the audit view before the passing runs:

- **Disclosure targets were too small** (WCAG 2.5.8). Each of the eight table columns wraps anywhere, so at 320 px the browser crushed the Details and Reason columns to 14 px wide. “Show changes”, “About this event” and “Read full reason” became 11–14 px targets. The table now has a 64 rem minimum width and scrolls inside its named `ScrollableTable`, as the other wide Admin tables do. The disclosures also carry `min-h-11`, like the export page's “About this download”.
- **Actor name and role ran together.** The name was a bare text node followed by the role paragraph, so the cell read as one string, for example “Strapi admin #17CentreStaff”. The name is now its own paragraph.
- These were product fixes in the Task 1 page only. No backend, contract or route changed.

Local reruns after the fixes: Vitest 894/894 (38 files: `src/features/admin`, route inventory, Student accessibility), LMS typecheck and lint, as well as the earlier api:check, E2E TypeScript and backend test compile.

Known cost, not a defect: the Actor and Learner choices come from admitted People reads, as the UI spec requires, and the page reads every People page (100 per request) on each render. With a large centre population this adds sequential requests to each audit view. The audit list stays available if choices fail (“People choices are unavailable. …”).

**Task 1 accepted.** Next: Task 2 (history plus audit proof, legacy history retirement with read-hook rehome).

## Task 2 pre-retirement proof changes

This continuation implements only the first half of Task 2. The production backend, operation ledger, reference files, routes, policies and grant definitions are unchanged. `admin::lms.learner-history.read` and the existing read-hook registration remain in place. The test harness changes only disposable role links when exercising restricted access.

Changed files:

- `apps/backend/tests/helpers/lms-journey-runtime.ts`
- `apps/backend/tests/lms-admin-audit.integration.test.ts`
- `apps/backend/tests/lms-family-admin.integration.test.ts`
- `apps/lms/e2e/real-backend.ts`
- `apps/lms/e2e/admin-audit.spec.ts`
- `apps/lms/e2e/admin-people-family.spec.ts`
- `apps/lms/e2e/route-inventory.ts`
- `apps/lms/e2e/route-inventory.test.ts`
- This summary.

The new disposable proof runs separately for each Administrator composition using the session credentials issued at backend boot. Signed HTTP requests exercise the admitted services for rejection, second-campus waitlist approval, learner-profile change, paper consent, guardian link, Tutor appointment, class creation/change, session generation, placement assignment/link request, class-import preview/commit and gradebook export. Every request is replayed with the same identity/body and checked against the persisted event count. Family writes use the newly approved second-campus learner so the combined-role Administrator is not asked to administer their own child's consent. The simulated link delivery is counted once across replay and remains explicitly not configured; it is not configured-delivery or family-contact acceptance evidence.

Assertions bind each event to its expected action, stored actor identity/name/role, target and label, subject, request correlation and reason, including a null reason where the approved operation has none. Session generation retains the primary subjectless event and one correlated event per affected learner/Tutor. Import commit retains one event per created class plus its preview summary; these are distinct targets, not duplicates. Older unsupported target kinds retain the existing safe event-reference projection. No new contract is invented.

A self-target refusal is checked for no event. A test-only exception after the real consent append proves that the enclosing transaction restores family state and removes the inserted event. The patch is restored in a finally block. Gradebook exports use an operational class with campus, subject level and dated academic period. A real Tutor marks, publishes and resets writing; identical export retries recompute safe bytes, hide unpublished scores/feedback/private work, expose only released feedback/score and keep one export event. The learner's actual writing response is checked at the same release boundaries.

The portal journey compares all expected rows in batches on `/admin/audit` and applicable learner histories, checking the named actor, reason, target snapshot and correlation once per event reference. It checks second-campus and newly approved learners, all 27 historical references, archived snapshots and historical/system actor labels. Unrelated subjectless rejection/class/import/export events stay out of learner history. Repeated audit reads and audit-only page renders add no event; history refreshes retain their open-event references. Restricted cases cover audit-only, People without audit, neither exact Function and direct history refusals for both personas. Exact refusal copy avoids the route-announcer alert trap. The gate runs all four widths, both ordinary and 200-percent text, keyboard interaction, reduced motion and accessibility checks.

The existing family journey additionally compares committed family event references, actors and reasons between history and audit, and checks that its lost-response consent retry has one audit event. Learner history gains additional audit-spec inventory coverage, and audit gains additional family-spec coverage; both owning specs remain registered. Both specs were already included in the real-backend test selection, so no configuration change was needed. No change to `inventory-gate.ts` was necessary.

The reached backend tests extend historical evidence and distinct grants for both Administrators, audit-read nonrecursion, independent hourly opens, and explicit actor/learner/resource/next-hour dedupe boundaries. They preserve the existing direct legacy-history positive and retention coverage. They are compiled locally and await host execution.

## Task 2 local verification

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts src/features/admin
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm typecheck
git diff --check
```

The Admin/inventory selection passed **733/733 tests in 37 files**, zero skips. After the final inventory cross-link, `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts` passed **13/13 tests**, and the E2E TypeScript project was recompiled successfully. A final scope check confirmed exactly the nine authorized files above changed, with no production backend, reference or ledger edit. LMS typecheck/lint passed with zero semantic-style violations; API declarations match the local specification. Shared-consumer typecheck passed. Both test TypeScript projects compiled successfully, including the final proof additions. An intermediate backend test compile found an overly narrow fixture-version parameter; it was corrected before the successful compiles. No runtime backend test, browser test, socket-binding attempt or full suite ran locally.

The local integration reference has no missing backend commits (`git log --oneline HEAD..main -- apps/backend` returned no rows). Remote freshness was not checked; no integration or history operation was performed. Production backend, shared transport, authorization, contracts, writers and measured paths are unchanged. Shared-consumer runtime/performance and production authorization matrices are not reached by this test-only diff. Existing milestone debt, PostgreSQL evidence and the prior export production-download evidence are not closed by this run.

## Task 2 required host proof before retirement

Stop manually started application/backend servers first. From the repository root, compile and execute the selected backend tests serially; the runtime owns its disposable database and compiles the production source at boot:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-family-admin.integration.test.js
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
```

Record actual per-spec/theme/project results, both personas, all four gate widths (320/375/768/1440), ordinary/200-percent text, keyboard/accessibility, safe release boundaries, historical/correlated/subjectless events, replay and rollback. These results are missing evidence until executed. The earlier Task 1 result does not cover these additions.

Where the disposable PostgreSQL gate is configured, retain `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE` privately in the host environment, then run:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
```

A missing gate or skipped dialect is missing evidence. This audit selection does not replace the earlier genuinely concurrent lifecycle/import/backfill evidence. Configured delivery and the prior export production-download probe remain separate host evidence.

## Task 2 pre-retirement host verification (2026-12-12)

The first host run failed in fixture code only (12 passed, 4 failed). Fixes, all in `apps/backend/tests/helpers/lms-journey-runtime.ts`:

- `runAdminRequest` records a post-commit delivery outcome as a separate event of the same type with a `:delivery` dedupe key. The once-only proof now excludes those rows, asserts at most one per action, and falls back to them for delivery-outcome types (for example `PLACEMENT_LINK_FAILED`), which exist only as the delivery event. A failed match now reports the correlated rows.
- The released-export proof published a writing mark with no criteria or rubric, which `validateReviewedMark` refuses (409). The fixture homework now carries one criterion, the mark carries a matching `tutorRubric`, and the released score expectation is `3`.

After the fixes, on SQLite through the production runtime:

| Check | Result |
|---|---|
| `admin-audit.spec.ts` + `admin-people-family.spec.ts`, edbright, desktop + mobile | 16/16 (30.2 min) |
| same, bproton | 16/16 (30.0 min) |
| `lms-admin-audit.integration.test.js` + `lms-family-admin.integration.test.js`, SQLite, rebuilt after the fixes | 21 tests: 20 pass, 1 skipped (the PostgreSQL-only case) |
| `lms-admin-audit.integration.test.js`, disposable PostgreSQL gate (`LMS_PG_GATE_REQUIRED=true`) | 19/19, none skipped |
| E2E typecheck, `e2e/route-inventory.test.ts` | pass, 13/13 |

The specs cover both Admin personas, the 320/375/768/1440 gate widths, ordinary and 200-percent text, keyboard and axe checks, real action audit, learner history, replay and rollback. **The pre-retirement proof is accepted.** The retirement half below is next.

## Exact stop/resume point and deferred retirement files

Task 1 remains accepted. Task 2 is resumable at the host pre-retirement proof above; no retirement prerequisite is called passed. Task 3 has not started. Fix any proof failure within this slice and record the actual results before proceeding.

Only after the portal history plus audit proof passes, stop backend runs and perform the remaining Task 2 retirement/rehome work in a subsequent continuation:

1. `apps/backend/src/lms/family/admin.ts`: retire the server history surface, its `HISTORY_ACTION`, action provider and `GET /lms/learners/:studentId/history` registration. This checkout has no separate legacy history page component; the remaining surface is the server registration.
2. `apps/backend/src/lms/family/access-events.ts`: move the existing content-manager `registerLearnerRecordReadHook` here, preserving its private runtime context, content-manager-only checks, existing parent/self reads, hourly actor/learner/resource dedupe and bounded logged data. Keep the append seam and 24-month retention behavior intact.
3. `apps/backend/src/lms/register.ts`: register that rehomed hook exactly once at the stable backend registration seam. `apps/backend/src/lms/audit/reads.ts`: retain the dedicated portal history read and its existing access-event append; review its import seam without broadening authority.
4. `apps/backend/src/index.ts`: remove the legacy history action/route startup and the former read-hook import/call. `apps/backend/src/lms/admin/extensions.ts`: remove only `admin::lms.learner-history.read` from the legacy feature-action list; preserve retained authoring and identity ownership.
5. `scripts/lms/phase21-contract.mjs` and `docs/references/served-operations.json`: record only the actual reviewed retirement delta after rebuilding, preserving operation owners and existing grants/history.
6. `apps/backend/tests/lms-family-admin.integration.test.ts`, `apps/backend/tests/lms-admin-audit.integration.test.ts`, `apps/backend/tests/lms-admin-extensions.integration.test.ts`: replace the old-history positive with rebuilt direct-route refusals; prove single hook registration, unchanged historical parent/self behavior, dedupe/retention, and retained MODULE authoring/identity-owner positives. Rebuild and rerun these serially, the reached family-access/authorization checks, and both portal specs in both themes before finishing Task 2.

No retirement edit or Task 3 reconciliation is part of this continuation.


## Task 2 retirement continuation (2026-12-12)

The accepted pre-retirement results above authorize this continuation. The six deferred retirement steps are implemented; Task 2 remains open until rebuilt host verification passes. Task 3 has not started. The prior stop-point paragraph describes the earlier proof-only continuation.

Changes and decisions:

- Removed the legacy history action, provider, reader and route from `family/admin.ts`, leaving an inert module for the existing retirement-source checker. Removed the action from the feature list and its startup import/calls. Stored historical permissions and events are preserved.
- Moved the existing content-manager read hook unchanged into `family/access-events.ts`; its only call is now in `registerLmsModel`. The request context remains private to the running backend instance. Existing parent/self read services, append seam, hourly actor/learner/resource key and 24-month retention are unchanged. The dedicated portal reader and its append in `audit/reads.ts` are unchanged.
- Extended the existing retired-path boundary to return 404 for the exact legacy history path, including a trailing slash, with LMS on or off. This prevents the admin fallback from answering an unmounted history request with a page. It admits no new operation.
- Added only the 21-23 history retirement entry to `PHASE21_RETIREMENTS`; approved operation owners, grants and previous retirement history are unchanged. Reviewed `docs/references/served-operations.json`: it has no legacy history entry, only the dedicated portal history operation. Its actual retirement delta is zero, so the file and its generation timestamp are preserved. Live inventory comparison remains host-pending.
- Replaced legacy positives with refusal checks for historical stored permissions, anonymous requests and both portal administrators. Preserved historical consent/link evidence checks, access dedupe and retention assertions. Added content-manager-only/no-session/invalid-actor exclusions and an exact bounded payload assertion. Updated extension action/route expectations, startup registration assertions and endpoint inventory expectations. Retained MODULE authoring controls and the identity-owner controls in `lms-admin-family.integration.test.ts` are unchanged.
- Repository searches for the retired action and history paths found only retirement guards, negative/mutation tests and historical approved records after these edits. Dedicated portal history and unrelated application history remain intact; browser fixtures already use the dedicated route and require no edit.

Local results for the retirement diff:

- `pnpm --dir apps/backend exec tsc --pretty false` and `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`: passed again after the final source/test edits. `pnpm --dir apps/backend grading:build` and `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs`: passed.
- `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (zero semantic-style violations) and `pnpm --dir apps/lms api:check`: passed.
- `pnpm --dir apps/csrm exec tsc --noEmit --pretty false` and `pnpm --dir apps/csrm api:check`: passed with no declaration delta.
- `node scripts/lms/check-phase4-contract.mjs --contract` passed; `--register` loaded the operation register and explicitly did not verify live served inventory. A first invocation without a mode refused with the documented mode requirement; it changed no files.
- `node scripts/lms/check-phase4-contract.mjs --complete` passed static contract checks: 49 Admin operations, zero pending operations. This is not Task 3 reconciliation or live route acceptance.
- `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs`: 205 passed, zero skipped. The final boundary change does not affect these contract inputs; the renamed test description has no behavioral change.
- `pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/lms-admin-ui.unit.test.js`: final rerun passed, 9 tests, zero skipped, including the extended retired-history boundary and single startup registration.
- `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts`: 175 tests passed across both files.
- `git diff --check`: passed.
- No backend boot, integration test, browser run, database gate or authorization matrix ran locally. Process enumeration is unavailable in this restricted environment; no backend process was started by this continuation. Local `main` has no backend commits absent from this checkout; remote freshness was not checked. No commit, stash, branch switch or history operation was performed.

The changed backend paths are LMS-only registration, legacy admin access and access-event logging. Shared transport, content types, authorization algorithms, identity ownership, writers and measured CSRM request paths are unchanged. No CSRM runtime/performance spec is reached. No datamodel, schema, flag, committed configuration, dependency or catalogue changed. Full suites were not selected.

## Task 2 post-retirement host commands still required

Stop manually started backend/application servers first. From the repository root, rebuild once and run the selected runtime tests serially:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-family-admin.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js .tmp/tests-dist/tests/lms-admin-family.integration.test.js .tmp/tests-dist/tests/lms-admin-people.integration.test.js .tmp/tests-dist/tests/lms-effective-access.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
```

With the disposable database credentials and matching database guard set privately as described above:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
```

Record actual results after this retirement diff: both administrator personas, all four gate widths, both themes, keyboard/axe/text zoom, safe historical projection, nonrecursive audit reads, legacy route/action refusal, retained MODULE authoring and identity ownership, parent/self access, dedupe and strict retention cutoff. Skips remain missing evidence. Confirm no duplicate hook registration against the final backend runtime. Preserve earlier accepted proof as historical evidence; it does not establish post-retirement behavior. Do not mark Task 2 complete or advance to Task 3 until these host results are accepted.

## Task 2 post-retirement host verification (2026-12-12)

Reviewed the retirement diff: the legacy action, provider, reader and route are gone; `family/admin.ts` stays as an inert module because the retirement-source checker reads it for the 21-10 and 21-23 rows; the boundary returns 404 for the exact legacy path with LMS on or off; the content-manager read hook moved unchanged and its only call is in `registerLmsModel`, which `src/index.ts` calls once from `register()`.

Rebuilt (`grading:build`, maintenance-switch refusal, backend and test compiles) and ran on the host:

| Check | Result |
|---|---|
| 11 selected backend files on SQLite (family-admin, admin-audit, admin-extensions, family-endpoints, admin-family, admin-people, effective-access, endpoints-contract, served-operations, LMS and CSRM authorization matrices) | 2477 pass, 0 fail, 3 skipped (21 min); the skips are the three PostgreSQL-only cases |
| `lms-admin-audit` + `lms-authorization-matrix` on the disposable PostgreSQL gate | 2025/2025, none skipped (12 min) |
| `lms-admin-family` + `lms-admin-people` on the disposable PostgreSQL gate (the two remaining PostgreSQL-only cases) | 58/58, none skipped |
| E2E typecheck | pass |
| `admin-audit.spec.ts` + `admin-people-family.spec.ts`, desktop + mobile, edbright | 16/16 (30.6 min) |
| same, bproton | 16/16 (30.3 min) |

The legacy route is refused for both portal administrators, a stored historical permission and anonymous requests, with no event appended. Only authenticated content-manager reads are logged, with an exact bounded payload; dedupe, retention, parent and self history, retained MODULE authoring and identity ownership hold. **Task 2 accepted.** Next: Task 3.


## Task 3 reconciliation continuation (2026-12-12)

Task 3 is locally implemented and reconciled; **host verification remains pending, Task 3 is not complete**. Tasks 1/2 retain their committed host acceptance above. Plan 21-23, Phase 21 and the requirement checkboxes remain open. No next phase or milestone-close action was started. Starting tree was clean at `89336dacb`; no commit, stash, branch switch or history operation was performed.

Changes and decisions:

- Wrote [21-VALIDATION.md](21-VALIDATION.md) with literal operation-by-operation paths, FunctionAPI/Function, descriptor, input/response schemas, media/status, owners and single source registrations. Complete checking returns 49 served Admin rows, zero pending, one committed served row per operation. This is source/inventory parity; the live server observation for this continuation is still host-pending. Historical mounted HTTP/inventory proof is traced to each shipping SUMMARY.
- Compared both catalogue copies: **4/30/113 bootstrap**, **3/23/87 draft**. All 49 exact mappings, eight Admin Function memberships, ten Administrator Function links and no grant leakage hold. The existing canonical inverse hashes pass, preserving the two distinct prior histories. No catalogue, grant history, stored permission or served-inventory file changed.
- Added only missing mutation cases: duplicate installed registrations for each early-owned read, and an Admin Function granted to the Student Role. Existing missing/public-duplicate/wrong-grant/branch/field/media/status/restored-retirement cases were retained and rerun. Each new case starts from a passing complete snapshot.
- **Real defect found and fixed:** the early-owner assertion failed because `list-sessions` inherited owner `21-13` from its group. Its source registration remains unique, and 21-05's accepted HTTP/inventory record establishes first owner `21-05` at `97fb20bb8`. Added that explicit owner override in `phase21-contract.mjs`; no route, service, descriptor, grant, schema or response changed. List-classes/get-references remain 21-04; audit/history remain 21-03. Initial combined test run: 206 pass, 1 fail for this defect; final run below passes all 207.
- Wrote [21-VERIFICATION.md](21-VERIFICATION.md): all five roadmap criteria, every clause of ADM-03/ENR-07/ENR-08/ADM-04/ADM-05, P21-01 through P21-31 and every §13 self-operation resolve through evidence E01–E23 to actual recorded commands/results, revisions and plan SUMMARY sections. All three import kinds and all six export kind/format combinations are explicit. Retirement reconciliation closes the five register entries/six operational actions from each shipping plan's actual ordered before/rebuild/after record. Historical closure does not replace the final host rerun.
- Confirmed retained author/import actions, MODULE manage/residual MODULE send and math-field HTTP controls. A manual authoring editor/math visual smoke remains missing where earlier records say it was not run. No field, datamodel, schema, identity-provider flag, committed configuration or dependency was touched.
- Recorded evidence limits explicitly: actual PHONE acknowledgement software proof is not an actual family conversation; configured delivery/inbox UAT is missing. Export bounded-byte production probe is accepted historically; streaming error propagation was disproved. Deployment-proxy delivery, application-server memory/concurrency and disk-save guarantees remain unmeasured. The existing session online-link 2048 contract versus 500 model bound from 21-13 remains an unresolved pre-existing mismatch; no schema correction is authorized in this run.

### Task 3 local command/results

All commands below ran locally after the final relevant code edits. Backend source and tests compiled sequentially, with no runtime boot or source edit overlapping them. The owner-only register correction does not change either compiled project.

| Command from repository root | Actual result |
|---|---|
| `node scripts/lms/check-phase4-contract.mjs --complete` | contract verified; 49 Admin served, 0 pending |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | **207/207**, 0 skipped, after owner fix |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass |
| `pnpm --dir apps/lms typecheck` | pass |
| `pnpm --dir apps/lms lint` | pass; zero semantic-style violations |
| `pnpm --dir apps/lms api:check` | pass; no declaration change |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/csrm api:check` | pass; no declaration change |
| `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts` | **13/13**, 1 file |
| `git diff --check` | pass |

Additional catalogue inspection loaded both JSON copies and asserted each exact id/url/Function, Function API membership and Role membership; both passed at the counts above. The canonical inverse comparison is part of the passing checker tests. Local `git log --oneline HEAD..main -- apps/backend` returned no rows; remote freshness was not checked.

Known pre-existing failure reproduced, without a backend boot: from `apps/backend`, `node --test .tmp/tests-dist/tests/*run-boot.unit.test.js` returned **1 pass, 2 fail**. Both failures are `db.query` absent from a boot double in configuration-settings loading, matching the attribution in 21-05/21-08. No LMS service frame is involved. The first attempted selection from the repository root had no glob match; rerunning in the backend directory executed the intended three tests. This additional diagnostic is not counted as a passing check.

Additional isolated diagnostic, from `apps/backend`: `IDAMBOX_SEED_LMS=false node --test --test-name-pattern='production src writes' .tmp/tests-dist/tests/iam-write-discipline.unit.test.js` reproduced **0 pass, 1 fail** at **113,614 ms**. The forbidden-write inventory equality assertion passed; the unchanged 60,000 ms budget assertion failed. This matches 21-09's pre-change committed-source timing comparison and host-load attribution. No write violation was found; no timing budget or production scanner was changed.

Other historical failures are attributed in verification: the PostgreSQL practice-materialisation race (21-03), the unexplained concurrency-file authentication hang (21-12), environment-seeded inventory/grant failures (21-01/08), the write-inventory timing failure (21-09), and the matrix token-expiry fixture defect fixed and host-rerun in 21-21. Database intermittency was not reproduced locally; it remains part of host observation. No full suite ran.

Only register provenance, checker tests and these three planning records changed. Production backend, shared transport, policies, entity-manager wrappers, writers and measured CSRM request paths are unchanged. New CSRM unit/browser/performance tests are not reached by this diff; mandatory CSRM typecheck/API checks passed. Earlier shared-path performance evidence remains E01/E05/E08/E09. No runtime test, browser, socket-binding attempt, inventory regeneration or PostgreSQL run occurred locally.

### Task 3 exact host commands still required

Stop manually started backend/application servers before compiling. Finish source edits, rebuild once, then run selected files serially; do not overlap backend boots, compilers or source edits. Run from the repository root. The following are pending commands, not execution evidence:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-family-admin.integration.test.js .tmp/tests-dist/tests/lms-admin-family.integration.test.js .tmp/tests-dist/tests/lms-admin-people.integration.test.js .tmp/tests-dist/tests/lms-authoring-routes.integration.test.js .tmp/tests-dist/tests/lms-assignments-admin.integration.test.js
node scripts/lms/check-phase4-contract.mjs --complete
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-audit.spec.ts e2e/admin-people-family.spec.ts --project=desktop --project=mobile --reporter=line
```

The served-operations test compares the current live mount to the committed inventory; it must observe all 49 exactly once and no restored legacy routes. No inventory rewrite is expected from an owner metadata correction. If observation proves an actual inventory delta, inspect and attribute it before changing the record. Require both Administrator personas, second campus, restricted exact grants, trusted historical/subjectless/correlated audit, safe release projection, nonrecursive reads, once-only replay, no rollback events, retired-route refusal, retained MODULE author/import/send and math payload positives. Browser gates must cover 320/375/768/1440, both themes, ordinary/200-percent text, keyboard and accessibility.

For disposable PostgreSQL, privately configure `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`; never print credentials or target a normal database. With that required gate configured, run serially:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-admin-family.integration.test.js .tmp/tests-dist/tests/lms-admin-people.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
```

These files retain their own dialect contracts; require each PostgreSQL-only branch actually to run, never count a skip. Earlier lifecycle/import/cleanup genuinely parallel gate results remain historical evidence, not reruns from this narrower selection. If the current host selection reproduces the historical concurrency-file issue, preserve its failure and attribution rather than reporting a clean gate. Configured delivery, actual family conversation and the manual authoring visual smoke are separate operator UAT; there is no recorded executable command that establishes an actual conversation. The deployment-proxy/resource limits cannot be inferred from the existing production download probe.

**Exact stop/resume point:** append actual final Task 3 host results, investigate findings and review this reconciliation. Task 3, plan 21-23 and Phase 21 stay incomplete. Do not start milestone close or the next phase.

## Task 3 host verification (2026-12-12)

Reviewed the Task 3 diff: an explicit `ownerPlan: '21-05'` on `list-sessions` (metadata only; no route, service, descriptor, grant or schema change) and two checker mutation tests. No application or backend source changed since `89336dacb`, whose rebuilt host evidence (Task 2 section above) already covers the 11-file SQLite selection including both authorization matrices, served-operations, endpoints-contract, extensions, audit, family and people files; PostgreSQL audit plus LMS matrix 2025/2025 and family plus people 58/58; and both portal journeys 16/16 per theme. The remaining Task 3 files ran on the host against that same build:

| Check | Result |
|---|---|
| `node scripts/lms/check-phase4-contract.mjs --complete` | contract verified; 49 Admin operations served, none pending |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 207/207 |
| `contract-catalogue`, `lms-domain-seeds`, `lms-authoring-routes`, `lms-assignments-admin` on SQLite | 103 pass, 0 fail, 2 skipped (the two PostgreSQL-only seed cases), 7 min |
| `lms-domain-seeds` on the disposable PostgreSQL gate | 35/35, none skipped |

The browser journeys were not rerun for Task 3: no page, route, service or fixture changed after their post-retirement pass. **Task 3 accepted; plan 21-23 complete.** Phase 21 verification (`21-VERIFICATION.md`) carries three operator UAT items that no automated run can close: configured delivery to a real inbox, an actual family conversation for ENR-07's communication clause, and the hand-driven authoring editor and math smoke.
