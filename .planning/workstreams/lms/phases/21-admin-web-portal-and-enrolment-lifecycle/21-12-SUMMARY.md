---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "12"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
task_1_status: complete-host-verified
task_2_status: complete-host-verified
task_3_status: complete-host-verified
host_verification: complete
next_task: "Plan 21-13"
updated: 2026-12-08
---

# 21-12 Task 1 — Class list, Overview and full-page create/edit

Scope: **Task 1 only**. Implementation and the static/Vitest checks below are complete; real-backend browser acceptance is **host-pending**. Tasks 2 and 3 were not started. No commits were made. Plan 21-12 and Phase 21 remain incomplete. Next implementation task = **Task 2**, after host acceptance of Task 1 and authorization to continue.

Starting tree was clean. Plan 21-11's host-verified completion is authoritative; this task consumes its existing list/detail/reference/create/update operations. Read the plan, operations record, relevant research/UI-SPEC, 21-10 People patterns and host corrections, 21-11 evidence and integrated class service/model/contract. `git log --oneline HEAD..main -- apps/backend` had no entries. No remote reconciliation was attempted in this restricted execution. Work ran inline, without delegation. No backend source or backend test/helper, public specification, generated declaration, served-operation inventory, dependency, lockfile, permission or catalogue was changed.

## Implemented

- Added strict Class/Ref/input/query schemas and typed server-only services for list-classes, get-class, get-references, create-class and update-class. Each call checks its exact Function and operation before transport. Transport remains private/no-store through the existing typed Strapi client; reads validate DTOs, detail identity and pagination. References load all bounded server pages and reject malformed/duplicate results. No raw page fetch or frontend facade.
- Create sends only approved ClassInput plus requestId, expects HTTP 201, and validates the confirmed Class. Update sends only changed ClassInput fields plus the reviewed version/requestId, expects HTTP 200, and refuses empty changes. Nested memberships, Tutors, identity, content and arbitrary fields cannot enter the request. Changed-field projection keeps legacy dates/meeting URLs out of unrelated scalar edits. External field bounds, date order and HTTPS are validated; period containment remains server authority.
- Writes distinguish invalid, refused, expired, not-found, rate-limited, conflict and unknown outcomes. Conflict codes come from openapi-fetch's returned `error`, without rereading its consumed response body. An unknown outcome retains the exact body/version/requestId and disables alternate edits until same-request retry or explicit departure. Known conflicts retain readable drafts and require reload/review with explicit discard. Saved notices/cache invalidation occur only after confirmed valid success. Denied/expired write responses remove actionable forms.
- Added the Classes list with q/Campus/Academic period/Subject level filters, 25/50/100 rows, server ordering/counts and pagination. Supplied malformed filter values return the shared 404 rather than silently widening the collection. Independent reference failures keep the list and active filter values available. Detail links and create controls require their exact capabilities.
- Added Class Overview with operational facts, centre-calendar date presentation, Tutor names, Student count and permitted edit control. Class/Tutor text is escaped and meeting links are displayed as text. No membership, identity/content editing, class deletion or Tutor-assignment control.
- Added full-page create/edit forms using installed Input/NativeSelect/Textarea/Button/Alert primitives and semantic tokens. Required references start unselected. Missing references block dependent creation; scalar edits remain available when optional reference reads fail. Error summaries receive focus and link to fields; fields retain accessible labels and associated errors. Draft departure uses Keep editing / Leave without saving. Read failures use StatePanel; rate limits respect Retry-After without automatic requests. Refusals include the approved access copy and sign-out recovery.
- Added Admin classes navigation under the exact list capability with GraduationCap, separate from personally scoped Classes. Active ownership and sign-in return validation admit only the four implemented paths and bounded internal query state. Successful forms offer a detail destination only with its read grant.
- Registered all four routes independently in the Admin route inventory and Student accessibility classification, pointing to `admin-classes.spec.ts`. Existing Student views/states and the **158-cell** matrix remain unchanged. The new real-backend spec is selected only by the actual Strapi Playwright mode and excluded from stand-in jobs. Existing Admin actors are reused; no new actor or fixture-scope change was needed.
- Fixed the reused People departure guard's handling of same-document fragment links: error-summary field links now stay within the draft instead of opening the leave dialog. The class test covers this plus actual internal departure/unload protection; reached People and Family tests pass.

## Files

New feature files under `apps/lms/src/features/admin/classes/`:

- `schema.ts`, `query.ts`, `form-model.ts`
- `service.ts`, `actions.ts`, `page-data.tsx`
- `class-view.tsx`, `class-form.tsx`, `reviewed-write.tsx`, `read-recovery.tsx`
- `service.test.ts`, `actions.test.ts`, `classes.test.tsx`, `test-data.ts`

New routes under `apps/lms/src/app/(protected)/admin/classes/`:

- `(list)/page.tsx`, `(list)/loading.tsx`
- `new/page.tsx`, `[classId]/page.tsx`, `[classId]/edit/page.tsx`
- `error.tsx`

Other changes under `apps/lms/`: `e2e/admin-classes.spec.ts` (new), `e2e/route-inventory.ts`, `e2e/route-inventory.test.ts`, `playwright.config.ts`, `src/features/access/route-registry.ts`, `src/components/shell/mobile-navigation.tsx`, `src/lib/auth/return-to.ts`, `src/lib/testing/student-accessibility.test.ts`, and `src/features/admin/people/reviewed-write.tsx`. This summary is the only planning artifact changed.

## Contract decisions and deviations

1. **Loading placement:** the plan proposes `classes/loading.tsx`; implemented `classes/(list)/loading.tsx` instead, following People and the explicit user instruction. There is no inherited detail loading boundary to turn `notFound()` into a streamed document 200. The browser spec asserts document HTTP 404 for malformed, unknown and incomplete-reference targets, including edit URLs; this is pending host proof.
2. **Reference immutability:** the served Class DTO contains no session/active-enrolment/immutability flag, and Ref contains only documentId/name, without period date bounds. Do not infer locks from Student count or invent a field/read. Strapi checks containment and active-reference changes. On `CLASS_REFERENCES_IMMUTABLE`, the UI shows the literal explanation and the reviewed stored Campus/Subject level/Academic period as read-only facts, retains the draft and requires reload. A reload cannot claim advance knowledge of session-only locks from this contract.
3. **Future links:** Overview is the sole implemented class subpage in Task 1. Roster, Tutor assignment and timetable/export destinations are not published as dead links; Roster and Tutor work remain Task 2, and later job links await their actual implemented pages and exact capabilities. This follows 21-10 Task 1's treatment of future Family/History links.
4. **Harness reuse:** no backend fixture extension was necessary. The spec reuses `prepareAdminEnrolments()` for disposable campuses/period/subject references, creates its operational class test records through real served POST services, and establishes active-reference immutability by approving a real application. It does not patch lifecycle fields or use the campus-less development classes as operational fixtures. Academic-period names remain server-derived; no new period payload or year-level enum was invented.

## Local validation

All commands ran from the repository root. These are static/pure checks, **not HTTP/browser evidence**.

| Command | Final result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; zero semantic-style violations |
| `pnpm --dir apps/lms exec tsc --noEmit -p .tmp/tsconfig.e2e-check.json --pretty false` | passed; same ignored strict src/e2e config used by 21-10 |
| `pnpm --dir apps/lms api:check` | passed; declarations match the local specification |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; **31 served / 18 pending** Phase 21 operations |
| Final selected Vitest run below | **9 files, 344 passed, zero failed** |
| `git diff --check` | passed |

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/classes/service.test.ts src/features/admin/classes/actions.test.ts src/features/admin/classes/classes.test.tsx e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/features/admin/people/people.test.tsx src/features/admin/people/family-history.test.tsx
```

The three class files contribute **54 tests** covering exact payloads/status/capabilities; no nested relations; empty changes; malformed DTOs; foreign/malformed IDs and 403/404 distinction; 201 versus 200; consumed conflict bodies; missing references; HTTPS/ranges; confirmed-only success; same-request create/edit recovery; stale/immutable/replay/self refusal; draft/discard/field-summary focus and departure; rate-limit blocking; route/session refusal; URL and navigation ownership. The remaining six files cover route inventory, Student classification, navigation, auth returns and the reached People/Family departure behavior.

Initial failures were corrected: stable aria-labelledby associations keep nested hint/error text out of control names, and an explicit string header map fixes strict E2E typing for anonymous requests. A nonexistent optional auth test filename in the initial selection matched no file; the final command explicitly runs the existing `src/lib/auth/auth.test.ts`. The final selection above is the reported evidence.

The staged checker leaves these exact operation rows pending (unchanged): `admin-generate-sessions`, `admin-cancel-session`, `admin-move-session`, `admin-book-make-up`, `admin-get-session-roll`, `admin-correct-session-roll`, `admin-list-placement-tests`, `admin-list-placement-assignments`, `admin-assign-placement`, `admin-send-exam-link`, `admin-revoke-placement`, `admin-complete-placement`, `admin-preview-import`, `admin-get-import-preview`, `admin-commit-import`, `admin-export-roster`, `admin-export-gradebook`, `admin-export-results`. No all-49 `--complete` gate or inventory regeneration was run.

## Host-pending E2E and exact commands

`apps/lms/e2e/admin-classes.spec.ts` is authored and statically typechecked, **not executed**. It covers both existing Administrators: actual create/edit services; second-campus list/filter/Overview and return state; all four created rendered routes through inventoryGate at **320/375/768/1440**; long names; local HTTPS validation and focused summary; response loss after committed create and identical replay without duplication; reduced motion; concurrent stale draft and keyboard discard; active-reference conflict followed by an allowed scalar edit; filtered empty; document 404; ordinary-role/wrong-app/anonymous API refusals; and grant-generation invalidation followed by direct URL/API refusal. AxeBuilder is imported and called; inventoryGate supplies axe, overflow and minimum target/field sizes at all four widths. Both theme runs remain pending.

No socket was bound and no Strapi HTTP test, Playwright/axe run, PostgreSQL gate or production build was attempted. Compilation/unit checks cannot establish mounted route status, rendered target sizes, actual server-action replay or browser accessibility. The new spec and the reached existing navigation/People regressions must pass on the host before Task 1 is accepted.

From the repository root, with other backend boots/compilers stopped, refresh the existing runtime output serially (no dependency installation or shared-database reseed):

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run the new Task 1 page slice and reached existing navigation/People page regressions with real Strapi and signed OIDC. Playwright performs its configured isolated production build; inventoryGate independently exercises all four widths in each viewport project. The stand-in must be unset:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
```

