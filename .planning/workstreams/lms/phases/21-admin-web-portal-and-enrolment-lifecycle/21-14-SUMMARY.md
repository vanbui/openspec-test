---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: 14
workstream: lms
status: in-progress
completed_tasks: [1, 2]
current_task: 3
next_task: "Task 3 host verification (rebuild, admin-timetable.spec.ts both themes, retired-route refusals, retained MODULE authoring, listed backend tests, served-operations regeneration), then plan 21-15"
---

# Plan 21-14 — Task 3 retirement; host verification pending

Tasks 1 and 2 are complete and committed (`1b52d8fca`, `2a5419675`). Task 3 retirement implementation and local validation are complete, with evidence below and required post-retirement host verification pending. No commit is authorized or made in this continuation. Historical local/host-pending statements below describe their original task checkpoints; the dated host appendices supersede them.

The operator reports the approved parts 1 and 2 amendment in `docs/contract-gaps/lms-phase-21-admin-session-version.md` implemented, host-verified and committed as `d75c738a2`. This supersedes the prior summary's pending-amendment decision and class-dates-only preview recommendation. This continuation consumes the approved Admin-only session `updatedAt` and academic-period reference dates. It makes no additional contract change. `git log --oneline HEAD..main -- apps/backend` reports no shared-backend divergence.

## Task 1 files and behavior

- `apps/lms/src/features/admin/timetable/schema.ts`: closed schemas for week/range and all four operations; real Monday/ISO dates, maximum 42-day read span, document ids, request UUIDs, reviewed versions, reason 1–500, change note 1–200, duration 1–480, campus with room or HTTPS online location. Exact per-operation capabilities; no Tutor read or roll-window authorization reuse.
- `service.ts`: dedicated typed Admin sessions GET and generate/cancel/move/make_up POST operations through the existing server transport. Validates response envelopes and Admin-only session versions. Binds reviewed session snapshots to their own version and preserves caller request/version on replay. Refuses malformed results, distinguishes uncertain outcomes, reads consumed conflict envelopes, and checks each operation's capability independently.
- `actions.ts`: validated server actions for the four writes, class detail review, and refreshed session review. Refresh uses the actual session identity and a bounded 42-day window around its last reviewed day; a missing/moved-outside-window target never unlocks a guessed version. Revalidates only on validated saved truth. Class generation versions come from the approved class detail read.
- `form-model.ts`: input construction, operation copy, fields and eligibility outside JSX. Sydney wall-time conversion ignores device timezone and handles the DST offset; nonexistent or ambiguous wall times are rejected for fresh review. Local proposed dates use own class dates with period-reference fallback, no dates when neither range is known, maximum 200, and duplicate marking from loaded dated sessions. Preview is advisory and does not claim a complete cross-period duplicate scan.
- `session-form.tsx`: separate generation, cancellation, move and make-up dialogs using existing shadcn/Radix primitives, semantic tokens, wrapping controls and bounded vertical scrolling. Exact operation descriptions, exits, success and stale copy; separate class-visible note and administrative history reason hints. Move shows Before/After, make-up shows source context, dates/times explicitly name Australia/Sydney. Unknown outcomes retain and lock the draft and exact parsed body/requestId; retry resends that body. Stale results retain the draft, reload the actual target for review, and require another confirmation. No optimistic saved state; created/skipped counts come only from validated responses. Existing dialog focus trapping/restoration is reused; notices receive focus after validation/save. No animation is introduced. A stable client confirmation owner retains the reviewed snapshot and success acknowledgement when a refreshed row becomes cancelled or moves outside the visible week; this removal case has a regression test.
- `page-data.tsx`, `timetable-view.tsx`: server-rendered dated Sydney week, safe independent Class/Campus/period reference failures, paged class-choice reads, context-preserving week/filter links and day tables. Only individually granted operations render. Cancelled rows retain notes and offer only make-up among these session changes. Missing class-detail/reference grants never become implicit timetable grants.
- `apps/lms/src/app/(protected)/admin/timetable/{page,error}.tsx`: only `/admin/timetable` exists. Invalid URLs and missing targets retain document 404s. No ancestor `loading.tsx` was added: it would stream a 200 before dependent record validation. Generation class-detail loading disables the dependent form while the read is pending.
- `schema.test.ts`, `form-model.test.ts`, `service.test.ts`, `actions.test.ts`, `session-form.test.tsx`, `timetable.test.tsx`: validation bounds and malformed ids, body/envelope/path/version source, exact capability separation, date/DST/travelling-device behavior, preview own/period/no range and duplicates/cap, zero/one/many response counts, unknown identical replay, stale refreshed-version review with draft retention, missing references, field errors and focus, and cancelled-row eligibility.
- Existing read-slice integration remains in `apps/lms/src/features/access/route-registry.ts`, `src/components/shell/mobile-navigation.tsx`, `src/lib/auth/return-to.ts`, `e2e/route-inventory{,.test}.ts`, `src/lib/testing/student-accessibility.test.ts` and `playwright.config.ts`: exact Admin route classification, retained Student matrix, safe return context, and actual real-backend spec selection.
- `apps/lms/e2e/admin-timetable.spec.ts`: both Admin personas, both-campus reads, filters/weeks/empty/invalid/refused routes; actual duplicate and successful generation, move, cancel, and make-up journeys. Includes concurrent real-service change causing stale confirmation, refreshed review, and lost browser acknowledgement after a real write followed by identical retry. Dialogs and saved/recovery states call `inventoryGate` at 320/375/768/1440; keyboard containment and reduced motion are included. Imports/uses AxeBuilder. These are compiled acceptance assertions, not claimed runtime passes.
- `apps/lms/e2e/real-backend.ts`, `apps/backend/tests/helpers/lms-journey-runtime.ts`: typed fixture IPC creates dedicated dated periods/classes and generates guarded sessions through admitted real HTTP services, then validates and returns ids from the approved session read. No direct session/attendance writes, early documentId assumptions, or manual SQLite timestamp conversion. Strapi owns session ids and ISO version projection.

