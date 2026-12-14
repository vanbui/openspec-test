---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "16"
workstream: lms
status: complete
local_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
remaining_tasks: []
host_verification: complete
updated: 2026-12-10
next: "plan 21-17"
task_2_status: complete
task_3_status: local-complete-host-pending
---

# 21-16 execution record

Current scope: Tasks 1 and 2 are host-verified and committed (`75f9ac17f`, `b3ddead3b`), as supplied by the operator. Task 3 is implemented and locally checked; **Task 3 host verification remains pending**. Its dated section below supersedes historical handoffs. No commit or plan/phase completion is claimed.

Historical Task 1 scope: starting tree was clean. No commit, branch change, dependency change, backend production source change, contract change, generated declaration change or existing schema change. No phase/requirement completion or plan-progress increment. All backend changes here are confined to the test journey helper. No Strapi boot, socket probe or browser run was attempted locally.

## Task 1 files and behavior

New feature files under `apps/lms/src/features/admin/placement/`:

- `schema.ts`: strict web-boundary validation of the approved assignment/test/delivery projections and exact write inputs; the assignment schema is checked against the generated contract type. Approved enrolmentId/testId/page/pageSize list filters, subjectLevelId/page/pageSize picker reads, safe attempt labels and contextual URLs. `testPage` is independent browser picker pagination, never an extra assignment API filter.
- `service.ts`: typed server client only; all six existing operations (list assignments, list tests, assign, send, revoke, complete), exact Function/operation admission, envelopes and target checks. Completion has transport coverage but no action or UI in Task 1. Invalid input refuses before transport. Strict result validation rejects private or unexpected fields, filter/target mismatch, duplicate rows and inconsistent pagination. Conflict codes are read from openapi-fetch's returned `error`; no second error-body read.
- `model.ts`: presentation eligibility and normalized known-self email checks outside JSX; server identity/record enforcement remains authoritative. No self inference from display names. Row controls also recognize other enrolments for the same known learner.
- `page-data.ts`: separate list, enrolment context, capabilities and paginated picker reads. Missing enrolment/test grants leave the assignment list and independent controls available. Session recovery preserves the contextual URL.
- `placement-view.tsx`: safe assignment state in the existing ScrollableTable/shadcn Table, centre-time dates, learner/campus/term context, independent picker/list pagination, Find enrolment, permitted review links, empty/partial/refused/retry states. No token, questions, answers, score or recipient override. A legacy null enrolment never creates a fabricated lifecycle link. Submitted work has no send control; revoked rows have no live controls.
- `assignment-form.tsx`: separate assign/send/revoke confirmations, approved reasons and version source, review-time requestId, focused validation/success/conflict notices, departure guard and shared rate-limit recovery. An unknown outcome freezes the entire reviewed body/draft and retries that same identity; a known conflict requires fresh review. Send cannot implicitly assign or record family contact. Confirmed acknowledgments survive server refresh; selecting another learner creates a distinct form instance.
- `test-data.ts`, `service.test.ts`, `actions.test.ts`, `placement.test.tsx`: exact six-operation envelopes, pagination, strict projection, partial grants/reads, invalid/foreign ids, conflict/error-body handling, replay/unknown requests, self/nonself presentation and service refusal, safe OFFLINE/MODULE exclusion checks, literal simulated-send copy, version selection, separate confirmations, URL/session context and stable acknowledgment coverage.

New route files:

- `apps/lms/src/app/(protected)/admin/placement/(list)/page.tsx`
- `apps/lms/src/app/(protected)/admin/placement/(list)/loading.tsx`
- `apps/lms/src/app/(protected)/admin/placement/error.tsx`

Only `/admin/placement` is created. Its loading boundary is confined to `(list)`; no loading boundary was added above a detail page. Invalid/missing references call notFound; the list loading boundary can stream an invalid filter response, as with the existing Admin list pattern. No new detail document route is claimed.

Updated integration files:

- `apps/lms/src/features/access/route-registry.ts`, `src/components/shell/mobile-navigation.tsx`, `src/lib/auth/return-to.ts`: exact Placement navigation grant, current-route matcher/icon and validated contextual sign-in returns.
- `apps/lms/e2e/route-inventory.ts`, `e2e/route-inventory.test.ts`, `src/lib/testing/student-accessibility.test.ts`: independently named Admin-only classification for the single created page, pointing to `admin-placement.spec.ts`. Existing Student views/states/counts are preserved; no blanket Admin exclusion.
- `apps/lms/playwright.config.ts`: adds the spec to real-backend testMatch and excludes it from stand-in mode now.
- `apps/lms/e2e/admin-placement.spec.ts` (new): both Administrator personas, real approved waitlists at two campuses, candidate pagination and OFFLINE/MODULE absence, admission/foreign-reference refusals, separate assign/send/revoke, labeled stub acknowledgment without clearing pending contact, lost committed-response replay, stale competing assignment, known self plus actual service refusal, missing dependent enrolment grant, Student refusal, safe browser content, keyboard table focus, reduced motion and 200% text. Imports AxeBuilder and calls inventoryGate on the rendered placement route/states; the gate exercises **320/375/768/1440**. Execution remains pending in both themes.
- `apps/lms/e2e/real-backend.ts`, `apps/backend/tests/helpers/lms-journey-runtime.ts`: bounded typed placement fixture/control IPC. Real applicants use transactional createApplicant; ordinary waitlists use the served approval endpoint. Authoring fixtures include 26 eligible entrance tests with real questions, plus excluded OFFLINE/MODULE tests. Self fixtures remain Applicants and prove self refusal before eligibility; no fabricated provisioned self learner. The dependent-grant probe changes only the disposable fixture's existing Role→Function links through Document Service. No production hook, payload or schema was added.

