---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "17"
workstream: lms
status: complete
local_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
remaining_tasks: []
host_verification: pending
updated: 2026-12-10
next: "plan 21-18"
task_1_status: complete-host-verified
task_2_status: complete-host-verified
task_3_status: implemented-local-pass-host-pending
---

# 21-17 execution record

Authorized scope: Task 1, then Task 2, sequentially, without commits. Task 3 (preview persistence and import routes) is excluded. No operation may be served, dependency added, or OpenAPI contract, generated declaration or content-type schema changed.

Starting tree was clean. `git log --oneline HEAD..main -- apps/backend` returned no outstanding backend commits. The operator supplies plans 21-01 through 21-16 as complete, ending at `5f15aa2e9`. Execution is inline; no subagents, backend boot or socket probe were used.

## Task 1 — blocked before implementation

Reviewed the plan, approved operations record §7, Phase 21 research/UI specification, existing CSV dependency seam and existing single/family enrolment and class/Tutor validation services. No implementation or test file was created or changed. The only changed file is this SUMMARY.

### Undecided rule requiring an operator decision

`docs/contract-gaps/lms-phase-21-admin-operations.md` §7 permits “quoted cells/newlines under standard CSV escaping” and prohibits control characters “apart from quoted newline in allowed text”, but does not identify the columns that are allowed text for newline purposes. Neither the research nor UI specification supplies that column list. The existing domain string bounds do not decide the import-specific allowance.

Task 1 explicitly requires both refusal of control characters and acceptance tests for quoted newlines. Choosing an allowlist (for example, only CLASSES.description versus other free-text columns such as names, daySchool or classDayTime) would create a rule not decided in §7. Rejecting all embedded newlines would also remove the stated exception. Per the operator's instruction, stop rather than invent either behavior.

Required decision: record in §7 the exact columns, by kind, that allow quoted embedded newlines, including whether the exception accepts LF, CRLF and/or standalone CR. No proposed default is implemented. Resume Task 1 after that decision; finish its parser, templates, guide, tests and SUMMARY entry before starting Task 2.

### Task 1 commands and results

| Command/check | Result |
| --- | --- |
| `git status --short` before work | clean |
| `git log --oneline HEAD..main -- apps/backend` | no outstanding backend commits |
| Targeted source/document reads and searches | identified the §7 newline allowance gap above |
| `git diff --check` | passed after writing this SUMMARY |
| Backend source/test TypeScript compilation; compiled parser unit test; checker tests; CSRM/LMS typecheck | not run: no implementation exists; Task 1 stopped at the decision gate |

No test success, task completion or plan/phase completion is claimed. No CSRM measured path or UI is changed; browser/performance checks are not reached by this documentation-only stop.

## Task 2 — not started

Task 1 is incomplete, so Task 2 has no implementation, test changes or results. No mutating service was called. The integration checks below remain host-pending; compilation alone must not be reported as their success.

## Required checks after implementation

Run the local checks per task, finishing Task 1 before beginning Task 2. Commands are from the repository root; parser commands require Task 1's files to exist:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js
node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
node scripts/lms/check-phase4-contract.mjs --register
pnpm --dir apps/csrm typecheck
pnpm --dir apps/lms typecheck
git diff --check
```

### Host-pending integration checks

After Tasks 1–2 are implemented, stop manual backend servers/compilers and finish all source edits before compiling or booting Strapi. Backend source is compiled at boot; run these checks on the host only, serially, without overlapping source edits:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-validation.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
```

These are pending commands, not execution evidence. Preserve the operator's fixture requirements: real APPLICANT records through transactional createApplicant; at most one lifecycleFixture per runtime; Date objects for connection-level datetime writes; ENTRANCE subject level/no module and MODULE module/no subject level; self checks through provisionedUser or normalized stored applicant email for both Admin personas, with another-person positive control.