## Local command evidence

Final commands ran from the repository root; no socket-binding run was attempted.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/admin/timetable e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/components/shell/public-frame.test.tsx` | 11 files, 309 tests passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; TypeScript and semantic-style checker, 0 violations |
| `pnpm --dir apps/lms api:check` | passed; declarations match specification |
| `pnpm --dir apps/lms exec tsc -p .tmp/21-14-e2e-tsconfig.json --pretty false` | passed; ignored temporary config extends strict LMS config and includes all e2e sources, src and config files |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed; includes changed journey runtime helper |
| `pnpm --dir apps/csrm typecheck` | passed, including Next route generation |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed register load; explicitly **served inventory not verified**; no served-operation/retirement delta |
| `git diff --check` | passed |

During implementation, tests caught a new admission dependency that needed mocking and accessible field labels that accidentally included hints. Both were corrected. Typecheck caught Testing Library-only unsupported options; those were removed. The semantic checker caught a feature-owned live region; it now uses the existing LiveMessage primitive. The table grouping's shared DTO type intentionally omits Admin versions, so confirmations receive the original validated Admin row, preserving session.updatedAt.

No shared production transport, policy, grants, identity writers, bootstrap, content type, contract or CSRM application path changed. CSRM web unit/E2E/performance and risk-table performance are not reached by this LMS frontend plus test-fixture change. This is not a new claim about the amendment's host evidence. No full suite, production build, browser, axe, SQLite/Strapi HTTP runtime or PostgreSQL result is claimed here.

## Host-pending checks

Stop other backend boots/compilers first, then refresh runtime/test output serially:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts
```

Keep `LMS_E2E_JOURNEY_FIXTURE` unset. Each inventoryGate scans all four widths. Verify keyboard focus/restoration, no horizontal overflow, axe, long text and reduced motion on the real dialogs. Confirm generated and duplicate counts, family-visible notes, versions after each change, stale reviewed target refresh, and lost-acknowledgement replay without duplicate mutation/history. The extended fixture's service behavior, SQLite execution and the response-loss browser interception remain unexecuted here. Any reached disposable PostgreSQL concurrency gate must run on the host; no production database should be used. The task reaches no new route/policy/served operation or retirement; legacy generator/session registrations remain intact. Production download/export proof is not reached.

Historical Task 1 handoff: the host reviews and commits separately. The following host appendix resolves the Task 1 pending evidence; it does not verify the subsequent Task 2 diff.

## Host verification (2026-12-09)

Host verification superseded the pending checks above. It found three defects, all in test or labelling code, and fixed them:

- `lms-journey-runtime.ts` set the academic period `name`, which the server derives from year, type and sequence ("YYYY Term N"). The create was refused with `LMS_FORGED_KEY`. The fixture now sends only `year: 2099, periodType: "TERM", sequence: 7`, and the spec expects "Academic period: 2099 Term 7". The real-backend run forks the compiled helper in `apps/backend/.tmp/tests-dist`, so recompile the tests after any helper edit.
- `session-form.tsx`: the generation Class select was labelled by a wrapping `<label>` whose text included every option. Playwright's exact `getByLabel('Class')` never matched it. It now uses a labelled span and `aria-labelledby`, like the other dialog fields.
- `admin-timetable.spec.ts`: the lost-acknowledgement interceptor called `page.unroute` from inside its own handler. Playwright then settled the route, and the handler's `abort` failed with "Route is already handled". A one-shot flag now aborts only the first server-action POST, and the route is removed after the unknown-outcome checks.

| Check | Result |
| --- | --- |
| Real-backend `admin-timetable.spec.ts`, bproton (final code) | 8/8 passed (desktop and mobile projects; `inventoryGate` at 320/375/768/1440, axe, keyboard containment, reduced motion) |
| Real-backend `admin-timetable.spec.ts`, edbright | 8/8 passed on final code (generation journeys 4/4, remaining 4/4) |
| LMS Vitest (full) | 131 files, 2080 tests passed |
| LMS typecheck, lint (semantic styles 0 violations) | clean |

**Task 1 handoff at that time: Task 2 (roll correction page)**


## Task 2 — reasoned whole-roll correction (local implementation complete)

Only Task 2 was executed in this continuation. Required host acceptance is pending; Task 3, operational registration retirement and phase completion remain untouched. No commits were made. The pre-implementation shared-backend divergence check found no backend commits outstanding from the integration source; no history was rewritten.

### Files and behavior

