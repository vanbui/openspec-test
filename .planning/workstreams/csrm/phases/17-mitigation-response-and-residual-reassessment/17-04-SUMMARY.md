---
phase: 17-mitigation-response-and-residual-reassessment
plan: 04
subsystem: people-search
tags: [people-search, least-privilege, security-event-log, service-identity, openapi, contract-digest, web-pickers, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's approved records (phase-17-participant-read.md \"The People Search\", positions (1), (4), (11) and (12); phase-19-exports-and-export-log.md's Phase 17 amendment) and PHASE_17_BASE"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-02's harness identity riskOwner (identities.riskOwner / users.riskOwner), reused by the mounted search test"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-03's PHASE17_CONTRACT_DELTA and the before-image fixture phase17-contract-before.json"
  - phase: 19.1-in-app-notifications
    provides: "isEligiblePerson and SECURITY_ANALYST_AGENT_ROLE_NAME (eligible-person.ts); the notification branch of serviceIdentityDenialMessage"
  - phase: 14-attachments
    provides: "the security event log (security-event-log.ts: logSecurityEvent, the SecurityEvent union, SECURITY_EVENT_LEVELS)"
provides:
  - "assessment-scope.ts: parsePeopleSearchQuery, peopleSearchLogTerm, PEOPLE_SEARCH_MIN_LENGTH (2), PEOPLE_SEARCH_MAX_LENGTH (100), PEOPLE_SEARCH_LIMIT (20, re-exported), PeopleSearchQuery, PeopleSearchRefusalReason; parseActiveUserSearchQuery removed"
  - "eligible-person.ts: findEligiblePeopleByName (one $notIn over the agent-role holders and iam's registered services), EligiblePersonSummary, PEOPLE_SEARCH_LIMIT; isEligiblePerson unchanged"
  - "security-event-log.ts: the people.search event (PEOPLE_SEARCH_SECURITY_EVENT_NAMES, PeopleSearchSecurityEvent, PeopleSearchSecurityEventReason, level info) and recordPeopleSearch"
  - "csrm-authorization.ts: GET:/api/v1/users?search={query} in SERVICE_IDENTITY_REFUSED_OPERATIONS; PEOPLE_SEARCH_OPERATIONS and the sentence 'CSRM people search is refused to automation identities.'"
  - "the matrix row GET:/api/v1/users at everyPerson(200) and the mirror literal"
  - "spec /v1/users search minLength 2 with its description; the two FunctionApi descriptions; the fixture's three before-images"
  - "web: activeUserSearchInputSchema min(2); relationSearchSchema's owners refinement; the two-letter rule and status line in OwnerCombobox and the register's owners RelationCombobox"
affects: [17-05, 17-06, 17-08, 17-10, 17-11, 17-14, 17.1]

actuals:
  tokens: 21200  # chars/4 over the realised diff 36b80ce2..cabd8c4b (84,963 bytes of git diff, 25 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A set-level form of the eligible-person predicate: a positive exclusion id set and one $notIn, never $not over a joined relation"
    - "A refusal sentence asserted in a mounted test by running the route's own registered policy configuration against the mounted backend (Strapi answers a policy refusal over HTTP with its generic body)"
    - "A JSON-pointer before-image of a whole specification path in the Phase 17 digest fixture (17-03's images were component schemas only)"

key-files:
  created:
    - apps/backend/tests/people-search.unit.test.ts
    - apps/backend/tests/people-search.integration.test.ts
  modified:
    - apps/backend/src/csrm/people/eligible-person.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
    - apps/backend/src/csrm/audit/security-event-log.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/assessment-workflow.integration.test.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase17-contract-before.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - apps/csrm/src/features/assessments/owner-combobox.tsx
    - apps/csrm/src/features/assessments/owner-combobox.test.tsx
    - apps/csrm/src/features/assessments/assessment-actions.ts
    - apps/csrm/src/features/assessments/assessment-actions.test.ts
    - apps/csrm/src/features/risks/risk-actions.ts
    - apps/csrm/src/features/risks/risk-actions.test.ts
    - apps/csrm/src/features/risks/risk-register-filters.tsx
    - apps/csrm/src/features/risks/risk-register.test.tsx