Immediate resume: resolve the Task 1 newline decision in §7, then implement and locally verify Task 1 before Task 2. Subsequent handoff remains **next = "Tasks 1-2 host verification; then Task 3"**. No commit made.

## Newline decision recorded (2026-12-10)

The operator decided the open §7 point: only CLASSES `description` accepts a quoted embedded newline (LF or CRLF, stored as LF; a lone CR is refused). Every other column is single-line. It is recorded as a dated clarification under the §7 template table in `docs/contract-gaps/lms-phase-21-admin-operations.md`. Task 1 resumes with this rule.

## Task 1 — implemented and locally verified (2026-12-10)

The earlier stop and operator decision above are retained as history. Task 1 now supplies:

- `apps/backend/src/lms/admin/imports/templates.ts`: literal required/optional header vocabulary, bounded constants and normalized diagnostic types.
- `apps/backend/src/lms/admin/imports/parse.ts`: installed csv-parse, byte-before-decode bound, fatal UTF-8, record/cell bounds, strict headers/CSV, complete row numbering, safe static diagnostics, normalization and typed booleans/multi-ids. No logging, persistence or operation registration.
- `apps/backend/tests/lms-admin-import-parse.unit.test.ts`: seven passing pure tests covering all header sets, optional columns, 50/500/501 rows, byte/cell boundaries, encoding/BOM/CRLF/escaping, every column's newline policy, controls/formulas, dates/ids/booleans/enums and name/email normalization.
- `docs/guides/lms-admin-imports.md`: copyable three templates, documentId placeholders, effects and consent evidence requirements.

Choices where §7 is silent: headers may be reordered; empty optional cells are omitted (essential for no-own-email children); multi-id members do not receive extra internal trimming; rowNumber is the 1-based logical data record, independent of physical quoted lines. Character bounds use JavaScript string length, matching the shared domain validators. Numeric-only references are refused even when 24 digits; file-local keys are strings, not database references. Structural, encoding, row/cell/file bound failures refuse the file; field syntax/control/formula failures remain row diagnostics. Optional field-specific bounds are checked with domain validation in Task 2. Quoted description CRLF normalization happens before outer trim; controls are checked before trim.

Commands/results (repository root):

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass after replacing unsupported Object.hasOwn with hasOwnProperty.call |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js` | 7/7 pass, no skips |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | pass |
| `node scripts/lms/check-phase4-contract.mjs --register` | pass; no new served operation |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/lms typecheck` | pass |
| `git diff --check` | pass |

Shared-backend reconciliation: starting tree clean; `git log --oneline HEAD..main -- apps/backend` empty. No backend boot, source/compile overlap, contract/generated/schema change, dependency addition or commit. No web/UI/performance path changed, so browser and performance suites are not reached. Full suites are not run; checks are targeted. Task 1 has no Strapi integration requirement; Task 2's integration list above remains host-pending.

Task 1 local work complete before Task 2 begins. Immediate next task: Task 2, read-only complete-file validation. Final requested handoff remains next = "Tasks 1-2 host verification; then Task 3".

## Task 2 — implemented; local verification passed; host integration pending (2026-12-10)

Task 2 began only after Task 1's implementation, tests, local standing checks and SUMMARY entry were finished. No Task 3 code was started.

Files and behavior:

- `apps/backend/src/lms/admin/imports/validate.ts`: complete-file, read-only Students/families/classes eligibility; copied normalized rows and static safe row/column diagnostics, without changing caller input. Checks references, existing identity/single/family duplicates, whole-file keys/normalized rows, family agreement and 1–6 children, age/year/subject/consent/field bounds, class fields/period dates/HTTPS/duplicates, and every explicit Tutor including self additions. Errors on rows 450/500 remain in the full result. Infrastructure errors propagate instead of being mislabeled as data errors.
- `apps/backend/src/lms/enrolment/pending.ts`: factored the existing normalized-name duplicate predicate; existing public single submission keeps its same email/campus selection and duplicate acknowledgment.
- `apps/backend/src/lms/enrolment/family.ts`: factored pure child/family eligibility and the existing name+DOB duplicate key; existing family writes, skips, error paths and identity/consent behavior are preserved.
- `apps/backend/src/lms/admin/classes/service.ts`: exposes pure ClassInput validation from the existing shared schema, excluding request metadata; no write admission or capability is issued.
- `apps/backend/src/lms/model/class.ts`: factored pure operational scalar/HTTPS/date/period checks used by both existing model writes and import validation. Existing callers retain touched-field behavior, including tolerance of untouched legacy fields.
- `apps/backend/src/lms/admin/people/tutor-role.ts` and `apps/backend/src/lms/model/tutor-authority.ts`: share the existing read-only active/unprotected/unsourced/non-service-person predicate; role administration and explicit assignment retain their previous refusals. Imports reuse read-only `validateOperationalTutors`, including actor checks, never the Tutor/class/lead mutators.
- `apps/backend/tests/lms-admin-import-validation.integration.test.ts`: host-only both-engine tests for the three kinds, complete 50/500 rows, 501 parser refusal, distant duplicate keys/rows and row-450 references, family sizes/agreement/duplicate/age/subject/notice/consent limits, no-own-email child, class rules and both actual Admin personas' self-Tutor refusals with another-person positive controls. Every validation call checks unchanged enrolment/User/Role/Class/family/link/consent/event/preview counts and unchanged input. Applicant fixtures use transactional createApplicant; one lifecycleFixture per runtime; runtime modules load from that host's dist. No connection-level datetime writes or exam fixtures were needed.
- `apps/backend/tests/lms-admin-import-validation.unit.test.ts`: three additional local read-only tests with a host exposing reads only. These check complete-file diagnostics and input immutability, family cardinality/agreement/consents/no-own-email, and shared class/Tutor/self eligibility. These are not substitutes for host integration evidence.
- Review refinements to `apps/backend/src/lms/admin/imports/parse.ts` and `apps/backend/tests/lms-admin-import-parse.unit.test.ts`: an allocation preflight bounds decoded cell size and record width before csv-parse allocates records; csv-parse remains syntax authority. Added an actually parseable, exactly 2 MiB/500-row file, a very wide-record refusal, and refusal of Unicode line/paragraph separators (only LF/CRLF in description are allowed). All parser tests were rerun after these changes.

Choices consistent with §7 and existing validators:

- Privacy notice version is an explicit nonempty recorded version, bounded to 40 characters by the existing family schema. There is no backend registry of accepted versions; the current web form version is not invented as an exclusive historical allowlist. Acceptance evidence remains the operator's required source assertion/confirmation, documented in the guide. Missing version or missing/nonboolean consent is blocking; explicit false is valid.
- `subjectIds` remains optional, as the §7 header table and existing family form/service specify. Zero subjects is allowed; supplied sets must be distinct, valid and at most ten per child/Student. Missing own child email remains undefined in the shared family input, preserving the existing writer's childHasOwnEmail=false and approval refusal; it is never replaced with a guardian identity during validation.
- File duplicate comparison uses the existing normalized learner keys, with email+campus for single leads and DOB+campus for families; family child keys are scoped to familyKey. Class duplicate names trim, collapse inner whitespace and case-fold for comparison only. Storage preserves names. All members of a duplicate/disagreeing group receive errors, including earlier-page members.
- Operational class bounds also require factoring `model/class.ts`, and shared Tutor eligibility also reaches `model/tutor-authority.ts`; neither changes a content-type schema. Class dates retain the model's strict end-after-start and period-day constraints.

Task 2 local commands/results (repository root):

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass on final source |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass on final tests, including new integration file; corrected two test-only heterogeneous-array inference errors on the first test compile |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js .tmp/tests-dist/tests/lms-admin-import-validation.unit.test.js` | 10/10 pass, zero skips, on final source/tests |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 202/202 pass, zero skips; log `/tmp/lms-21-17-task2-checkers.log` (ephemeral) |
| `node scripts/lms/check-phase4-contract.mjs --register` | pass; log `/tmp/lms-21-17-task2-register.log` (ephemeral) |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/lms typecheck` | pass |
| `git diff --check` | pass |