- `apps/lms/src/features/admin/timetable/schema.ts`, `service.ts`, `actions.ts`: closed correction input using Phase 19 entry rules, 1–200 unique learners, required reason (1–500), request UUID and nullable **Roll.updatedAt**. Dedicated typed Admin GET/PUT roll operations with independently checked read/correction capabilities, envelope/target/duplicate response validation and validated server actions. A saved response requires an actual non-null returned Roll version; missing/malformed/lost acknowledgements remain unknown. Conflict codes include `ROLL_CHANGED`, `ROLL_CLOSED`, replay conflict and `SELF_ADMINISTRATION_REFUSED` (including a 403 carrying that code). Only saved server truth revalidates the roll page. No Tutor endpoint, Tutor-window admission, session version or fabricated initial timestamp is used.
- `roll-model.ts`: constructs all permitted entries outside JSX, requires every permitted learner to be marked, applies status/reason/note rules, lists changed learners and before/after values, excludes known own attendance, and rebases changed drafts against a freshly read roll. Added learners remain subject to complete-roll validation; removed learners cannot be resubmitted. An empty or cancelled roll cannot produce a correction draft.
- `roll-form.tsx`: Phase 19 Present/Late/Absent/Excused radio groups; absence reason only for Absent/Excused; optional staff/Tutor note capped at 200; separate correction reason and exact explanatory hint. Mark-everyone changes only permitted unmarked learners. Review dialog lists changed learners, before/after statuses and staff notes, and the administrative reason. Known own controls are disabled with the specified handoff explanation, and own entries are omitted from the permitted whole-roll body, as the served operation accepts. A server self refusal never shows saved attendance. Cancelled, no-member, own-only, over-limit and missing-write-grant states offer no save. No date/window restriction is inferred from `rollOpen`.
- Unknown outcome locks the draft and retains the exact validated body/requestId. Retry resends it unchanged. Stale outcomes lock saving, keep the visible draft, reload the actual Admin roll and require a new review of refreshed before/after values before generating a new request. Failed reload keeps the draft and retry available. Reload is also reachable on the page after closing a stale confirmation to keep editing; a regression exercises that path. Saved state adopts the returned roll, never local optimistic marks. Field-summary/notice focus, dialog containment/restoration and unsaved-departure protection reuse existing primitives; no animation is added. Selects/text inputs use spans plus `aria-labelledby`; there are no wrapping select labels.
- `roll-page-data.tsx`, `apps/lms/src/app/(protected)/admin/timetable/sessions/[sessionId]/roll/page.tsx`: server-rendered class, subject, dated Sydney session/time/location/status, class-visible change facts and roll save facts. Invalid/missing sessions retain document 404s; no `loading.tsx` was added. Known self identity is resolved only by an exact admitted People email match against the authenticated session, never guessed from a display name. If that separate capability/read is unavailable, identity stays unknown and the server self guard remains authoritative. The page links back to its dated class timetable; staff notes are never serialized into family/export URLs or projections.
- `page-data.tsx`, `timetable-view.tsx`: scheduled rows link to Correct roll only when both exact roll-read and correction grants are present; cancelled rows have no correction link. Existing filter selects now also use spans without wrapping labels. `apps/lms/src/features/access/route-registry.ts` recognizes only the implemented nested roll shape as part of Admin timetable. `src/lib/auth/return-to.ts` admits the exact valid roll path for sign-in recovery, rejecting extra query/hash/segments.
- `roll-form.test.tsx`, `roll-page.test.tsx`, `roll-fixture.test-data.ts`, extended `service.test.ts`, `actions.test.ts`, `timetable.test.tsx`: initial null and subsequent roll versions distinct from session versions, typed paths/envelopes, exact capabilities, empty/duplicate/illegal absence reason/note/reason inputs, completeness, cancelled/no-member rolls, Admin correction outside the Tutor window, both personas' self refusal, unknown identical retry, concurrent stale correction/reload/new confirmation, saved server truth, keyboard/notice focus, known-self identity, document 404s and safe sign-in return paths.
- `apps/lms/e2e/route-inventory{,.test}.ts`, `src/lib/testing/student-accessibility.test.ts`: registered exactly the created roll page beside the existing timetable page, with an exact Admin-only classification pointing to `admin-timetable.spec.ts`. No blanket Admin exclusion; all existing Student views/states and all 158 matrix cells remain.
- `apps/lms/e2e/admin-timetable.spec.ts`: extended the existing real-backend spec for both Admin personas. Covers actual roll links/reads, initial null/out-of-Tutor-window state, concurrent real-service correction and stale reload, retained note/reason, refreshed before/after review, lost server-action acknowledgement and identical retry (including unchanged server version after replay), direct self refusals, empty second-campus roll, cancelled roll, malformed/missing ids and ordinary-actor deep-link/API refusals. Calls `inventoryGate` on the page and material confirmation/recovery/read-only/refused states, covering 320/375/768/1440, axe, keyboard and reduced motion. The interception uses a one-shot flag; `unroute` occurs only after `abort` and the unknown-outcome assertions. Existing Playwright real-backend test selection already includes this spec, so config did not change.
- `apps/lms/e2e/real-backend.ts`, `apps/backend/tests/helpers/lms-journey-runtime.ts`: the existing dated-period/two-class/generated-session fixture now approves a synthetic learner into the first class through the admitted HTTP approval service; the second roster stays empty. Returns sanitized Admin person ids for server self-refusal negatives. Does not set academic period name, create sessions/attendance directly, assume beforeCreate documentId, or write raw database timestamps.

### Task 2 local command evidence

Commands run from the repository root. No socket-binding run was attempted.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/admin/timetable e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts` | 12 files, 336 tests passed |
| `pnpm --dir apps/lms exec vitest run src/features/admin/timetable/roll-form.test.tsx` | 11 tests passed; repeated after final handler extraction and stale-dialog recovery check |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; semantic styles 0 violations |
| `pnpm --dir apps/lms api:check` | passed; declarations match the unchanged specification |
| `pnpm --dir apps/lms exec tsc -p .tmp/21-14-e2e-tsconfig.json --pretty false` | passed; strict temporary config includes e2e sources as required by Next build |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed; journey helper compiled |
| `pnpm --dir apps/csrm typecheck` | passed, including route generation |
| `node scripts/lms/check-phase4-contract.mjs --register` | operation register loaded; explicitly **served inventory not verified**; no operation/retirement delta |
| `git diff --check` | passed |

Tests initially exposed jsdom's missing ResizeObserver for Radix radio controls; the roll-form test now installs the same test-only stub as the Phase 19 tests. A new navigation test also caught the nested roll path falling back to the dashboard after sign-in; the exact validated return path was added and the regression passes. No dependency was added.

The diff reaches LMS frontend code and the test-only journey fixture. Production backend src, shared transport/policy/grants/bootstrap, contracts, generated declarations and CSRM application code are unchanged. CSRM unit/E2E/performance and risk-table performance paths are not reached. No full suite, production build/download, backend runtime/HTTP, SQLite execution, PostgreSQL concurrency, browser or axe runtime pass is claimed for Task 2. Existing historical Phase 19/20 host-only or prior gate failures are not relabelled as passes.

### Task 2 host-pending verification

Stop other backend boots/compilers, then rebuild the runtime and test helper serially before browser execution:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts
```