## Contract and decision notes

No unexpected contract change was necessary. The complete-placement service is included solely to test the six existing envelopes; submitted summaries, completion controls, private exam media and operational retirement remain Tasks 2/3.

The send response has only assignmentId and delivery (`sent`, `failed`, `not-configured`). The accepted backend maps stub delivery and an absent provider to `not-configured`; the portal uses the required literal **“Simulated send — no email was delivered.”** for that non-delivery projection. It does not infer actual delivery, expose a link, clear contact tasks, claim the family was told, or claim class placement. A malformed/unknown response is uncertain and cannot create a new automatic send. Configured real delivery and family contact evidence remain distinct; configured-send UAT is not claimed here.

## Local evidence

All final commands below passed. Intermediate compile and semantic-style diagnostics were corrected before these final passes. No integration/browser success is inferred from compilation.

| Command | Final result |
|---|---|
| `pnpm --dir apps/lms exec vitest run src/features/admin/placement/service.test.ts src/features/admin/placement/actions.test.ts src/features/admin/placement/placement.test.tsx e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/access/navigation.test.ts` | **287 passed**, 6 files, no skips: 222 in the five requested files plus 65 navigation regressions |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; zero semantic-style violations |
| `pnpm --dir apps/lms api:check` | passed; approved declarations unchanged |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after the test-only helper extension |
| `pnpm --dir apps/lms exec tsc -p .tmp/placement-e2e-tsconfig.json --pretty false` | passed, including all e2e actors/helpers; not a Next build |
| `git diff --check` | passed |

The extra ignored TypeScript config is reproducible from the repository root:

```sh
mkdir -p apps/lms/.tmp
cat > apps/lms/.tmp/placement-e2e-tsconfig.json <<'JSON'
{"extends":"../tsconfig.json","compilerOptions":{"incremental":false},"include":["../next-env.d.ts","../src/**/*.ts","../src/**/*.tsx","../e2e/**/*.ts","../*.config.ts"],"exclude":["../node_modules","../.next","../.tmp"]}
JSON
pnpm --dir apps/lms exec tsc -p .tmp/placement-e2e-tsconfig.json --pretty false
```

Validation is targeted to the web feature, navigation/session seam, route inventory/accessibility classification and test-only harness. No backend production, shared transport/policy, schema, contract, export/download or measured CSRM path changes. Full LMS/backend/CSRM suites, authorization matrices and performance benchmarks were not run; those production surfaces are unchanged. Backend runtime evidence for the new helper is the real-backend spec below, not its tsc pass.

## Task 1 host continuation — all pending