The source/test compiles and pure unit tests were rerun after the final parser/family review refinements. The checker/register and web typechecks passed for this task; those refinements do not change their inspected contract/registration/web surfaces. No frontend, shared global guard, route, policy, grant, generated declaration, content-type schema, contract, dependency, served inventory or datamodel change. No backend boot or socket probe, mutating validation service call, preview persistence or commit. No full suite, browser or performance run: no UI or measured CSRM path is changed.

### Task 2 host continuation — required evidence, not passed

The four exact host commands recorded earlier remain pending: new import validation, family enrolment, Admin classes and IAM ownership. Stop manual backend servers/compilers; finish edits; run the build/refusal/source-and-tests compile commands from the earlier host block first. Run the listed files serially, on the host only, using the same dist instance. Configure the repository's disposable PostgreSQL gate as well as SQLite; a skipped PostgreSQL run is not success.

The extracted shared model/Tutor/single-lead predicates additionally reach the existing domain-class, Admin Tutor-role and public single-enrolment regressions. Full host list, from the repository root:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-validation.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-class.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-public.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
```

Preserve the fixture/self-target lessons in the earlier host block. No known host failure has been reproduced or relabeled as a pass in this run. Task 2's implementation and local checks are complete; its required real-Strapi evidence remains pending, so the plan/phase is not marked complete. Task 3 stays not started. Resume `/gsd-execute-phase 21 --ws lms` with this record and the operator's scope. **next = "Tasks 1-2 host verification; then Task 3"**. No commit made.

## Tasks 1-2 host verification (2026-12-10)

Host review made two test-only fixes and no source changes:
- The family full-file case meant row 449 to repeat `family0/child0`, but it defaulted to `familyKey: "family1"`, so it had no duplicate key. It now names `family0`.
- The period-bound class case set the period's datetime bounds with bare dates. Those are stored at host-local midnight (+11 h) and read back as the previous UTC day. It now writes explicit UTC instants.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Units: `lms-admin-import-parse` 7, `lms-admin-import-validation` 3 | pass |
| SQLite: `lms-admin-import-validation` 8 (1 PostgreSQL-only skip), `lms-admin-classes` 26 (3), `lms-admin-tutor-role` 16 (1), `lms-domain-class` 24 (2), `lms-family-enrolment` 7, `lms-endpoints-enrolment` 32, `lms-endpoints-public` 27 (3), `iam-ownership` 11 | pass |
| `lms-authorization-matrix` 1865/1865; CSRM `authorization-matrix` 289/289 | pass |
| Disposable PostgreSQL gate, no skips: `lms-admin-import-validation` 16, `lms-admin-classes` 44 | pass; container removed |
| Checker and register 202/202; CSRM and LMS typecheck; `git diff --check` | clean |

The validator extractions (class input, Tutor eligibility, pending-lead duplicate) keep existing callers' logic unchanged; their existing files pass. No operation is served, so browser and CSRM performance checks are not reached.

**Tasks 1-2 complete. Next: Task 3.**

## Task 3 — implemented; local verification passed; host verification pending (2026-12-10)

This entry supersedes the earlier Task 3 exclusion/handoff while preserving that history. The operator authorized **only 21-17 Task 3**, using Tasks 1–2 committed in `b23ca596c`, with no commits. Starting tree was clean; `git log --oneline HEAD..main -- apps/backend` had no outstanding shared-backend commits. Execution stayed inline. The existing templates, parser and complete-file validator are unchanged. No contract, generated declaration, content-type schema, datamodel, dependency or lockfile changed.

### Files and behavior

- `apps/backend/src/lms/admin/imports/preview.ts`: exact-operation actor admission, bounded existing parser, canonical normalized SHA-256, existing actor-serialized `runAdminRequest`, complete-file validation inside the mutation transaction, 30-minute READY/INVALID preview, and atomic subjectless `IMPORT_PREVIEWED`. Replay reconstructs the original preview, rechecks owner/status/TTL, and never revalidates into a different preview or appends another event. Audit contains row count/digest and the generated target label; private replay metadata holds the preview id and request digest, never rows, emails or DOBs. Datetime writes use Date objects.
- `apps/backend/src/lms/admin/imports/reads.ts`: owner-qualified database lookup before projection/counting, uniform 404 for missing/malformed/foreign/expired/committed previews, initial first 100 rows and page/pageSize reads over every row. Counts always describe the whole file.
- `apps/backend/src/api/lms-import-preview/routes/admin.ts` and `controllers/admin.ts`: only `admin-preview-import` and `admin-get-import-preview`, following Keycloak → app gate → exact FunctionAPI → record scope → private admitted actor. Closed multipart file plus JSON data grammar, no query/extra metadata, one CSV, stat then bounded 2 MiB+1 read, safe structural-file errors, 201 for successful preview/replay, bodyless GET validation and shared private/no-store responses. No generated core CRUD or commit route.
- `apps/backend/src/middlewares/lms-import-body.ts` and `apps/backend/config/middlewares.ts`: operation-specific installed multipart parser, 2 MiB per-file/aggregate, one file/field and 4 KiB metadata limit, including chunked/refused/disabled requests. Reuses the existing empty-request/restore handoff; existing multipart cleanup removes temporary source files. Other paths keep their parser. No upload-provider persistence or public URL.
- `apps/backend/src/lms/model/import-preview.ts` and `apps/backend/src/lms/register.ts`: one exact-data, one-create, transaction/actor-bound capability issued only inside the audited preview mutation. Document Service remains write-closed; raw/bulk/query/relation mutations cannot borrow the exception. Content Manager reads/counts are refused even for its super-admin; private schema attributes alone do not enforce ownership. Internal service reads remain available.
- `apps/backend/src/lms/scope/predicates.ts`: preview targets must be READY/INVALID with a finite, future expiry as well as the current owner. Only preview rows are affected; commit stays unserved.
- `apps/backend/tests/helpers/lms-admin-admission.ts`: fake target includes actor/status/expiry required by the scope predicate. `helpers/lms-endpoint-runtime.ts`: real multipart preview matrix inputs and owner-specific read fixtures through the admitted service, not a preview bypass.
- `apps/backend/tests/lms-admin-import-preview.integration.test.ts`: host-only dual-engine service and HTTP coverage for all three kinds, 50/500 rows, initial 100 and all five pages, row-450 diagnostics, no domain writes, normalized/concurrent replay, actor/kind/digest conflicts, invalid typed cells, owner/malformed/foreign ids, expiry/status/replay refusal, append rollback/retry, raw Document Service/query/bulk/relation bypasses, true super-admin Content Manager read/write refusals with another-type positive control, strict multipart/duplicate parts/size refusals, disabled app, private no-store and unserved commit/core CRUD.
- `apps/backend/tests/lms-admin-import-preview.unit.test.ts`: local complete-pagination/closed-response/privacy proof and unauthorized lifecycle/relation/capability refusals. Does not boot Strapi or substitute for integration evidence.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`: two exact operation rows for every existing actor category and exact import Function revocation for both Administrator personas. `lms-record-scope.integration.test.ts`: real owner/foreign/TTL/status admission for both personas. The existing CSRM `authorization-matrix.integration.test.ts` is unchanged and remains a required host regression.
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts` and `served-operations.integration.test.ts`: independently pin both routes and keep commit absent. `scripts/lms/phase21-contract.mjs`: activates exactly these two existing rows, 45/49 Admin operations implemented, four still pending. `scripts/lms/phase21-register.test.mjs` and `check-phase4-contract.test.mjs`: updated served counts, exact two-import activation and security mutation coverage.

### Choices within §7 (no contract change)

- Canonical digest uses the complete normalized parser result (kind, ordered rows/values and intrinsic parser diagnostics), with sorted object keys from the existing canonical encoder. It excludes requestId, byte-level BOM/CSV escaping/CRLF differences, timestamps and database-dependent eligibility diagnostics. Intrinsic diagnostics are included so an invalid control/formula input cannot replay a clean normalized lookalike. Kind/content changes under one actor/operation/requestId conflict through the existing `REQUEST_REPLAY_CONFLICT`; different actors have separate request identities. Replay uses the original stored validation result while it remains owned, unexpired and READY/INVALID. Expired/committed replay is uniformly 404.
- `counts.errors` counts ERROR rows, `counts.creates` counts CREATE candidates (family child rows included), and `counts.rows` is the file row count. These are candidates, not domain writes. All per-cell diagnostics remain in their row on every page. Empty pages beyond the last return the global counts and `hasMore:false`.
- The closed response's `values` members are optional but individually constrained. Invalid or diagnostic-bearing cells remain in private normalizedRows and are omitted from public typed values; every diagnostic and rowNumber remains visible. Overlong display keys are capped at the existing 64-character response bound with the original KEY_LENGTH error intact. This avoids changing the response schema or silently repairing source data. Persisted normalizedRows retain full validated rows; diagnostics also store row-number/error pairs.
- Files require a `.csv` filename (case-insensitive), matching existing LMS upload handling; filename and MIME are never digest inputs or stored. Invalid whole-file CSV/encoding/structure is a safe 400; upload size is 413. Existing `IMPORT_FILE_INVALID`/shared validation errors do not include source fragments. Metadata is bounded to 4 KiB, sufficient for the closed requestId/kind object. No new spreadsheet reader or MIME authority is introduced.
- Content Manager is excluded from preview database reads/counts, independently of its permission level. Internal trusted reads are still required for the owner service and audit target resolution. No general identity/Role grant or public read is added.

### Local commands and evidence

Commands from repository root, with final source/test edits complete before final compilation. No Strapi boot, socket probe or database integration ran in this executor.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass on final source |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass on final source/tests |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-preview.unit.test.js .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js .tmp/tests-dist/tests/lms-admin-import-validation.unit.test.js` | 12/12 pass, zero skips |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 203/203 pass, zero skips |
| `node scripts/lms/check-phase4-contract.mjs --register` | pass; 45 Admin rows implemented, commit and three exports pending; inventory explicitly not verified |
| `pnpm --dir apps/lms api:check` | pass; declarations match existing specification |
| `pnpm --dir apps/csrm typecheck` | pass |
| `git diff --check` | pass |