key-decisions:
  - "TERM_MISSING (the plan's fourth parser reason) covers an absent or blank-after-trimming term and logs a null term; a repeated or structured search is UNKNOWN_PARAMETER"
  - "A refused search logs resultCount 0; UNKNOWN_PARAMETER logs the trimmed term only when it is 1 to 100 characters"
  - "The log line's actor display name is read from persistence, as resolveExportActor does; an actor that cannot be read answers 403 and logs nothing"
  - "The agent-role read fails closed at its 1,000 cap by throwing (Strapi 500, no log line)"
  - "Only 17-UI-SPEC section 11's fewer-than-2-characters row ships here; the pickers keep their other copy until the X-40 picker plan"
  - "The service-layer parsers parseActiveUserSearch and parseRiskOwnerSearch keep their 1-character minimum (shared, outside files_modified); the action schemas and Strapi enforce two"

patterns-established:
  - "A later Phase 17 plan that refuses a new family to automation adds its own set and branch ahead of the export fallback, and its literal to the oracle and the matrix mirror"

requirements-completed: []  # ASSESS-23 is ticked only at the pilot's phase complete (rules: skip update_requirements)

coverage:
  - id: D1
    description: "The people search takes 2 to 100 characters and no other key, answers at most 20 eligible people by display name, two fields each"
    requirement: "ASSESS-23"
    verification:
      - kind: unit
        ref: "apps/backend/tests/people-search.unit.test.ts"
        status: pass
      - kind: integration
        ref: "apps/backend/tests/people-search.integration.test.ts; apps/backend/tests/assessment-workflow.integration.test.ts; apps/backend/tests/iam-human-selectors.integration.test.ts (unchanged)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The service identity is refused 403 in the people search's own sentence; the matrix row is everyPerson(200)"
    requirement: "ASSESS-23"
    verification:
      - kind: unit
        ref: "apps/backend/tests/authorization-policy.unit.test.ts"
        status: pass
      - kind: integration
        ref: "apps/backend/tests/people-search.integration.test.ts; apps/backend/tests/authorization-matrix.integration.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "One people.search line per handled search, never a result"
    requirement: "ASSESS-23"
    verification:
      - kind: unit
        ref: "apps/backend/tests/people-search.unit.test.ts"
        status: pass
      - kind: integration
        ref: "apps/backend/tests/people-search.integration.test.ts#each handled search writes exactly one people.search line, never a result"
        status: pass
    human_judgment: false
  - id: D4
    description: "The published bound and descriptions, with the digests and the 129 unchanged"
    requirement: "ASSESS-23"
    verification:
      - kind: integration
        ref: "apps/backend/tests/contract-catalogue.integration.test.ts"
        status: pass
    human_judgment: false
  - id: D5
    description: "Every web person picker sends nothing below two letters and says so; the non-person searches keep one"
    requirement: "ASSESS-23"
    verification:
      - kind: unit
        ref: "apps/csrm/src/features/assessments/owner-combobox.test.tsx; apps/csrm/src/features/risks/risk-register.test.tsx; apps/csrm/src/features/assessments/assessment-actions.test.ts; apps/csrm/src/features/risks/risk-actions.test.ts"
        status: pass
    human_judgment: false

duration: 58min
completed: 2026-11-06
---

# Phase 17 Plan 04: The Hardened People Search Plan Summary

**`GET /api/v1/users?search=` is hardened in place for every caller. It takes 2 to 100 characters and no other key, and answers at most 20 eligible people by display name as `documentId` and `displayName` only. It excludes the agent-role holders and iam's registered services in one `$notIn`. It refuses the service identity 403 in its own sentence and writes one `people.search` security event per handled search, never a result. The contract states the bound, with both digests and the 129 bearer count unchanged. Every web person picker now waits for two letters and says so.**

## Performance