Stop any manually started web/backend servers first. Keep source edits stopped during compilation and runtime checks. From the repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms build
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts --project=desktop --project=mobile
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts --project=desktop --project=mobile
```

Next build must perform its own e2e typecheck. Both Playwright commands own the real isolated OIDC/Strapi harness and must run without skips or a stand-in. Each inventoryGate scans 320/375/768/1440 with axe, overflow and target-size assertions; both standard browser projects also exercise the job. Record actual results and fix/recheck host failures before Task 2. No standalone Strapi run was required or attempted; any runtime execution in these commands is host-pending. No private capability, credentials or exam message content should enter the summary/log evidence.

No private-image/player, redemption, submitted-result, manual completion, withdrawal-token isolation or ENTRANCE-retirement proof is claimed by Task 1; those are later plan tasks. Actual configured-delivery UAT also remains pending.

Next = "Task 1 host verification; then Task 2".

## Task 1 host verification (2026-12-10)

Host review made two test-only fixes and no application changes:
- `apps/backend/tests/helpers/lms-journey-runtime.ts`: `prepareAdminPlacement` created its "MODULE must stay absent" test with a subject level and no module, which the model guard refuses (`LMS_REQUIRED_RELATION`), so every real-backend case failed during fixture preparation. It now belongs to the journey module and has no subject level, and the helper no longer shadows `module`.
- `apps/lms/e2e/admin-placement.spec.ts`: after "Previous tests" (a client-side navigation) the spec read the first picker option before page 1 had rendered, so it could take the 26th test from page 2. That test is absent from other enrolments' first pages, and the retry step's `selectOption` waited until timeout. The spec now waits for page 1 first.

| Check | Result |
| --- | --- |
| LMS typecheck, lint; CSRM typecheck; `git diff --check` | clean |
| Listed Vitest files plus `e2e/route-inventory.test.ts` and `src/lib/testing/student-accessibility.test.ts` | 222/222 |
| Full LMS Vitest suite (shared navigation, route registry and return-to changed) | 136 files, 2162/2162 |
| Backend tests `tsc` (journey helper) | clean |
| Real-backend `e2e/admin-placement.spec.ts` (`LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1`, journey fixture unset; production build), edbright | 4/4 (7.2 min) |
| Same spec, bproton | 4/4 (7.1 min) |

`inventoryGate` runs axe and the no-overflow check at 320, 375, 768 and 1440 on every registered placement state. No backend source, contract or measured CSRM path changed, so the backend matrices and the CSRM performance spec are not reached.

**Task 1 complete. Next: Task 2 (submitted-result review and explicit manual completion journey; private exam images in the player).**


## Task 2 contract gate — stopped (2026-12-10)

Task 2 is **blocked before implementation**, following the operator instruction: “If the released score summary or any other field the task needs is not in the served contract, stop and record the gap in 21-16-SUMMARY.md instead of inventing a payload.” This stop covers the entire task, including its second paragraph (the private exam-image component). Task 1 remains complete; neither Task 2 nor Task 3 is marked complete.

### Concrete missing served shape

- `docs/references/specification.json`, `LmsAdminPlacementAssignment`: the closed object (`additionalProperties: false`) exposes documentId, enrolmentId, student, test, purpose, assignedAt, sentAt, sendCount, revokedAt, attempt and updatedAt. `attempt` is only the enum NONE/IN_PROGRESS/SUBMITTED. There is no released score/maxScore summary or release indicator. `LmsAdminPortalListPlacementAssignmentsResponse` uses this exact schema.
- `apps/lms/src/lib/api/generated/schema.d.ts`, `LmsAdminPlacementAssignment`, and `apps/lms/src/features/admin/placement/schema.ts`, `assignmentSchema`, agree with that closed projection. No declaration or schema was changed.
- Read-only runtime inspection confirms this is a served-data gap: `apps/backend/src/lms/admin/placement/reads.ts`, `placementAssignmentDto`, selects only `attemptStatus` from the attempt and returns the same assignment projection, without score fields.
- `LmsAdminEnrolmentDetail.placement` is also closed and contains only assignmentId/attemptStatus. The token-only `LmsExamSubmitResponse` returns only attemptStatus/submittedAt. Neither supplies the missing Admin review summary.
- The learner online-test result response includes answers and analysis; it is not a dedicated Admin released-only placement projection. The class/academic-period-scoped Admin results export does not supply a row-bound placement review read. No answer-bearing response, inferred total, provisional score, fabricated release flag or class association is substituted.
- `docs/contract-gaps/lms-phase-21-admin-operations.md` §6 permits only existing released score/maxScore in a submitted summary, but that prose permission does not add fields to the served closed schema. Resumption needs an approved and served Admin placement released-summary shape with defined release/unavailable semantics and row binding, followed by synchronized typed declarations. That backend/contract work is outside this run's authorization.

The existing completion operation is available: `lms/admin-complete-placement` takes assignmentId, required reason, expectedUpdatedAt and requestId under enrolmentId, requires SUBMITTED on the current assignment, and returns the lead to WAITLIST. It does not place the learner or grant class access. Once the missing summary is served, Task 2 must retain explicit human completion and links to the existing enrolment/class decision controls.

Plan 21-15's token-only image operation is present (`lms/get-exam-file`, GET `/api/v1/lms/exam/files/{fileId}`, x-lms-exam-token header only, PNG/JPEG/GIF/WebP, no-store). It is not the blocking gap. No image implementation was started after the task-wide stop condition was found.

### Files, commands and results

Only this SUMMARY was changed. No application/test/helper files, backend source, contract, generated declarations or schemas were changed; no commit was made. Read-only inspection used `sed`/`rg` on the plan, both summaries, placement schemas/service, contract, generated declarations and backend placement read/completion seams, plus Python JSON inspection of the relevant contract operations/schemas. Result: the required released summary is absent from both contract and runtime projection.

`git diff --check`: passed. The requested Vitest, LMS typecheck/lint/api:check and CSRM typecheck were not run: execution stopped before any implementation change. `completion.test.tsx` and `exam-image.test.tsx` have not been created. Backend tests tsc was not reached because no helper changed. No test/build/runtime success is claimed for Task 2.

### Task 2 host continuation — pending, after contract resolution and implementation

Keep source edits stopped during compilation/runtime checks. From the repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/lms build
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
```

All Task 2 real-backend browser journeys and any Strapi run remain host-pending. The commands above describe future verification, not evidence of implemented coverage: the new submitted-review/completion/private-image journey has not been added. Require both themes, all four inventory widths, axe/keyboard/zoom, browser/network/DTO release safety, real token/image rendering and expiry/revoke/withdrawal isolation with another-row positive control. Actual configured-send UAT remains **pending**; a simulated send or stub acknowledgment cannot satisfy it.

Next = "Task 2 host verification; then Task 3". Prerequisite: resolve and serve the released-summary contract gap, then implement and locally verify all of Task 2 before that host verification. Do not begin Task 3.


## Placement result amendment (approved record)

Operator approval: `docs/contract-gaps/lms-phase-21-placement-result.md` as written, committed in `2aba7ce27`. This section supersedes the earlier pending contract gate for this amendment. Implemented locally on 2026-12-10; **no commit**. Task 2 web work and Task 3 remain unstarted; plan/phase completion is not claimed.

Files and behavior:

- `docs/references/specification.json`: only `LmsAdminPlacementAssignment` gains the required, nullable `result`. Its fragment matches the approved record exactly, including the null-first union, closed object, integer 0–100 score, integer enum `[100]` maxScore and date-time submittedAt. No operation, grant or other contract change.
- `apps/lms/src/lib/api/generated/schema.d.ts` and `apps/csrm/src/lib/api/generated/schema.d.ts`: repository generators add only the seven lines for that property in each file. Compared against HEAD after stripping exactly those lines; both remaining files are byte-identical to HEAD. Removing only the result property and required entry makes the specification equal HEAD as parsed JSON.
- `apps/backend/src/lms/attempts/result-score.ts`: extracted the existing family rounding rule unchanged. `src/lms/family/reads.ts` consumes the same rule; family release behavior is unchanged.
- `apps/backend/src/lms/admin/placement/reads.ts`: reads only attemptStatus, score and submittedAt from the attempt matched by the assignment's own studentTestKey. Serves null for missing, in-progress, unscored/non-finite or undated attempts. A scored submission serves the rounded score on the existing 0–100 scale, maxScore 100 and an ISO submittedAt; a true zero remains zero. Revocation preserves a submission made before revocation and cannot release a later submission. All callers of the shared DTO (list, assign and revoke) receive result. The send acknowledgment retains its approved assignmentId/delivery shape; completion retains its enrolment action shape. Neither uses the assignment DTO, and no other envelope changes.
- `apps/backend/src/lms/http/schemas.ts` and `scripts/lms/phase21-contract.mjs`: the pinned runtime/checker projection gains exactly the same approved property. Operation and retirement counts are unchanged: 49 registered Admin rows, 43 served and 6 pending.
- `apps/lms/src/features/admin/placement/schema.ts`: required nullable strict result validation. `test-data.ts` supplies result: null. `service.test.ts` accepts the approved result and refuses a missing result, private extras, fractional/out-of-range scores, wrong maxScore and invalid dates. No UI, completion action, player or media implementation was added.
- `apps/backend/tests/lms-admin-placement.integration.test.ts`: dual-engine coverage for NONE, IN_PROGRESS with a stored provisional score, SUBMITTED with a null score, missing submittedAt, a true zero, rounding 72.5 to 73, two assignments for one learner with different results, revoked-after-submission preservation, revoked-before-submission null and a corrupt submission dated after revocation. Checks both the DTO and filtered list. Stored fixture score/status changes use strapi.db.connection with metadata column names, including the existing status-only fixture.
- `apps/backend/tests/helpers/lms-placement-response.ts`: recursive private-field scan plus actual private-value checks (clear capability, hash and attempt documentId in the placement cases). `lms-authorization-matrix.integration.test.ts` scans every successful placement-row response, requires result on assignment envelopes and pins the closed result keys. `helpers/lms-endpoint-runtime.ts` prepares scored submitted attempts for revoke and completion through metadata-named SQL columns; the revoke response must retain score 73, and attempt documentIds join the matrix's private values. The CSRM matrix is unchanged.
- `tests/helpers/lms-admin-exam-fixture.ts` is unchanged: its snapshot still selects relation documentIds only.

Local commands and results (from the repository root):

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed, including final matrix fixture edits |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 201/201 passed, no skips |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed; register loaded, served inventory explicitly not verified |
| `pnpm --dir apps/lms api:check` | initially identified stale declarations and named api:generate; passed after generation |
| `pnpm --dir apps/lms api:generate` | passed; seven additive result lines only |
| `pnpm --dir apps/csrm api:check` | api:generate succeeded with the same seven additive lines; exits 1 because git diff compares with the committed tree, as expected before commit |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms exec vitest run src/features/admin/placement/service.test.ts src/features/admin/placement/actions.test.ts src/features/admin/placement/placement.test.tsx` | 53/53 passed, 3 files |
| `pnpm --dir apps/csrm typecheck` | passed |
| `git diff --check` | passed |

The first contract-test run found the backend runtime schema pin still missing the property (190 passed, 11 failed). After adding the exact approved fragment there, the final run above passed all 201. The first tests compile found Object.hasOwn outside the configured library target; replaced with Object.prototype.hasOwnProperty.call and recompiled successfully. No integration success is inferred from these local checks.

Host-pending checks — **none run locally**. Stop manually started servers and keep source edits stopped during compilation and runtime checks. From the repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js
```

Review served-operations regeneration for unchanged routes, grants and served/pending counts; do not hand-edit inventory or run the all-49 --complete gate. The working tree is intentionally uncommitted. The HEAD-pinned lms-transport-contract unit test and CSRM api:check require the operator's later commit to compare against the amended tree. After that commit, rerun exactly:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-transport-contract.unit.test.js
pnpm --dir apps/csrm api:check
pnpm --dir apps/lms api:check
```

For the disposable PostgreSQL gate, privately configure IAM_PG_GATE_DB, IAM_PG_GATE_USER, IAM_PG_GATE_PASSWORD and the matching LMS_PG_GATE_DISPOSABLE_DATABASE using the existing host procedure. Never print those values or use a normal database. Run:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js
```

The PostgreSQL cases must pass without skips. Served regeneration, SQLite integration, authorization matrices, family-read regression, served/contract tests and PostgreSQL remain pending, along with the two commit-dependent checks above. No Task 2 UI/browser verification is claimed.

Next = "placement-result host verification; then Task 2".

## Placement result amendment host verification (2026-12-10)

The operator approved `docs/contract-gaps/lms-phase-21-placement-result.md` as written (`2aba7ce27`). The specification adds exactly the record's nullable `result` property to `LmsAdminPlacementAssignment`, and both generated declarations add only that property. The family read's rounding moved unchanged into `src/lms/attempts/result-score.ts`, so the placement and family reads share one rule.