Ephemeral logs: `/tmp/lms-task3-{grading,units,checkers,api,csrm}.log`, `/tmp/lms-task3-register.json`. Early local attempts caught one TypeScript unknown-id narrowing and one test callback signature, stale 43-operation checker counts, and two new unit assertions/projection details; corrected and rerun. These are not host failures. No full suite or LMS UI/browser check ran. There is no new LMS web page or CSRM business/UI change. The new middleware selector and registration are in the shared backend chain, so the CSRM matrix and performance budget remain explicitly host-pending.

### Task 3 host continuation — exact commands; not passed

Stop manual backend servers/compilers; finish all source edits before compiling/booting. Backend src is compiled at boot. Run files serially and use the host's loaded dist modules; never overlap a compile/edit with a running Strapi test. Keep one lifecycleFixture per runtime. Connection-level datetime fixture writes use Date objects or explicit UTC instants. Matrix collection checks must traverse all pages. If adding raw-array http.request fixtures, supply host and content-length explicitly.

Prepare and prove the two routes over real HTTP first:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-model.integration.test.js
```

`docs/references/served-operations.json` is deliberately **unchanged pending HTTP proof**. After the new HTTP proof passes, regenerate on the host and retain only the two new import-preview row transitions (plus the generator timestamp if required); preserve every other row/history. Then run both inventory and endpoints contract checks and strict staged parity:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
node scripts/lms/check-phase4-contract.mjs
```