Keep `LMS_E2E_JOURNEY_FIXTURE` unset. Both Admin personas must pass the extended real-backend spec in both themes, including each inventoryGate width, real approval/session/roll writes, initial null and later exact Roll versions, stale retained-draft review, response-loss replay without another mutation, self refusal, cancellation, empty roster, focus/restoration, long names, axe and no overflow. Inspect long notes/reasons, keyboard-only controls and text/browser zoom on the host. The helper's admitted HTTP approval, SQLite timestamp projection, real server-action interception, and all new browser assertions remain unexecuted locally. Any reached disposable PostgreSQL gate also remains host-pending; no production database is used. Production export/download verification is not reached by this JSON correction slice. Do not retire registrations or start Task 3 before Task 2 host acceptance.

## Task 2 host verification (2026-12-09)

The backend tests were recompiled for the changed journey helper before the runs. No defects were found.

| Check | Result |
| --- | --- |
| Real-backend `admin-timetable.spec.ts`, bproton (full, final code) | 12/12 passed |
| Real-backend `admin-timetable.spec.ts`, edbright (final code) | 12/12 passed (whole-roll journeys 4/4, other tests 8/8) |
| LMS Vitest (full) | 133 files, 2109 tests passed |
| LMS lint (semantic styles 0 violations), `api:check`, backend tests compile | clean |

**Next: Task 3 (real timetable journeys, then retire old operational registrations)**


## Task 3 — operational timetable retirement

### Before evidence (existing host run, not a new run)

On 2026-12-09, before retirement, the host ran the real-backend `admin-timetable.spec.ts` at commit `2a5419675`: **12/12 passed in edbright and 12/12 passed in bproton**. That evidence covers generate, cancel, move, make-up, whole-roll correction, both Admin personas, second campus and restricted grants. It is the pre-retirement prerequisite supplied by the operator; this continuation did not repeat or newly produce it.

Shared-backend reconciliation: `git log --oneline HEAD..main -- apps/backend` returned no outstanding backend commits. Initial working tree was clean. No contract, generated declarations, content-type schemas or dependencies change. `served-operations.json` is left for host regeneration. No phase completion is claimed.

### Files and behavior

- Removed `apps/backend/src/admin/lms/timetable/{page.tsx,session-panel.tsx,state.ts}` and the Timetable export in `src/admin/lms/pages.tsx`; `src/admin/app.tsx` removes the LMS timetable menu, SessionPanel component and Content Manager injection. Math fields and the other menu registrations remain.
- Removed `apps/backend/src/lms/timetable/admin.ts`, both action registrations, four direct routes, feature advertisement in `src/lms/admin/extensions.ts`, and both startup calls/imports in `src/index.ts`.
- Extracted planning/location/locked persistence into `src/lms/timetable/writes.ts`, consumed by `src/lms/admin/timetable/{service,roll}.ts`, `src/lms/timetable/roll.ts` (retained Tutor locking) and `src/bootstrap/seed-lms-uat2-term.ts`. Writers require admitted IdamBox Admin mutation context; the old Strapi-admin adapter and audit branch are gone. Served `/api/v1/lms/admin` routes, class session reads, model guards and MODULE authoring remain.
- Updated `apps/backend/tests/lms-timetable-admin.integration.test.ts` for absent action registry and authenticated former-permission direct-route 404/405 checks with LMS on/off, unchanged session/attendance/audit evidence, and retained session-version proof. Boot/setup runs within try/finally. `lms-admin-extensions.integration.test.ts` retains six exact named actions, refuses retired-only feature grants, and retains MODULE/scalar authoring positives. `lms-admin-ui.unit.test.ts` checks retirement and retained UI/route sources. `lms-admin-timetable.integration.test.ts` imports moved helpers and removes obsolete legacy-adapter positives; served-operation coverage stays. `lms-endpoints-contract.integration.test.ts` removes only the four retired direct route expectations; other workstreams' assertions are unchanged.
- Added the third `PHASE21_RETIREMENTS` entry in `scripts/lms/phase21-contract.mjs` for plan 21-14, both actions, four routes, four deleted files, two startup names and panel/menu/export tokens. `check-phase4-contract.mjs` collects all retirement source files, including UI token source keys. `phase21-register.test.mjs` restores each surface independently and expects refusal in register and strict modes without depending on a pending operation.
- Both timetable pages were already in `apps/lms/e2e/route-inventory.ts`; added only missing confirmation/stale/unknown/saved/read-only state names and assertions in `route-inventory.test.ts`. Existing `inventoryGate` already scans 320/375/768/1440, so no gate/spec/config/fixture change is needed. All existing Student inventory entries remain unchanged.