Host review made one test-only fix: the PostgreSQL run failed because `setAttempt` wrote `submittedAt` as a raw ISO string through the knex connection. A PostgreSQL `timestamp` column drops the `Z`, so the value read back shifted by the host offset. Strapi's own writes pass `Date` values and round-trip correctly. The fixture now writes `Date` values for datetime attributes.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Checker tests | 201/201 |
| LMS `api:check`, LMS and CSRM typecheck, `git diff --check` | clean; CSRM `api:check` passes after commit |
| Placement Vitest | 53/53 |
| Served inventory regenerated | operation set unchanged (only `generatedAt` differed; file left as committed) |
| SQLite: `lms-admin-placement` 35 (3 PostgreSQL-only skips), `lms-family-endpoints` 9 (shared rounding), `lms-endpoints-contract` 96, `contract-catalogue` 61, `served-operations` 15 | pass |
| `lms-authorization-matrix` 1865/1865; CSRM `authorization-matrix` 289/289 | pass |
| Disposable PostgreSQL gate: `lms-admin-placement` 70/70, no skips | pass; container removed |

**Amendment complete. Next: Task 2.**


## Task 2 — implemented locally, host verification pending (2026-12-10)

Both Task 2 paragraphs are implemented against the served result and private-image contracts. No commit was made. No changes to `apps/backend/src`, contract, generated declarations or schemas. No ENTRANCE retirement or Task 3 work.

### Task 2 files and behavior

- `apps/lms/src/features/admin/placement/placement-view.tsx`, `model.ts`, `page-data.ts`: show only the assignment's nullable approved result: `Score: n / 100` (including true zero), `Not submitted` for NONE/IN_PROGRESS, `No score` for a submitted null result. No answer-bearing read, provisional fields, inferred totals or score-based action. Completion needs its independent capability, the matching current assignment, SUBMITTED and PLACEMENT enrolment context. The existing enrolment detail link leads to the separately authorised class decision controls.
- `apps/lms/src/features/admin/placement/completion-form.tsx`, `assignment-form.tsx`, `actions.ts`: reuse the reviewed-write confirmation and identity-preserving retry for `lms/admin-complete-placement`. Send assignmentId, required trimmed reason, **enrolment** expectedUpdatedAt and requestId under enrolmentId. The confirmation explains WAITLIST, no placement and no class access. Preserve stale/self refusal handling and the draft; refresh only acknowledged state. Keep the completion acknowledgment mounted after the refreshed lifecycle becomes WAITLIST. Give the reason an explicit accessible label so inline errors do not change its name.
- `apps/lms/src/features/admin/placement/completion.test.tsx`, `placement.test.tsx`, `actions.test.ts`: released/null/zero copy, current association and independent grant, reason, separate confirmation, exact enrolment version and request shape, unknown identical retry, stale/self refusals, safe links and action revalidation. Existing `service.test.ts` continues to cover strict projections and consumed openapi-fetch error bodies; no schema/service payload change.
- `apps/lms/src/features/exam/exam-service.ts`, `actions.ts`, `player-content.tsx`, `exam-player.tsx`: add only the typed GET `/v1/lms/exam/files/{fileId}` to the token-only service allowlist. A bound server action holds the token. Transport forwards only x-lms-exam-token and the existing validated client address, strips bearer/cookie/development identity, and uses no-store/omit/error redirect settings. No frontend HTTP facade or public file grant. Player expiry removes the image component; submission and terminal refusal remove it through the existing shared player lifetime.
- `apps/lms/src/features/exam/exam-image-data.ts`, `exam-image.tsx`, `exam-service.test.ts`, `exam-image.test.tsx`, `exam-player.test.tsx`: validate PNG/JPEG/GIF/WebP and positive size at most 26,214,400 bytes. Bound streamed bytes before the generated client's arrayBuffer allocation, including missing/false content length. Validate again before Blob allocation. Render only revocable Blob URLs with accessible alt and literal organiser error copy. Cancel logical ownership of late action results, revoke on expiry/decode failure/page departure/unmount, and revalidate every 30 seconds without overlapping reads; a refused/revoked read clears the displayed bytes and blocks required media. No token enters an image URL. Tests cover valid transport, private error sanitization, malformed ids, MIME/length/stream limits, late results, loaded and pending expiry, revocation, page departure and unmount.
- `apps/backend/tests/helpers/lms-journey-runtime.ts` (**test-only**), `apps/lms/e2e/real-backend.ts`: extend the existing real harness with privately stored valid PNGs on entrance-test options, an extra approved applicant as the isolation positive control, a test-only stub mailer capture of the **real composed token**, and process-only capability lookup/expiry. The expiry fixture writes a Date through the metadata-named datetime column, never an ISO string through knex. Applicants still enter via createApplicant inside a transaction. ENTRANCE fixtures have a subject level/no module; MODULE fixtures have one module/no subject level. The MODULE exam-link regression now carries a private option image too. No HTTP fixture-control endpoint or production change.
- `apps/lms/e2e/admin-placement.spec.ts`, `exam-link.spec.ts`: new real-backend journey for both Admin personas, two campuses, simulated-labelled send, real redemption/private Blob image, submit, safe result review, manual completion back to WAITLIST, then the existing explicit human class decision. Refuse premature completion and self completion. Separate withdrawal/expiry/revoke rows assert session and image refusal, with a live other-row positive control; a displayed image must disappear after revocation. The MODULE exam-link spec asserts decoded private image bytes too. Wait for URL and page-specific picker/options before reading choices. Capability journeys disable trace/screenshot/video capture. These specs are implemented/typechecked, **not runtime-verified locally**.
- `apps/lms/e2e/route-inventory.ts`, `route-inventory.test.ts`: map the existing exam route to the placement journey as well; no new page. Existing placement route states/classification, all Student matrix entries and counts remain intact. Existing testMatch already includes all three reached specs, and inventoryGate already scans 320/375/768/1440, so neither config nor gate needed a change.