The strict inventory gate is expected to report the two new served rows as still pending until that refresh; `--register` is intentionally not inventory acceptance. Do not use `--complete`: four approved Admin operations remain pending.

For PostgreSQL, privately configure only the repository's disposable gate: `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, and `LMS_PG_GATE_DISPOSABLE_DATABASE` equal to that disposable `iam_pg_gate*` database. Never print secrets or point at a normal database. Require the gate and run:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js
```

This includes genuinely simultaneous preview requests and append rollback, not just sequential retries. SQLite-only or skipped PostgreSQL output is not gate success. With the normal host CSRM E2E services/credentials configured, the shared middleware path also requires:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

No CSRM risk-table UI/service path changed, so its separate risk-table-performance spec is not selected. No production download probe, configured delivery, cleanup or commit-import is reached. They remain owned by later plans. All host-only checks above remain pending; no Task 3 completion or plan/phase completion is claimed from compilation/pure tests.

**next = "Task 3 host verification; then plan 21-18"**. No commit made.

## Task 3 host verification (2026-12-10)

Host review made one source fix and three test-only fixes:
- `src/middlewares/lms-import-body.ts` (source): Strapi's body middleware maps only formidable `maxFileSize` errors and rethrows the rest. A duplicate or extra multipart part (`maxFields`) therefore answered 500. Parser errors raised before the route is reached now answer a 400 envelope with no-store, or 413 for field and file size limits. They carry no parser detail, and nothing reaches admission or a write. Errors after the route is reached still propagate unchanged.
- `tests/lms-admin-import-preview.integration.test.ts`: with the LMS app disabled, admin routes answer 403, as the enrolment and matrix files already assert. The case now expects 403, not 404. `createMany` is refused by the global bulk guard before the preview guard, so that one call accepts either refusal code; every other bypass still requires `LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN`.
- `tests/lms-authorization-matrix.integration.test.ts`: the two new rows named the scope rule (`admin-import`) as their projection. The ledger and the OpenAPI `x-lms-projection` use `admin-import-preview`, matching how the placement rows record theirs.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Units: `lms-admin-import-preview` 2, `lms-admin-import-parse` 7, `lms-admin-import-validation` 3, `lms-video-upload-body` 6 | pass |
| SQLite: `lms-admin-import-preview` 11 (2 PostgreSQL-only skips), `lms-admin-import-validation` 8 (1), `lms-admin-model` 5 (1), `lms-record-scope` 19 (5), `served-operations` 16, `lms-endpoints-contract` 96, `lms-authoring-routes` 11, `lms-endpoints-public` 27 (3), CSRM `risk-import` 21 | pass |
| `lms-authorization-matrix` 1912/1912 (1865 plus the two import operations); CSRM `authorization-matrix` 289/289 | pass |
| Served inventory regenerated after real HTTP proof | exactly the two new rows (`admin-preview-import`, `admin-get-import-preview`) |
| Disposable PostgreSQL gate, no skips: `lms-admin-import-preview` 22, `lms-record-scope` 38 | pass; container removed |
| Checker and register 203/203; LMS `api:check`; CSRM typecheck; `git diff --check` | clean |

The import body middleware matches only multipart `POST /api/v1/lms/admin/imports/preview`. Every other request passes through, and the CSRM matrix and the multipart risk-import file are unchanged. `admin-commit-import` stays unserved for 21-18. Note for 21-18: the shared `previewId` admission refuses COMMITTED and EXPIRED previews, so the commit replay of a completed request must be answered from the recorded request identity, not by re-reading the preview.

**Plan 21-17 complete. Next: plan 21-18.**