### Task 3 local command evidence

All commands below ran locally without binding sockets. Backend source compilation first caught a remaining Tutor roll import of the retired file; it was corrected to `writes.ts`. Test compilation then caught an obsolete planner variable; that consumer now loads `writes.ts`. Final source and test compilation passed after those corrections. No runtime pass is inferred from compilation.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed |
| `node --test scripts/lms/phase21-register.test.mjs` | 11/11 passed, including all retirement restoration mutations |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142/142 passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed; **operation register loaded; served inventory not verified**; 37 Phase 21 operations served, 12 pending |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-uat2-term.unit.test.js .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js` | 9/9 socket-free unit tests passed |
| `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts` | 2 files, 169/169 tests passed |
| `pnpm --dir apps/lms typecheck` | passed; e2e types remain included/valid |
| `pnpm --dir apps/lms lint` | passed; semantic styles 0 violations |
| `pnpm --dir apps/lms api:check` | passed; generated declarations match the unchanged specification |
| `pnpm --dir apps/csrm typecheck` | passed |
| `git diff --check` | passed |

Pending register operations remain: `lms/admin-list-placement-tests`, `lms/admin-list-placement-assignments`, `lms/admin-assign-placement`, `lms/admin-send-exam-link`, `lms/admin-revoke-placement`, `lms/admin-complete-placement`, `lms/admin-preview-import`, `lms/admin-get-import-preview`, `lms/admin-commit-import`, `lms/admin-export-roster`, `lms/admin-export-gradebook`, `lms/admin-export-results`. This is not a complete/all-49 gate.

Touched backend integration fixtures now generate guarded sessions through admitted services, including the retained Content Manager class-freeze/MODULE control and session-change tests; no direct session/attendance fixture creation was added. Academic period names remain server-derived, document ids are consumed after admitted writes return, and stored timestamps use `new Date(stored.updatedAt)` for epoch-ms compatibility. These fixture paths require host execution.

CSRM verification scope: startup loses only the two LMS timetable registrations, and the LMS seed import points to the moved unchanged date planner. Shared authentication, FunctionAPI policies, grants, transport, identity/bootstrap behavior for CSRM, writers, risk tables and measured CSRM routes remain unchanged. CSRM typecheck passed; CSRM unit/browser/performance paths are not reached by this removal. The standing CSRM authorization matrix remains host-pending because backend registrations change.

### Task 3 host-pending checks (after retirement)

The **Strapi integration tests, Playwright, served-operations regeneration and PostgreSQL gate remain host-pending**. No after-retirement HTTP, browser, SQLite integration or PostgreSQL acceptance result is claimed. `completed_tasks` remains `[1, 2]`, `current_task` remains `3` until these pass.

Stop other backend runs/compilers. Rebuild the backend/Strapi admin with the host's normal build, then recompile tests serially (never boot while editing/compiling). Required backend checks:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

The timetable retirement tests must show registry absence and **404/405 for each of the four direct POST routes**, using a genuine authenticated platform admin holding both former stored permissions, with unchanged sessions/attendance/audit evidence and LMS-off controls. Retained Content Manager class scalar reads/writes and MODULE creation must still pass, as must retained math/authoring/import/assignment/history registrations. Repeat the actual portal journeys after rebuild:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts e2e/timetable.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-timetable.spec.ts e2e/timetable.spec.ts
```