### Local commands and final results

From repository root:

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/placement/completion.test.tsx src/features/admin/placement/actions.test.ts src/features/admin/placement/placement.test.tsx src/features/admin/placement/service.test.ts src/features/exam/exam-service.test.ts src/features/exam/exam-player.test.tsx src/features/exam/exam-image.test.tsx e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --pretty false
pnpm --dir apps/csrm typecheck
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
git diff --check
```

Final targeted Vitest: **9 files, 274/274 passed**. All listed type, lint, API and whitespace checks passed. The extra e2e TypeScript command uses Next's actual build configuration; production `next build` still must do its own check on the host. Initial local runs exposed incomplete action mocks and the reason's error-dependent accessible name; fixed and rerun successfully. Backend tests tsc proves compilation only, not Strapi execution.

No shared transport/policy/bootstrap/production writer, contract or CSRM feature changed. CSRM typecheck passes; CSRM unit/E2E/performance and backend authorization matrices are not reached by this web/test-helper-only diff. No full-suite, production build, socket, Strapi, PostgreSQL or browser success is inferred from the local checks.

### Task 2 host continuation — all pending

Stop manually started servers; keep source edits stopped during compilation/runtime checks. From repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-media.integration.test.js
pnpm --dir apps/lms build
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
```

All these Strapi/runtime/browser checks remain host-pending. Both theme commands own the isolated real OIDC/Strapi harness and build the corresponding production theme. Require no skips or stand-in, all four inventory widths, axe/no overflow, keyboard and zoom, safe browser/network/DTO projections, decoded private images, live image removal after revocation, and row-bound expiry/withdrawal with the positive control. Fix/recheck host failures before retiring legacy entry points.

**Actual configured-send UAT remains pending.** On the host, use the actual approved configured mail provider and an authorised recipient to verify real receipt and the issued-link/image journey. The harness deliberately reports `Simulated send — no email was delivered.` Its stub capture/acknowledgment is not configured-send evidence and cannot close that UAT.

Next = "Task 2 host verification; then Task 3".

## Task 2 host verification (2026-12-10)

Host review made one test-only fix. `admin-placement.spec.ts` set `test.use({ trace: 'off', screenshot: 'off', video: 'off' })` inside a describe group, and Playwright refuses to collect such a file because the option forces a new worker. The option is now file-level: no test in this spec writes a trace, screenshot or video, so a real issued exam capability cannot reach an artifact.

Review of the image path: the token-only service fetches `lms/get-exam-file` on the server, bounds it (MIME allowlist, 25 MiB cap, declared length must match) and returns bytes to the player. The player makes a revocable Blob URL, so the token never appears in an image URL. The token reaches the server action the same way the existing start, save and submit actions receive it.

| Check | Result |
| --- | --- |
| Full LMS Vitest suite | 2202/2202 |
| LMS typecheck, lint; backend tests `tsc` | clean |
| Real-backend `admin-placement.spec.ts`, `exam-link.spec.ts`, `private-media.spec.ts`, edbright (desktop and mobile) | 12/12 (19.0 min) |
| Same specs, bproton | 12/12 (18.8 min) |

The journey covers both Administrator personas: issue, labelled simulated delivery, redeeming the real token, private images rendered from bytes, submit, the released score shown, human completion back to WAITLIST, and explicit placement through the existing enrolment control. It also covers token expiry, revocation and withdrawal on a separate assignment. **Pending UAT:** a send through an actually configured mail provider has not been performed. The stub acknowledgment is not evidence of it.

**Task 2 complete. Next: Task 3 (retire ENTRANCE entry points and enforce MODULE-only server routes).**

## Task 3 — ENTRANCE retirement and MODULE-only residual (2026-12-10)

Pre-retirement prerequisite: the operator identifies Tasks 1/2 as host-verified at `75f9ac17f` and `b3ddead3b`. The Task 2 host appendix records real-backend `admin-placement.spec.ts`, `exam-link.spec.ts` and `private-media.spec.ts`: 12/12 in each theme, including both Administrator personas, actual issued capabilities/private images, manual completion and explicit class decision. That existing evidence authorizes retirement; it is not a new run here. Actual configured-provider delivery UAT remains pending.

Initial tree was clean. Shared-backend reconciliation `git log --oneline HEAD..main -- apps/backend` returned no outstanding backend commits. Work stayed on the existing checkout. No commit, dependency, OpenAPI contract, generated declaration or content-type schema change. No socket-binding check was attempted; no backend boot ran while source was edited.

### Task 3 files and behavior