- **Duration:** 58 min (2026-11-06T09:11Z to about 10:09Z)
- **Tasks:** 3 of 3, each test-first (RED, then GREEN)
- **Files:** 25, the plan's list exactly (2 created, 23 modified)

## Accomplishments

- **Parser (D-52).** `parsePeopleSearchQuery` returns `{ ok: true, term }` or a closed refusal: `UNKNOWN_PARAMETER` (another key, or a repeated or structured `search`), `TERM_MISSING` (no term, or blank after trimming), `TERM_TOO_SHORT` (one character) or `TERM_TOO_LONG` (over 100). `peopleSearchLogTerm` gives the term the line records: the trimmed term for a search, for a short term, and for an unknown parameter beside a term within the bound; otherwise null (research A6). `parseActiveUserSearchQuery` is gone from `apps/backend/src`.
- **Query (D-16; decision 7, iam's position (1)).** `findEligiblePeopleByName(strapi, term)` first reads the documentIds of the agent-role holders (`fields: ["documentId"]`, `limit: 1000`, throwing `PEOPLE_SEARCH_AGENT_ROLE_CAP` when the read reaches the cap) and iam's `registeredSourceServiceUserDocumentIds` (imported unchanged). It then runs one `findMany`: `accountStatus` `$eq` `active`, `displayName` `$containsi` the term, `documentId` `$notIn` the union (the key omitted when the union is empty), `sort: ["displayName:asc"]`, `limit: 20`, `fields: ["documentId", "displayName"]`. There is no `$not:` anywhere in the module. Protected people stay searchable. A unit case checks that every returned row also passes `isEligiblePerson`. `searchActiveUserDocuments` delegates to it.
- **Event (D-54; decision 6).** `people.search` is a Phase 14 security event under `csrm.security_event`, at level info. The line's keys, in order: `event`, `schemaVersion`, `at` (UTC), `actor { documentId, displayName }`, `term` (cut to 255 characters and stripped of control and bidi characters, like an export's `search`), `resultCount`, `outcome`, then `reason` on a refusal. Anything else a caller passes is dropped. `recordPeopleSearch` writes it through `logSecurityEvent`.
- **Controller.** `searchActiveUsers` resolves the actor from `ctx.state` (display name from persistence), parses the query, logs, then answers. A refused query gets 400 `CSRM people search is invalid.`; otherwise `{ data }` through the unchanged `projectActiveUserSummary`. Policy denials write no line; they stay in Strapi's request log.
- **Policy (D-53; decision 5).** `GET:/api/v1/users?search={query}` joins `SERVICE_IDENTITY_REFUSED_OPERATIONS`. `serviceIdentityDenialMessage` gains a `PEOPLE_SEARCH_OPERATIONS` branch after the notifications branch and ahead of the export fallback. The oracle maps the literal to `CSRM people search is refused to automation identities.`, written out, and checks that it never reads as export wording. Nothing else in the grant path changed.
- **Contract (D-65; X1, decision 4).** The spec's `search` gets `minLength: 2` and the description `Two to 100 characters of a display name. Returns at most 20 active people, never a service identity, as documentId and displayName only. Every search is logged.` Its 400 response stays. Both catalogue copies (byte-identical, `cmp` silent) restate `.api.04` ("Search Users") and `.api.11` ("Search Active Assessment Owners") as `Finds active people by at least two letters of their name for a person field; returns names only, never a service identity, and logs every search.` Their ids, names and URLs are unchanged. The client was regenerated: one added `@description` line.
- **Matrix.** The `GET:/api/v1/users` row expects `everyPerson(200)`, and the mirror holds the literal.
- **Web (D-55; B5).** See "Which web components carry the picker rule".

## Which web components carry the picker rule