Append actual host results and resolve findings before calling Task 1 accepted. No backend production/test/helper or authorization/contract behavior changed, so this task does not reach a new backend integration matrix, PostgreSQL concurrency/backfill check or operational-retirement job. Those backend services already have 21-11 host evidence, and Task 3 owns the class bypass/retirement verification. No CSRM transport, policy, bootstrap, writer or measured path changed: CSRM runtime/unit/E2E/performance and risk-table performance are not reached; its mandatory typecheck passed. The export production-download probe belongs to 21-22 and is not reached by these JSON operations.

## Clean stop / resume

Task 1 implementation is complete with the static and Vitest evidence above; **host acceptance remains pending**. No commit, Task 2/3 implementation, roster route, Tutor-assignment form, backend change or legacy retirement was performed. Roadmap, requirements and STATE completion were not advanced.

Next required continuation: run the exact host commands above, review/fix the Task 1 findings and record host acceptance. **Next implementation task = 21-12 Task 2: Add Tutor assignment and paginated roster. Do not start it as part of this execution.**

## Task 1 host review and evidence (2026-12-08)

Review accepted the pages, typed service and actions, the `(list)` route group (the plan's `classes/loading.tsx` lives at `classes/(list)/loading.tsx` so detail and edit 404s stay document 404s) and the shared changes: the Admin navigation entry, route matcher and precedence, the `return` validator, and a People departure-guard fix for same-page hash links. Deviation recorded: the navigation entry's visible label is "Admin classes", the UI-SPEC's accessible name for it; the UI-SPEC shows "Classes" under the Admin group heading. The explicit label avoids two "Classes" links for an Administrator who also teaches.

Host review fixed one spec expectation. The list page streams under its `(list)` loading boundary, so an invalid filter (`?campusId=malformed`) renders the not-found page after a 200, not a document 404. The UI-SPEC requires uniform 404s for missing entities, not for list filters (the People and Enrolments lists normalise bad queries). The spec now checks the rendered not-found page; the detail and edit 404 checks are unchanged and pass.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck`, `lint` | Passed |
| Vitest: `src/features/admin/classes`, `e2e/route-inventory.test.ts`, `src/lib/testing/student-accessibility.test.ts`, `src/features/access` | 7 files, 309 passed |
| Real backend `admin-classes.spec.ts` + `admin-people-family.spec.ts`, edbright and bproton (first run) | People 4/4 per theme; classes failed only on the malformed-filter status above (4 per theme) |
| Real backend `admin-classes.spec.ts` after the fix | edbright 4/4, bproton 4/4 (desktop and mobile projects; inventoryGate at 320/375/768/1440, axe clean) |
| Journey fixture `navigation-polish.spec.ts` (navigation change reached), edbright and bproton | 8 passed, 2 skipped each |

Command shape: `env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=<theme> pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts --workers=1 --timeout=900000`.

No backend, contract or CSRM change in this task; CSRM checks are not reached.

**Next: Task 2** (Tutor assignment and paginated roster).


## Task 2 — Tutor assignment and paginated roster (2026-12-08)

**Task 2 implementation and static/pure validation are complete; browser acceptance is host-pending. Task 3 was not started. No commits were made.** Task 1's host-review evidence above remains authoritative. Plan 21-12 and Phase 21 remain incomplete. Work ran inline without delegation. Starting tree was clean; `git log --oneline HEAD..main -- apps/backend` returned no divergence. The existing 21-11 services and approved contract were sufficient: no backend source, test/helper, contract/generated declaration, served-operation inventory, dependency, lockfile or grant was changed. Only the summary was updated in planning; STATE/roadmap/requirements completion was not advanced.

### Implemented behavior

- Extended the existing class schemas/service/actions with strict reviewed `set-class-tutors`, paginated `get-roster`, and paginated/searchable `get-references?kind=tutors`. Every operation checks its own exact Function/operation before the existing private/no-store typed transport. Tutor writes admit only classId, expectedUpdatedAt, requestId, distinct tutorIds (0–20) and reason (trimmed 1–500); classId remains the path parameter. References and roster validate safe DTOs, page identity and duplicate rows. No arbitrary directory, raw fetch, frontend facade, Role grant or nested membership write was introduced.
- Overview now exposes “Assign Tutors” and “View roster” under their separate grants. The confirmation uses the installed AlertDialog, Checkbox, Input, Textarea, Button and Alert primitives with semantic tokens. It shows current names, searchable candidate pages, persistent selected chips with “Remove {name}”, a twenty-selection cap, the required reason, “Add: …” / “Remove: …”, literal final/exit/success copy and visible “No Tutors assigned” for zero selection. Existing own removal is explicitly reviewed. Search gets initial focus, field summaries focus and link to the reason, and cancellation returns focus to the trigger. No unsaved change claims success.
- A reviewed version snapshot stays fixed while the dialog is open. Unknown outcomes retain the exact body/version/requestId, block alternate edits/cancellation and offer same-request retry. Stale, replay, self and revoked-eligibility conflicts preserve the draft and require reload/review; discard uses the existing Keep editing / Leave without saving guard. `PERSON_INELIGIBLE` is read from openapi-fetch's returned error and receives safe Tutor-specific recovery copy. Denied/expired writes remove actionable controls. Failed references preserve the loaded Overview/current names and block saving, with bounded rate-limit recovery.
- Added the detail subroute `/admin/classes/[classId]/roster`, with its own roster grant, class heading and safe campus/period facts where separately admitted. Secondary roster failure keeps those facts and offers “Retry roster”; denied reads do not load class facts. Malformed/foreign/missing class results call `notFound()` before rendering. There is **no loading boundary above this route**: the pre-existing list loading remains at `classes/(list)/loading.tsx`, retaining the Task 1 deviation from the plan's proposed `classes/loading.tsx`. Browser document-status proof remains host-pending; the list-filter rendered-not-found expectation is unchanged.
- Roster renders Student, Year level, Campus, Academic period and Lifecycle, with a desktop shadcn Table in ScrollableTable and mobile cards. Responsive CSS exposes one representation at a time. It supports 25/50/100 page sizes and controls before/after the collection, preserved Classes return context, escaped long names, safe missing-value copy and accurate singular/plural totals. An unambiguous enrolment links to “Review enrolment” only under the detail grant; the empty-state “Review enrolments” link independently requires the list grant. Null legacy enrolment shows “Placement needs review” with no invented id/link. No contact, score, work or direct membership control is present.
- Registered the fifth class route independently in inventory and Student accessibility classification, pointing to the existing `admin-classes.spec.ts`. Added roster navigation ownership and bounded sign-in return validation. Student matrix views/states/count remain unchanged. The existing real-backend testMatch already selects this spec, so Playwright config, fixture actor scope, real-backend helper and backend journey helper needed no change.

### Contract limit recorded

Approved Tutor references contain **documentId/name only**; admitted access provides the actor's canonical display name, and the session provides email, but neither provides an IdamBox user id. New candidates whose names match admitted access are conservatively disabled (all new candidates are disabled if that name is unavailable); this also suppresses an unrelated same-name Tutor. Existing Tutor Person DTOs include email, allowing explicit own-removal review. The UI does not claim name comparison is identity authorization: Strapi's authenticated identity check remains authoritative and its `SELF_ADMINISTRATION_REFUSED` response is handled even for a bypassed or raced control. No directory lookup or new identity field/operation was invented. A future precise same-name distinction needs a separately approved identity contract; no backend change is needed to enforce this task's self-add prohibition.

### Files

New:

- `apps/lms/src/features/admin/classes/tutor-form.tsx`
- `apps/lms/src/features/admin/classes/roster-view.tsx`
- `apps/lms/src/features/admin/classes/tutors-roster.test.tsx`
- `apps/lms/src/app/(protected)/admin/classes/[classId]/roster/page.tsx`

Extended:

- `apps/lms/src/features/admin/classes/{schema.ts,service.ts,actions.ts,page-data.tsx,query.ts,class-view.tsx,reviewed-write.tsx,service.test.ts,actions.test.ts,classes.test.tsx}`
- `apps/lms/src/app/(protected)/admin/classes/[classId]/page.tsx`
- `apps/lms/src/features/access/route-registry.ts`, `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/e2e/{admin-classes.spec.ts,route-inventory.ts,route-inventory.test.ts}`
- `apps/lms/src/lib/testing/student-accessibility.test.ts`
- This summary.

### Static and Vitest evidence

All commands below ran from the repository root. These are compilation/schema/pure-test results, **not HTTP/browser evidence**.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed, zero semantic-style violations |
| `pnpm --dir apps/lms exec tsc --noEmit -p .tmp/tsconfig.e2e-check.json --pretty false` | passed; existing 21-10 strict src/e2e config |
| `pnpm --dir apps/lms api:check` | passed; declarations match specification |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; unchanged **31 served / 18 pending** Phase 21 operations |
| Selected Vitest command below | **8 files, 343 tests passed**, zero failed |
| `git diff --check` | passed |

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/classes/service.test.ts src/features/admin/classes/actions.test.ts src/features/admin/classes/classes.test.tsx src/features/admin/classes/tutors-roster.test.tsx e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts
```

Coverage includes zero/twenty/twenty-one/duplicate Tutor inputs, exact envelopes and grants, reason bounds, self-add suppression/server refusal/explicit own removal, candidate loading/search/paging with retained off-page chips, eligibility revocation, no-Tutor and empty/one/many roster states, legacy enrolment, safe projection, malformed/foreign/refused records, invalid pagination, partial roster/reference failures, fixed review versions, exact unknown-outcome retry, stale-draft discard, focus recovery, independent queue/detail grants, navigation ownership, auth returns and both inventory gates.

Initial validation caught an unsupported `loading` inventory-state literal (removed: roster intentionally has no route loading boundary) and disabled initial search focus (fixed by leaving search focusable during reference loading). Review also corrected an overbroad matcher edit before final validation; the People matcher is unchanged. The final commands/results above supersede those intermediate failures.

The same eighteen pending operations listed in Task 1 remain pending; no all-49 `--complete` gate or inventory regeneration was run. No backend/shared policy, transport, bootstrap, writer or measured CSRM path changed. Backend integration matrices, PostgreSQL concurrency/backfill, CSRM runtime/unit/E2E/performance and the export production-download probe are not reached by this web-only task. The mandatory CSRM typecheck passed. Task 3 retains ownership of the class operational-bypass/retirement verification.

### Host-pending E2E — exact commands

`e2e/admin-classes.spec.ts` was extended **in place** and E2E-typechecked; **it has not run in this sandbox**. Both existing Admin personas now exercise the Task 2 page slice with real Strapi: search/choose an eligible explicit Tutor, required-reason focus and checklist/summary axe gate, committed-response loss and identical assignment retry, confirmed assignment/removal to zero, concurrent stale Tutor review and keyboard discard, empty second-campus roster, the first-campus learner roster established by real approval, safe roster keys, admitted enrolment link, pagination query/return, ordinary-role refusals and malformed/foreign roster document 404s. Existing grant-removal deep-link checks include roster. InventoryGate scans rendered roster/checklist/stale states at **320/375/768/1440**, with axe, overflow and target-size checks; the spec retains its direct AxeBuilder call. Responsive duplicate-accessibility and document status require actual host browser proof. Real long multi-page roster fixtures and the broader class-operation bypass job remain Task 3, rather than being started here.

Use the existing serial backend runtime preflight from Task 1 if compiled output needs refreshing (no dependency install or database reseed):

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Then run the extended real-backend class spec and the reached existing navigation/enrolment-context regressions in both themes. Keep the stand-in unset. Playwright owns its configured isolated production build; no production build was attempted locally.

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1 --timeout=900000
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1 --timeout=900000
```

No sockets, Strapi HTTP tests, Playwright/axe runs or PostgreSQL gates were attempted here. Append actual host results and resolve findings before accepting Task 2.

**Clean stop: Task 2 implemented, host-pending. Next task = Task 3: Pass real class job and verify all class operational bypass refusals, after Task 2 host acceptance and authorization to continue. Task 3 remains not-started. No commit.**

## Task 2 host review and evidence (2026-12-08)

Review accepted the Tutor dialog and the roster with one source change. The executor disabled any *new* Tutor candidate whose display name matched the Administrator's, and disabled *every* new candidate when that name was unavailable, because Tutor references carry only id and name. That blocks an unrelated Tutor who shares a display name, and blocks all assignment when the name is missing. UI21-16 asks to disable *known* self-targets and always handle the server refusal; from a Tutor reference, self is not known. The form now never guesses: every eligible candidate is selectable (up to 20), the server refuses a self addition with `SELF_ADMINISTRATION_REFUSED`, and the form keeps the draft and shows the refusal copy (unit-tested). Reviewed own removal stays, matched by session email against the Tutor Person DTO. The unit test now asserts a same-name candidate stays selectable.

The roster is read-only: it shows Student, year level, campus, academic period and lifecycle, links "Review enrolment" only with the enrolment-detail capability, shows "Placement needs review" (no link or id) for a legacy row, and directs membership changes to the enrolment. The roster page has no loading boundary, so malformed and foreign ids stay document 404s.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck`, `lint` | Passed |
| Vitest: `src/features/admin/classes`, `e2e/route-inventory.test.ts`, `src/lib/testing/student-accessibility.test.ts`, `src/features/access` | 8 files, 341 passed |
| Real backend `admin-classes.spec.ts` (Tasks 1–2 journey), edbright and bproton | 4/4 each (desktop and mobile, both Administrator personas; inventoryGate at 320/375/768/1440, axe clean) |

No backend, contract or CSRM change in this task.

**Next: Task 3** (full class job, both personas' self-add refusal through the UI, and operational bypass probes).

## Task 3 — Real class job and operational bypass probes (2026-12-08)

**Test implementation and local static validation are complete; Task 3 acceptance is host-pending. Next implementation = plan 21-13, only after this host verification and review. Plan 21-13 was not started. No commit was made.** Tasks 1–2 retain the host acceptance above. The starting tree already contained a summary correction; it was preserved. Shared-backend divergence check (`git log --oneline HEAD..main -- apps/backend`) returned no commits. Work ran inline. STATE, roadmap and requirements completion were not advanced.

### Files and coverage

Extended existing files only:

- `apps/lms/e2e/admin-classes.spec.ts`: retains the two persona journeys and existing desktop/mobile projects, with no additional full journey. Adds selectable self-reference → actual server refusal → literal `SELF_ADMINISTRATION_REFUSED` recovery copy and retained selection/reason for each Administrator, plus an independent wire-code assertion. Existing successful assignment/removal of another eligible Tutor stays. Each persona removes their own historical assignment through the dialog while preserving the other Tutor. The job then exercises 26 real enrolled learners, long names, first/last pages with no duplicate ids, 25/50 page sizes and one accessible enrolment link per row. Existing single-learner lifecycle navigation and empty second-campus roster remain. Tutor revoke removes both the new operational assignment and the existing development-class assignment; regrant restores neither. Exact-email candidate resolution supplies the post-revoke version, since a person without a profile or remaining LMS Role is no longer in ordinary People detail. Adds ordinary Student/Tutor/wrong-app direct roster URL refusals, read-only class grants with refused direct writes/create/edit URLs, and independently admitted roster without Overview. Existing grant removal, malformed/foreign detail document 404s and streamed list-filter rendered-not-found assertions stay.
- `apps/backend/tests/helpers/lms-journey-runtime.ts` and `apps/lms/e2e/real-backend.ts`: bounded class-job IPC preparation and read-only/roster-only grant controls. Twenty-five additional applicants are created with `createApplicant` and approved through actual signed HTTP requests into the operational class created earlier by the journey. No lifecycle/status patches or raw relation writes. Administrator One normally has no Tutor standing: Administrator Two grants it through the real Tutor-role endpoint so One can select an eligible self candidate and reach the server self-add guard. Administrator Two keeps the combined Administrator/Tutor/Parent composition. A separate campus-bearing class seeds historical self assignments under the existing explicit seed-membership capability solely for the self-removal positive control. FunctionAPI narrowing uses the Document Service and its grant-generation invalidation.
- `apps/backend/tests/lms-admin-classes.integration.test.ts`: extends existing dual-engine tests with active-enrolment and session reference refusals through Document Service relation shapes, raw update, bulk update, attach/update relations and the actual campus/period/subject-level `classes` inverses. Extends membership/Tutor probes with nested create, attach relations and class deletion/relation deletion. Membership is currently one-way: asserts that no declared Student/Tutor inverse exists instead of claiming the former empty schema loop exercised one. Existing Role/identity controls, self refusal, concurrency, replay, rollback and eligibility tests remain. Disabled-LMS coverage now includes create and scalar update as well as Tutor update. Snapshots compare class scalars and relation ids, not populated person rows.
- `apps/backend/tests/lms-admin-extensions.integration.test.ts`: records the absence of a named legacy class CRUD action/extension route without inventing one or removing timetable registrations. Adds actual Content Manager HTTP probes with a platform superuser session: Student/Tutor and immutable-reference writes must reach a named guard refusal and preserve class/audit state. Authenticated class scalar editing and MODULE authoring are positive controls, so a blanket plugin denial cannot pass this test.
- This summary (appended Task 3 only; earlier review evidence preserved).

The existing route inventory, `inventoryGate`, real-backend testMatch and Student route classifications already cover all five class routes; none needed another registration. The added long-roster state calls `inventoryGate`, which scans 320/375/768/1440 with axe, overflow and target-size checks. Existing keyboard, reduced-motion, unknown/stale and empty/populated gates remain. No feature code, backend production source/guard, content-type, contract, generated declaration, served inventory, dependency or lockfile changed.

### Static evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; zero semantic-style violations |
| `pnpm --dir apps/lms exec vitest run src/features/admin/classes e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts` | 6 files, **254 tests passed** |
| `pnpm --dir apps/lms exec tsc --noEmit -p .tmp/tsconfig.e2e-check.json --pretty false` | passed; strict src/e2e compilation |
| `pnpm --dir apps/lms api:check` | passed |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; no served/pending operation change (31/18) |
| `git diff --check` | passed |

These results establish compilation and the selected pure tests only. No socket was bound; no Strapi integration/HTTP test, browser/axe run, production build or PostgreSQL gate ran here. Existing Tasks 1–2 host results do not prove the new Task 3 steps.

### Reference-bypass review concern — host must resolve

Source inspection locates `assertClassReferencesMutable` in the trusted class writer and Document Service model rules. `registerLmsModel` applies the generic bulk rules to `updateMany`, while the membership and Tutor guards protect their own fields; I have not established that raw single-row reference writes or parent-side `classes` relation-manager writes reach the immutable-reference rule. The new probes deliberately exercise these paths and require refusal plus unchanged class state. **Do not report operational bypass closure until these host probes pass.** No duplicate guard was implemented and no registration was removed. The standard Content Manager class surface remains installed; the HTTP probes must distinguish guarded field refusal from an admitted operational bypass. If a host probe establishes an actual operational Content Manager/custom registration outside the trusted workflow, record its route/field/result and stop before any removal; the host decides that action.

### Host-pending backend commands

From repository root, stop other backend boots/compilers first. Refresh the actual runtime/test output serially, with the same preflight used for earlier tasks:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run the two changed files first; review any operational bypass before continuing:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js
```

Then the reached identity, Tutor-role, authorization and retained authoring checks, serially:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js .tmp/tests-dist/tests/iam-ownership.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authoring-routes.integration.test.js .tmp/tests-dist/tests/lms-domain-class.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js
```

With the host's disposable PostgreSQL gate configured (`IAM_PG_GATE_DB/USER/PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`, never a normal database), require both-engine execution rather than accepting PostgreSQL skips:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js .tmp/tests-dist/tests/lms-domain-class.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js
```

### Host-pending E2E commands

Run the extended class job and reached People/enrolment-context regressions against actual Strapi and signed OIDC in both themes. Keep the stand-in unset. The class job keeps its existing journey count; the new steps and real approvals still need host timing evidence against the existing 900000 ms budget.

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1 --timeout=900000
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-classes.spec.ts e2e/admin-people-family.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1 --timeout=900000
```

No shared transport/policy/bootstrap/writer or measured CSRM path changed. CSRM runtime/unit/E2E/performance and risk-table performance are not reached by this test-only diff; mandatory CSRM typecheck passed. Export production-download proof remains 21-22. The all-49 `--complete` contract gate is not reached, and Phase 21 remains incomplete.

**Clean stop: Task 3 tests implemented and statically validated, host acceptance pending (including the reference-bypass concern above). Append actual host results before accepting 21-12. Next = plan 21-13; it was not started. No commits.**

## Task 3 host review and evidence (2026-12-08/09)

The host confirmed the reference-bypass concern above. On a class with a session, a raw single-row `db.query(...).update` of `campus` succeeded: 21-11 checked reference immutability only in the trusted writer and the Document Service rule. Host review added `registerClassReferenceGuard` (`apps/backend/src/lms/model/class.ts`, registered after the Tutor guard in `src/lms/register.ts`). It wraps the entity manager's `attachRelations`/`updateRelations` and subscribes `beforeUpdate`/`beforeUpdateMany` for the class and for the inverse `classes` side of campus, academic period and subject level. Any change to a frozen class's campus, period or subject level, through any of those paths, is refused with `CLASS_REFERENCES_IMMUTABLE`. There is no capability: once an active enrolment or a session exists, nothing may change these references. Like the Tutor guard, it reads content-type schemas at registration (database metadata is not loaded yet) and resolves numeric and document ids through the now-exported `afterIds`. Creation is not guarded (a new class has no activity).

Host review fixed three test defects:
1. `lms-admin-classes` bulk probe: the generic bulk guard refuses numeric relation input first with `LMS_RELATION_INPUT_INVALID`; the probe now accepts that refusal (state is still asserted unchanged).
2. `lms-admin-extensions` Content Manager test: its runtime label `admin_class_content_manager` exceeded the 24-character disposable-database limit (now `admin_class_cm`); its connects sent `{ id, documentId }`, which the LMS relation rule refuses before any operational guard (connects now use document ids only); and its reference probes used `connect` on single-parent relations, which leaves two parents and hits the required-relation rule first (they now use `set`, so they reach `CLASS_REFERENCES_IMMUTABLE`). The MODULE authoring positive control now succeeds. Note: the Content Manager's own `{ id, documentId }` relation shape is refused for LMS types by the pre-existing relation-input rule; that is unchanged here.

One unexplained occurrence: in the first PostgreSQL-gate run of `lms-endpoints-concurrency`, both variants of "operational class HTTP edits serialize with session creation and enrolment placement" timed out (a request blocked in authentication for 215 s after a refused reference edit), and the file then hung until stopped. It did not reproduce: the subtest passed six times alone on SQLite and the whole file passed 16/0 on the PostgreSQL gate afterwards. Watch for it in later runs of this file.

Host results with the guard (compiled `.tmp/tests-dist`, serial, TAP, `IDAMBOX_SEED_LMS=false`):

| Check | SQLite | PostgreSQL (disposable gate) |
| --- | --- | --- |
| `lms-admin-classes.integration` | 26 passed, 3 PG skips | 44 passed |
| `lms-admin-extensions.integration` | 6 passed | |
| `lms-endpoints-concurrency.integration` | race subtest 6/6 alone | 16 passed (second run; see above) |
| `lms-admin-lifecycle.integration` | 10 passed, 1 PG skip | 20 passed |
| `lms-timetable-model.integration` | 17 passed, 3 PG skips | 34 passed |
| `lms-domain-class.integration` | 24 passed, 2 PG skips | 48 passed |
| `lms-domain-seeds`, `lms-domain-reference-seed`, `lms-admin-successors`, `lms-admin-tutor-role` | 18, 8, 13, 16 passed | |
| `iam-ownership.integration` | 11 passed | |
| `lms-authorization-matrix.integration` | 1586 passed | |
| `authorization-matrix.integration` (CSRM) | 289 passed | |

Real backend `admin-classes.spec.ts` with the guard (the full class job: create/edit at both campuses, Tutor assign and remove, self additions refused for both Administrator personas with the `SELF_ADMINISTRATION_REFUSED` copy, long paginated roster, grant narrowing): edbright 4/4, bproton 4/4 (desktop and mobile; inventoryGate at 320/375/768/1440, axe clean).

No OpenAPI or served-operation change (31 served, 18 pending). CSRM: no CSRM source, shared package or contract change; the CSRM matrix passed unchanged with the new entity-manager wrapper; no CSRM unit, E2E or performance path is reached.

## Plan 21-12 outcome

Complete and host-verified. The Admin portal serves class list, detail, create and edit, Tutor assignment and the roster, with real-backend proof in both themes for both Administrator personas, and no class operational bypass remains through Document Service, raw, bulk, relation-manager, inverse or Content Manager writes. Timetable, placement, import, export and audit web evidence stays with 21-14/16/19/20/22/23.

**Next: plan 21-13.**