- Removed `apps/backend/src/admin/lms/test-assignments/page.tsx`, its menu from `src/admin/app.tsx` and its export from `src/admin/lms/pages.tsx`. No learner Content Manager injection survives; the register checks both menu/export and injection tokens. `src/admin/lms/authoring/page.tsx` removes Entrance/subject-level selectors, preserving MODULE editing and DOCX import. Math custom fields and offline-import menu stay registered.
- `src/lms/admin/exam-links.ts`, `extensions.ts`: retire shared `admin::lms.exam-link.send`; register/advertise only the already-approved residual `admin::lms.module-exam-link.send`. Retain MODULE `admin::lms.test-assignment.manage`. There remain six live actions from the historical ten-slot inventory, with one approved replacement, not an additional legacy slot. Send uses the dedicated action; revoke retains manage. Both handlers independently recheck LMS, authenticated session, exact action and MODULE assignment before invoking the existing guarded service.
- `src/lms/admin/assignments/routes.ts`, `service.ts`: residual list/create live at `/lms/module-test-assignments`; send/revoke at `/lms/module-test-assignments/:assignmentId/{exam-link,revoke}`. All four old `/lms/test-assignments` routes are absent. `boundary.ts` explicitly returns 404 for old paths on/off, before the admin SPA fallback, draining unread bodies. Residual routes remain LMS-gated. Test-specific list/create refuse ENTRANCE first; student-list rows and total use the same relational MODULE predicate before offset/limit. Candidate reads use only the class roster, never approved-enrolment fallback.
- `src/lms/exam/token-service.ts`: the locked numeric Strapi-admin caller branch accepts only MODULE, null purpose and no enrolment. Both send and revoke reject ENTRANCE before token expiry/creation, delivery bookkeeping, revoke data or mail. Portal caller admission and token redemption/media remain separate and unchanged. `src/admin/lms/test-assignments/state.ts` retains reusable state only, points to residual paths and refuses actions on cached ENTRANCE rows.
- `src/lms/authoring/service.ts`: MODULE filtering before list pagination/count; no entrance target picker. Exact load/stats/update/reset/delete/confirm refuse ENTRANCE before definition locks or writes; explicit entrance create refuses before transaction work. Import parsing/validation stays available to MODULE authoring; shared pure target/model terminology remains unchanged.
- `src/lms/admin/boundary.ts`: Content Manager test/assignment/question/passage lists and relation selectors add the MODULE predicate before pagination/counters; exact non-MODULE targets refuse. `src/lms/model/module-admin.ts` (new), wired in `src/lms/register.ts`, guards Strapi-admin requests below Document Service: raw create/update/delete, all bulk variants, and relation-manager attach/update/delete including inverse child/assignment relations. Both stored and proposed targets are checked. Ordinary internal fixtures and `/api/v1/lms/admin` workflows keep their existing admission/capability guards; other application requests short-circuit without an LMS query.
- `tests/lms-admin-ui.unit.test.ts`, `lms-assignments-admin-state.unit.test.ts`, `lms-exam-token.unit.test.ts`: deleted UI/injection checks, retained author/import/math controls, cached-row refusal, raw/bulk/inverse guard negatives with zero persistence calls and MODULE positives, Content Manager pre-page predicates, retired-path on/off refusal before fallback, and locked-service purpose admission.
- `tests/lms-assignments-admin.integration.test.ts`: real authenticated former-permission route negatives, MODULE residual positives, old-send-only refusal, ENTRANCE list/create/send/revoke negatives, module-only student counts/pages and exact authoring operations. Snapshots compare assignments, tokens, test rows and event counts. `lms-admin-extensions.integration.test.ts`: exact six-action replacement and real Content Manager/raw/bulk/inverse refusal proof with retained MODULE authoring. `lms-admin-placement.integration.test.ts`: explicit reciprocal MODULE DTO/list/send/revoke refusals with unchanged assignment/tokens, alongside existing create refusal.
- `tests/lms-exam-links.integration.test.ts`: residual grant/path expectations and genuine MODULE fixtures (module, no subject level), preserving capability lifecycle, media, scheduling and submitted-send coverage. `tests/helpers/lms-exam-runtime.ts`: ENTRANCE redemption fixtures now create/issue through the admitted placement fixture; MODULE remains on its residual caller. `lms-authoring-routes.integration.test.ts` moves the parser-limit control to the retained residual path; `lms-endpoints-contract.integration.test.ts` expects only the four replacement admin paths. These integration changes compile but have not run here.
- `scripts/lms/phase21-contract.mjs`: fourth `PHASE21_RETIREMENTS` row (21-16), old shared action, four paths, deleted page and forbidden UI tokens; `phase21-register.test.mjs` independently restores each retired surface and requires checker refusal in register/strict modes. Existing served status remains 43/49; no future operation was activated. Existing generic mutation controls remain independent of the retiring operations.
- `apps/lms/e2e/route-inventory.ts`, `route-inventory.test.ts`: add the existing placement read-only state and assert it. `/admin/placement` remains the one named Admin-only page, covered by the already-host-verified real-backend spec. All Student routes/states/counts remain unchanged. No new page, blanket exclusion, harness control, testMatch, accessibility-classification or portal component change was needed; the existing spec already calls inventoryGate on unavailable/dependent-grant states and scans 320/375/768/1440.

The deliberate served snapshot is unchanged: `docs/references/served-operations.json` contains neither old nor residual Strapi-admin assignment paths, just as in the 21-14 precedent. Regeneration/strict served verification is host-pending; no timestamp-only edit or fabricated served inventory is made.

### Task 3 local commands and results