- **`OwnerCombobox`** (`apps/csrm/src/features/assessments/owner-combobox.tsx`). With one trimmed letter it sends nothing, lists nothing and shows the polite status line `Type at least 2 letters of a name.` in its popup. With two letters it searches once after the debounce. Going back to one letter shows the line again and keeps no stale result. It carries the rule to every caller: the administration form's Owner, `risk-editor.tsx`'s Risk owner and Treatment owner, `control-implementation-editor.tsx`'s Control owner, `risk-detail-editor.tsx`'s Risk owner and Treatment owner, and `mitigation-control-list.tsx`'s Control owner.
- **The risk register's `RelationCombobox` with `kind === 'owners'`** (`risk-register-filters.tsx`): the Risk owner and Treatment owner filters behave the same way. The Related assessment, Impacted system and Impacted asset filters still search on one letter.
- **Server Actions.** `activeUserSearchInputSchema` is `.min(2)`. `relationSearchSchema` refuses a one-letter term for `owners` only; its base `search` keeps `.min(1)`. `controlSearchInputSchema` keeps `.min(1)`.
- **Without the rule** (they are not person searches): `RelationMultiSelect` (the request form's systems and assets), `RelationPicker` (controls) and the assign picker (assignable analysts, a different operation).

## Contract keys modified and their before-images

- **Keys added:** none. `PHASE17_CONTRACT_DELTA`'s lists are unchanged.
- **Keys modified, each with its before-image copied from `PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd` by the one-off `$S/17-04-fixture.cjs`, appended after 17-03's two entries:**
  - specification `/paths/~1v1~1users` (after `/v1/controls`): the `search` parameter's bound and description;
  - catalogue `function.risk_assessment_requests.new_request.api.04`: description;
  - catalogue `function.risk_assessments.risk_assessment_details.api.11`: description.
- 17-03's delta-removal test now lists these three images and checks that each is restored in place. Its restore check resolves any pointer, not only component schemas. Both iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are byte-identical and were not re-pinned.
- **For the pilot to pass to lms:** `docs/references/served-operations.json` did not change (`git diff` against the base is empty), and `apps/csrm/app/globals.css` did not change.

## Task Commits

1. **Task 1 RED:** `0ec64b60` `test(17-04): expect a least-privilege, logged people search`
2. **Task 1 GREEN:** `76703fc9` `feat(17-04): harden the people search and log every search`
3. **Task 2 RED:** `5d42c4d6` `test(17-04): expect the service identity refused the people search` (green on arrival; see deviations)
4. **Task 2 GREEN:** `48b51685` `feat(17-04): publish the hardened people search contract`
5. **Task 3 RED:** `07d5febf` `test(17-04): expect pickers to wait for two letters`
6. **Task 3 GREEN:** `cabd8c4b` `feat(17-04): send no people search below two letters`

## Verification

Each verify was written byte for byte to `$S` (`cmp` against the plan's `<automated>` text: same) and run under bash after the listener probe. Ports 1337 and 3000 were free each time.

| Run | Result | Duration |
| --- | --- | --- |
| Task 1 RED (`$S/17-04-T1-red.log`) | tsc exit 1: 9 missing exports (TS2305/TS2724) and 2 consequent TS7006. `noEmitOnError` is on, so the node run that followed exercised the previous emit (81 of 81, not evidence) | 24 s |
| Task 1 verify, attempt 1 (`17-04-T1-attempt1.log`) | 99 tests: 98 pass, 1 fail (my test's sentence over HTTP) | 53.1 s |
| Task 1 verify, attempt 2 (`17-04-T1-attempt2.log`) | 98 pass, 1 fail (my test's route path) | 53.4 s |
| **Task 1 verify (`17-04-T1.log`)** | **exit 0; 99 tests, 99 pass, 0 fail, 0 skipped**: people-search unit 7, authorization-policy unit 36, people-search integration 4, assessment-workflow integration 45, **iam's iam-human-selectors 7 of 7, file unchanged** (`git diff --quiet HEAD`) | 53.8 s (56 s wall) |
| Ad-hoc units (people-search, policy, event log) | 64 of 64 | under 5 s |
| Task 2 RED (`17-04-T2-red.log`) | matrix 197 of 197, exit 0 | 25.6 s |
| Task 2 pre-commit (`17-04-T2-pre.log`) | matrix and served-operations 210 of 210 | 41.3 s |
| **Task 2 verify (`17-04-T2.log`), on the committed tree** | **exit 0**. Fixture check silent; `api:check` clean; `cmp` silent; tsc clean; matrix, catalogue and served-operations 244 of 244 (56.2 s); **full Strapi suite 3,759 tests: 3,723 pass, 0 fail, 36 skipped (1,892.2 s)** | 1,979 s wall |
| Task 3 RED (`17-04-T3-red.log`) | 107 tests: 5 fail (the five new two-letter cases), 102 pass | 4.7 s |
| Task 3 verify, attempt 1 (`17-04-T3-attempt1.log`) | 991 tests: 989 pass, 2 fail (my test's `option` query) | 18.2 s |
| **Task 3 verify (`17-04-T3.log`)** | **exit 0**: vitest 33 files, 991 of 991; typecheck; style check (491 files, 0 violations); lint | 30 s wall |
| served-operations on the final tree (`17-04-final-served.log`) | 13 of 13 (the test walks `apps/csrm/src`, which Task 3 changed after the full suite) | 16.1 s |

- **Full suite against the baseline:** after 17-03 it was 3,748 tests (3,712 pass, 0 fail, 36 skipped; 1,875.5 s). Now it is 3,759 (3,723 pass): +11, exactly this plan's two new files (7 unit, 4 mounted). The changed policy and workflow cases keep their test counts. Skips are unchanged at 36, and the duration rose by 16.7 s.
- **Tracer gate (autonomous):** Task 1's verify re-ran green end to end (attempt 3) before any expansion task.
- **Route bytes:** this plan measures none, and it does not run Playwright or build a route.

## Generated Strapi types

No harness boot (Task 1's runs, the targeted Task 2 files or the full suite) rewrote `apps/backend/types/generated/*.d.ts`. `git status --short` showed only the ledger after each run, so nothing was restored.

## Deviations from Plan

### Auto-fixed and drift

1. **[Rule 1 - Bug, own test] The refusal sentence over HTTP.** Strapi answers a policy refusal over HTTP with its generic `Policy Failed` body. So the mounted test reads the 403 over HTTP and the sentence by running the route's own registered policy configuration (`config.operation` checked to be `GET:/api/v1/users?search={query}`) against the mounted backend, as `exports.integration.test.ts`'s `policyRefusal` does. It also proves the policy admits Jane, Bob and the risk owner. The route path in Strapi's router is `/v1/users`. Two verify attempts failed on these two test defects, and the third passed. The fix is in the GREEN commit `76703fc9`.
2. **[Rule 1 - Bug, own test] The register test's `option` query.** It matched the sheet's native `<select>` options, so it now reads the picker's own `{label} results` listbox. The fix is in the GREEN commit `cabd8c4b`.
3. **[Rule 3] One-letter searches in existing tests.** `owner-combobox.test.tsx`'s "prevents implicit submit…" case typed `A` and expected a search, so it now types `Al`, in the RED commit (as research Pitfall 6 does for `assessment-workflow.integration.test.ts`, whose `search=a` became `al`, with a one-letter 400 case added).
4. **[Rule 3] 17-03's delta-removal test.** It pinned the fixture to exactly 17-03's two images and an empty catalogue list, and its restore check assumed component-schema pointers. It now lists this plan's three images and resolves any pointer, in the commit that adds them (`48b51685`). The file is in `files_modified`.
5. **Task 2's RED was green on arrival** (197 of 197), as the plan foresaw: Task 1's policy had already landed.
6. **The 400 message** changed from `CSRM active-user search is invalid.` to `CSRM people search is invalid.`, as the plan says. No test or web code pinned the old message.
7. **Drift: none.** Every cited identifier and line was where the plan says. This was checked for `assessment-scope.ts:650`/`:691`, `risk-workflow.ts:386`, `csrm-risk.ts:231`, `csrm-authorization.ts:177`/`:221`, the oracle `:854`, the matrix `:151`/`:327`/`:1941`, the event log's `:19`/`:21`/`:66`/`:117`/`:124`/`:269`/`:298`, `eligible-person.ts:5`/`:24`, `assessment-workflow…:98`, `assessment-actions.ts:104`/`:109`, `risk-actions.ts:65-68`, `risk-register-filters.tsx:54`/`:123-124` and `owner-combobox.tsx:122`.

### Executor decisions, pending the pilot's confirmation

1. **`TERM_MISSING`.** The approved record lists three logged reasons (`TERM_TOO_SHORT`, `TERM_TOO_LONG`, `UNKNOWN_PARAMETER`). The plan's parser adds a fourth, `TERM_MISSING`, and the controller logs it as the plan says. It covers an absent term and a term blank after trimming (so `search=` is `TERM_MISSING`, not `TERM_TOO_SHORT`), with a null term. A repeated or structured `search` is `UNKNOWN_PARAMETER` with a null term.
2. **The logged term for `UNKNOWN_PARAMETER`** is the trimmed term only when it is 1 to 100 characters; otherwise it is null, so an over-long term is never echoed through another reason.
3. **`resultCount` is 0 on a refusal.**
4. **The actor.** The display name is read from persistence, as `resolveExportActor` reads it. If the actor cannot be read (impossible after the policy resolved the user), the search answers 403 `CSRM FunctionAPI access is denied.` and logs nothing.
5. **Failing closed at the agent-role cap** throws `PEOPLE_SEARCH_AGENT_ROLE_CAP`: a Strapi 500, with no line.
6. **One constant per fact.** `PEOPLE_SEARCH_LIMIT` lives in `eligible-person.ts` and `assessment-scope.ts` re-exports it beside the parser. `PeopleSearchRefusalReason` aliases the log's `PeopleSearchSecurityEventReason`. `PEOPLE_SEARCH_OPERATIONS` is built from `CSRM_RISK_OPERATIONS.searchActiveUsers`, whose value is the literal, as the notification set is built from its operations. The refused set lists the literal itself.
7. **`eligible-person.ts` now imports iam's `source-principal.ts`**, read-only. There is no cycle, because that module imports only `platform/` modules, and the module's leaf comment now says so.
8. **Only the "fewer than 2 characters" row of 17-UI-SPEC section 11 ships here.** The pickers keep their shipped copy (`Searching owners…`, `No matching active owners.`, `No matching options.`). Section 11's other rows (`Searching people…`, the full-page line, the no-match sentence, the not-eligible option) belong to the X-40 person picker in a later plan. The status line sits in the picker's popup, where its other status lines are, with `role="status"` (polite).
9. **The service-layer parsers** `parseActiveUserSearch` (`assessment-service.ts`) and `parseRiskOwnerSearch` (`risk-schema.ts`, shared with the system and asset searches) keep their one-character minimum. They are outside `files_modified`, sit behind the action schemas, and Strapi enforces two characters in any case.
10. **Next.js.** Task 3 changes React state and zod schemas in existing modules and uses no Next.js API, so no guide in `apps/csrm/node_modules/next/dist/docs/` applied.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- T-17-07 is mitigated: two fields, eligible people only (one `$notIn`), 20 results, two characters, no other parameter. The mounted test checks keys and exclusions, and iam's test runs unchanged.
- T-17-08 is mitigated: the refused set, its own sentence, and the matrix row and mirror.
- T-17-09 is mitigated: one line per handled search, counted through an injected sink.
- T-17-SC: no package was added.

## STATE and ROADMAP

The gsd-tools steps follow this commit. The brief's known defects (the `progress:` block, `current_plan`, and ROADMAP's blank lines) are corrected by hand in the STATE commit, which holds no SUMMARY change. Any correction is reported in the return.

## Next

17-05.

## Self-Check: PASSED

- Both created files exist: `apps/backend/tests/people-search.unit.test.ts` and `apps/backend/tests/people-search.integration.test.ts`.
- All six task commits exist on the branch: `0ec64b60`, `76703fc9`, `5d42c4d6`, `48b51685`, `07d5febf` and `cabd8c4b`.
- `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json`.