Keep `LMS_E2E_JOURNEY_FIXTURE` unset. Both personas/campuses and restricted grants must retain actual-service proof for generation, cancellation, movement, make-up and whole-roll correction, stale/unknown replay, exact versions, self refusals, long text, keyboard/focus restoration, reduced motion, zoom and axe/no-overflow at 320/375/768/1440. Retained Tutor timetable/roll behavior is reached by the moved locking-helper import and is included explicitly.

Regenerate the served inventory on the host, inspect the retirement delta and preserve every other workstream's rows:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
```

Require the existing disposable PostgreSQL gate configuration (`IAM_PG_GATE_DB/USER/PASSWORD`, matching `LMS_PG_GATE_DISPOSABLE_DATABASE`), never a normal database, and no PG skips:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
```

Watch and attribute the previously recorded PostgreSQL concurrency-file hang/materialise intermittency; it is not reproduced or relabelled as a pass here. Historical failures and host fixes remain in the earlier task/plan appendices. Production export/download proof is not reached by this retirement.

**Next = Task 3 host verification (rebuild, admin-timetable.spec.ts both themes, retired-route refusals, retained MODULE authoring, listed backend tests, served-operations regeneration), then plan 21-15**.

## Task 3 host verification (2026-12-10)

Host review made one source change: it removed an orphaned `lms-phase-19 item 8` comment left in `LMS_ADMIN_ACTIONS`. `writes.ts` is the retired file's domain half moved unchanged, except that the Strapi-admin actor branch is gone, so `requireAdminRequestMutation` now always runs (fail closed). Locking, planning and persistence are byte-identical.

Order: the pre-retirement portal evidence is the 2026-12-09 real-backend run at `2a5419675` (12/12 in each theme). Then the backend was rebuilt and the portal rerun after the retirement edits.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests), CSRM `typecheck` | clean |
| Strapi admin panel production build (`pnpm --dir apps/backend build`), no Timetable page or session panel | passed (46 s) |
| `authorization-matrix.integration` (CSRM matrix, unchanged) | 289/289 |
| `lms-authorization-matrix.integration` | 1725/1725 |
| `lms-timetable-admin.integration`: four retired POST routes give 404/405 to a real authenticated super-admin session holding both former stored permissions, LMS on and off, with no session, attendance or event change; neither action is registered or advertised by `/lms/features` (200 on the same mount, so the 404s are not vacuous) | 4/4 |
| `lms-admin-extensions.integration`: six retained actions, Content Manager class scalar authoring and MODULE creation still admitted | 6/6 |
| `lms-admin-ui.unit` | 5/5 |
| `lms-admin-timetable.integration` / `lms-admin-roll.integration` | 18/18 / 12/12 |
| `lms-timetable-model.integration` / `lms-timetable-endpoints.integration` (Tutor path through the moved lock helper) | 32/32 / 11/11 |
| `lms-uat2-term.unit` (seed import moved) | 3/3 (one earlier failure was `STORAGE_READ_FAILED` from a test-only `IDAMBOX_PRIVATE_STORAGE` override in the shell; 3/3 without it) |
| `lms-domain-boot.integration` / `lms-domain-seeds.integration` | 14/14 / 18/18 |
| `lms-endpoints-contract.integration` | 96/96 |
| `served-operations.integration` (`IDAMBOX_SEED_LMS=false`) | 15/15; regeneration differs only in `generatedAt` (the retired routes were Strapi-admin routes, not in the inventory), so the committed file is kept |
| Checker: `phase21-register.test.mjs` 11/11; `check-phase4-contract.mjs --register` | pass; register loaded |
| Real-backend `admin-timetable.spec.ts` after retirement, edbright | 12/12 (16.7 min) |
| Real-backend `admin-timetable.spec.ts` after retirement, bproton | 12/12 (16.2 min) |
| LMS `route-inventory.test.ts` + `student-accessibility.test.ts`, typecheck, lint (0 semantic-style violations), `api:check`, `git diff --check` | 169/169, clean |

Not run, with reasons: the PostgreSQL gate (no locking, transaction or persistence code changed; the only behavioural change is the removed Strapi-admin actor branch); `e2e/timetable.spec.ts` (fixture mode only, so it doesn't run the backend helper move; the Tutor backend files above cover it); CSRM unit, E2E and performance specs (no shared transport, policy, grant, bootstrap or writer path changed; the CSRM matrix is unchanged and green).

**Plan 21-14 complete. Next: plan 21-15.**