From repository root, all final checks below passed. Source/tests were compiled after edits; compiled unit tests bind no socket.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 202/202 passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed; **operation register loaded; served inventory not verified** |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-assignments-admin-state.unit.test.js .tmp/tests-dist/tests/lms-exam-token.unit.test.js` | 23/23 passed, no skips |
| `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts` | 171/171 passed, 2 files |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed, 0 semantic-style violations |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed, declarations unchanged |
| `git diff --check` | passed |

The register explicitly leaves six operations pending: preview-import, get-import-preview, commit-import, export-roster, export-gradebook and export-results. Neither `--complete` nor phase/plan completion is claimed. Local checks caught a bulk update without a where clause and a boundary attribute-index type; corrected before the final checks. No integration, admin-build, browser, PostgreSQL or served-regeneration success is inferred from local compilation/unit results.

### Task 3 host verification — pending

Stop all manually started web/backend servers and compilers. Do not edit source during the following builds/boots. Run serially from repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend build
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-assignments-admin-state.unit.test.js .tmp/tests-dist/tests/lms-assignments-admin.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-admin-placement.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authoring-routes.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-media.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
```

Inspect the regenerated inventory; preserve every other workstream row. Require the admin production build green with no retired page/menu/injection. Verify authentic former permissions yield 404/405 on all four old routes for ENTRANCE and MODULE ids with unchanged data; the live `/lms/features` mount and retained MODULE routes are positive controls. Check MODULE selectors/counts before paging, exact operations, raw/bulk/inverse paths, old grant refusal, reciprocal portal refusal, LMS-off gates and retained authoring/import/math. Authorization matrices remain required because registration, grants, routes and request-scoped entity-manager guards changed.

The shared entity-manager wrapper is reached by all model writes, with an immediate path refusal for CSRM; no CSRM policy, grant, query, transport, schema or feature changed. As a conservative shared-writer regression, leave the existing CSRM performance spec host-pending with the unchanged Phase 8 budget:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

Risk-table-specific implementation and its measured path are unchanged; `risk-table-performance.spec.ts` is not reached. Production export/download proof belongs to 21-22 and is not reached.

Disposable PostgreSQL proof for the reached dual-dialect capability/placement/redemption suites remains host-pending. Configure the existing `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE` for a disposable database only; never print credentials. Preserve/attribute historical Phase 20 intermittency rather than inferring success from SQLite:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js
```

Finally rerun the actual portal proof after the retirement rebuild, with journey fixture unset, both themes, both projects and all four inventoryGate widths. These commands own isolated actual Strapi/OIDC harnesses; no stand-in or skipped run satisfies the gate:

```sh
pnpm --dir apps/lms build
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-placement.spec.ts e2e/exam-link.spec.ts e2e/private-media.spec.ts --project=desktop --project=mobile
```

Require both personas/campuses, missing grants/direct URLs, issue/simulated delivery/real redemption/private images/submit/manual completion/class decision, row-bound withdrawal/revoke/expiry with positive controls, safe browser/network projections, axe/no overflow at 320/375/768/1440, keyboard/focus, reduced motion and zoom. Actual configured-mail delivery UAT is still distinct and pending. Fix/recheck host failures before advancing.

**Next = "Task 3 host verification; then plan 21-17".**

## Task 3 host verification (2026-12-10)

Host review made two test-only fixes and no source changes:
- `tests/lms-authoring-routes.integration.test.ts`: the shared fixture still authored an ENTRANCE test, and Strapi-admin authoring now answers "Test not found." for anything but MODULE, with modules as its only targets. The fixture now authors a MODULE test on its own module, and its target check expects that module and `subjectLevels: []`. The separate MODULE import/math case is unchanged.
- `tests/helpers/lms-exam-runtime.ts`, `lms-admin-exam-fixture.ts`, `lms-exam-redemption.integration.test.ts`: ENTRANCE issuance now goes through the placement fixture, which holds a lifecycle fixture for the whole runtime. The withdrawal case created a second lifecycle fixture, which collided on its fixed reference keys (`LMS_DUPLICATE_KEY`). The runtime now exposes its one lifecycle fixture (`runtime.lifecycle()`), and the case shares it.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Admin panel production build (`pnpm --dir apps/backend build`) | green; retired page, menu and injections absent |
| Checker 202/202; `check-phase4-contract.mjs --register` | pass |
| LMS `api:check`, CSRM typecheck, `git diff --check`; route-inventory and student-accessibility Vitest 171/171 | clean |
| Units: `lms-admin-ui` 9, `lms-assignments-admin-state` 2, `lms-exam-token` 12 | pass |
| SQLite: `lms-admin-extensions` 7, `lms-assignments-admin` 13, `lms-authoring-routes` 11, `lms-admin-placement` 35 (3 PostgreSQL-only skips), `lms-exam-links` 16 (3), `lms-exam-redemption` 10 (2), `lms-exam-media` 9 (1), `lms-exam-link-mail` 2, `lms-domain-boot` 14 (1), `lms-domain-seeds` 18 (2), `lms-endpoints-contract` 96, `served-operations` 15 | pass |
| `lms-authorization-matrix` 1865/1865; CSRM `authorization-matrix` 289/289 | pass |
| Served inventory regenerated | operation set unchanged (only `generatedAt` differed; file left as committed) |
| Disposable PostgreSQL gate, no skips: `lms-exam-redemption` 20, `lms-exam-links` 31, `lms-admin-placement` 70, `lms-assignments-admin` 13, `lms-exam-media` 19 | pass; container removed |
| Real-backend `admin-placement`, `exam-link`, `private-media` specs, edbright / bproton | 12/12 (18.9 min) / 12/12 (18.8 min) |

The CSRM performance spec is not reached. The new Strapi-admin MODULE guard subscribes only to LMS online-test models, and acts only on Content Manager and `/lms` admin requests. The register change is LMS-only, and no shared request middleware or grant query changed.

**Plan 21-16 complete. Next: plan 21-17.**
