# Phase 17 plan check, iteration 2: lane A (17-01 to 17-05)

- **Lane:** A (records, persona, schema, people search, nomination)
- **Plans:** 17-01, 17-02, 17-03, 17-04 and 17-05, and their rows in 17-VALIDATION.md (lines 117 to 130)
- **HEAD:** `861b3010` (branch `csrm`, tree clean). **Date:** 2026-10-26
- **Verdict: ISSUES FOUND.** 12 blockers, 13 warnings, 4 info.

## 1. Deterministic probes (section 7, confirmed and extended)

- **Structure.** `verify plan-structure` and `frontmatter validate` pass for all five plans. Every `auto` task has files, action, verify, done and `fails_when`.
- **Marker counts.** The `$S/17-digest.txt` counts are confirmed by reading the plans:
  - ProgramData: 3, 6, 9, 9 and 9 (17-01 to 17-05).
  - `e7d0620`: 1 per plan. "Written ahead": 2 per plan.
  - `! grep`: 2, both in 17-01 Task 3.
  - `PHASE_17_BASE`: 8 in 17-01 and 2 in 17-03.
  - Ledger: 0 in every plan. `check-semantic-styles`: 0 in every plan.
  - `idp/`: 9, all in 17-02.
- **Extended: no plan lists the digest test.** The union of all 19 plans' `files_modified` never includes `apps/backend/tests/contract-catalogue.integration.test.ts`. No plan adds the `PHASE17_CONTRACT_DELTA` that W-2 needs.
- **Extended: `idp/` is gone.** `idp/` does not exist at HEAD. The realm is `docker/keycloak/import/idambox-realm.json` and its README is `docker/README.md`.
- **Extended: the people search's policy operation is `GET:/api/v1/users?search={query}`.** Sources: `apps/backend/src/api/csrm-risk/operations.ts:9` and the `policyOperation` field at `docs/references/served-operations.json:1946`. `GET:/api/v1/users` is only the inventory key with the query stripped (`:1939`).
- **Extended: the iam realm digest has drifted (W-7 confirmed).** Recomputed at HEAD in `journey-seed.test.mjs`'s canonical form (the whole realm except `smtpServer`), the digest is `02f5a19bf9e06e1f7a27a1bf294d2086109bc3958f2645e91f85696e980e3b37`. The test pins `a188f20b…` (`docker/midpoint/e2e/journey-seed.test.mjs:52`).

## 2. Settle items

### 2.1 17-02's personas and the Keycloak path check

**Who exists today**

- **Jane Doe and Bob Doe.** Seeded at `seed-csrm-data.ts:1126-1190` with iam's claimed-fixture logic:
  - an `$or` lookup on email, username and `externalSubject`;
  - `CSRM_FIXTURE_IDENTITY_CONFLICT`;
  - no update while `identitySource` is set;
  - `protected: false` and `grantsGeneration: 0`.

  Their fixed ids are at `development-fixture-subjects.ts:14-17`. Their realm users are at `idambox-realm.json:21-23` and `:38-40`.
- **Maya and Sam.** Seeded at `seed-assessment-navigation-lifecycle.ts:67-86` with a plain `reconcile` by email. Neither has a Keycloak subject (Sam's comment at :9-13 says so).
- **Web.**
  - `developmentRoles` has four entries (`session-adapter.ts:5`).
  - `DevelopmentFixtureIdentity` has four emails (`development-session-adapter.ts:19-24`).
  - `requestorGrants` already holds `notification:read` (`development-capabilities.ts:14`, and :18 for the Secondary Requestor).
  - The role switcher has four options (`role-switcher.tsx:49-52`) and the sign-in page has four buttons (`app/sign-in/page.tsx:113-116`).
  - `SignInRole` has four values (`e2e/helpers/navigation.ts:4`).
  - `fixtureEmails` has three emails and no Sam (`production-hardening.spec.ts:600`).
- **Harness.** Seven identities (`strapi-http-harness.ts:1091-1097`). Each has an `externalSubject` link (:1084-1090). The types are at :334 and :336.
- **iam and lms.** No human persona fits.
  - The midPoint fixtures are `lifecycle.*@idambox.test`, and Iris is terminated in `hr-2`.
  - `hr-4-claim.csv` claims `maya.requestor@idambox.com` as `lifecycle.maya`.
  - lms names only Jane, Bob, Maya and Sam.

**A fifth persona is needed.** D-67 locks it (`17-CONTEXT.md:262-268`). The name, email and label are the planner's (`:305`). The journey needs four people:

- a Requestor: Jane;
- a risk owner who is not the Requestor and holds only the Requestor birthright;
- an analyst: Bob;
- an unrelated Requestor: Maya.

No existing persona can be the risk owner:

- Bob is the assigned analyst, and D-20 refuses him.
- Sam holds the Security Analyst role, so his analyst grants would hide the participant-only 403 proofs (D-75). He is also not first-line.
- Maya must stay unrelated, and iam's journey already claims her.

Riley Chen (`riley.chen@idambox.com`, `Payroll Manager`) fills the role. Riley's id `…e03` is the next value in ADR 0004's sequence after `…e01` and `…e02`.

**Seed pattern.** Riley carries an `externalSubject`, so iam's HR source can claim Riley. Riley therefore needs Jane's claimed-fixture logic, not Maya's plain `reconcile`, or a reseed overwrites HR-owned values. That would break the property in `iam-identity.integration.test.ts` ("development reseed preserves a claimed fixture's HR values"). See A-W9.

**Files 17-02 changes whose path names keycloak.** Exactly two:

1. `apps/backend/src/keycloak/development-fixture-subjects.ts`: the new entry, plus the comment "the two local fixture people" at :5.
2. `docker/keycloak/import/idambox-realm.json`: one user, shaped like Jane's.

Related files:

- `apps/backend/tests/keycloak-identity.unit.test.ts` is **only run, not changed**. Its loop at :311 covers every `DEVELOPMENT_FIXTURE_SUBJECTS` entry, so it picks up Riley.
- `keycloak-identity.integration.test.ts` is also only run.
- `docker/README.md` changes (:253-258, :271-272, :288), but its path does not name keycloak.

**Shared readers of those files (W-7)**

- **The realm import.**
  - csrm reads it at `keycloak-identity.unit.test.ts:304-313`, checking the ids. This test stays green if both files change together.
  - lms reads it at `lms-token-binding.unit.test.ts:50`, but only the clients, so it is unaffected.
  - iam's `docker/midpoint/e2e/journey-seed.test.mjs:52` pins a digest of the whole realm. The pin went stale with lms `4667c6b8` (2026-10-22), after iam set it in `35d8a053` (2026-10-17). Riley changes the digest again, and no CSRM gate runs this test.
  - Docs: `docker/README.md`, and 10 iam and 4 lms planning files.
- **The fixture subjects.**
  - `seed-csrm-data.ts:7,1133,1164`.
  - `keycloak-identity.unit.test.ts:9,291,311`.
  - iam's `iam-identity.integration.test.ts:8,119,122`, which uses only Jane and Bob and is unaffected by the added key.
  - iam and lms planning files: 0 and 0.
- **The lifecycle seed.** 0 iam and 0 lms planning files.
- **The harness.** 13 iam and 5 lms planning files; the change is additive.

**Facts the pilot's reviewed exception must state (A-B4)**

- (a) The dev-only subject `…e03` continues ADR 0004's fixture sequence (`docs/adr/0004-strapi-verifies-keycloak-access-tokens.md:16`). It is written only through `developmentFixtureSubject`, so only when the development identity is on and provisioning is off.
- (b) The realm gains one user, shaped like Jane, with a local-only, non-temporary password. No client, scope, mapper, SMTP or role changes.
- (c) No flag changes. `IDAMBOX_KEYCLOAK_PROVISIONING`, `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION`, `CSRM_AUTH_OIDC_ENABLED` and the fourth flag stay as they are. No `.env*` file is read or changed.
- (d) No Keycloak runtime. No start and no volume reset. The README tells operators `docker compose down -v`.
- (e) iam's realm digest pin, already stale at HEAD, changes again. Re-pinning is iam's job, and the record names iam. lms's clients-only reader is unaffected.
- (f) The Keycloak path check is relative to the base and lists exactly the two files above.

**`navigation.ts` is an lms fixed input (W-1).** Editing `SignInRole` makes `verify-visual-evidence.mjs` `validateInputs` (:90) fail. The proposed fix:

1. Leave `navigation.ts` unchanged.
2. Add a new file, `apps/csrm/e2e/helpers/persona-sign-in.ts`, exporting `signInAsPersona(page, 'Payroll Manager')`.
3. Give it the same four steps as `signInAs`: open `/sign-in?returnTo=/app`, park the pointer, click `Continue as <label>` (exact match), then assert the Home h1 and the banner label.

A new `.ts` file is neither a fixed input, a token input nor a CSS file, so it needs no lms exception. Keeping the edit to `navigation.ts` would need an lms-approved exception at the file's new digest.

**`development-capabilities.ts`.** `'Payroll Manager': requestorGrants` brings `notification:read` along (D-37). This part of the plan is correct.

**Harness identity shape.** Follow the existing `other` pattern:

- create the user, then set `roles: [requestorRole.documentId]` (:1047-1054);
- add a link pair `[riskOwner.documentId, 'harness-risk-owner']` (:1084-1090), so bearer-mode probes resolve the identity;
- call `testIdentities.set("risk-owner", …)`;
- extend both type literals (:334, :336) and the returned maps (:1298-1304).

`/me/access` accepts only an `application` query parameter (`routes/access.ts:46`).

**Task 2's foreground runs (M6).** Task 2 runs the full Strapi suite (about 50 minutes) and `test:e2e` (5 to 15 minutes, plus the build) in the foreground. See A-B3.

### 2.2 The two G-6 records and the seven amendments

All seven records exist. Each Phase 17 amendment is appended after the record's last line:

| Record (lines) | Last section today | Last status line | Append after |
| --- | --- | --- | --- |
| `phase-04-composite-release-fact.md` (98) | `## Frozen-model limitation` (:91) | none (this record predates G-6) | :98 |
| `phase-16-risk-withdrawal-and-history.md` (342) | `## Phase 16 code review amendment (2026-10-16, proposed)` (:328) | approved 2026-10-16 (:340) | :342 |
| `phase-12-ai-run-record-and-provenance.md` (560) | the same heading (:547) | approved 2026-10-16 (:558) | :560 |
| `phase-13-request-assignment.md` (193) | `## Phase 19.1 amendment (2026-10-24)` (:178), with `### Affected Workstreams` (:187) | approved 2026-10-24 (:193) | :193 |
| `phase-13-request-notes.md` (326) | `## Phase 19.1 amendment (2026-10-24)` (:312), with `### Affected Workstreams` (:320) | approved 2026-10-24 (:326) | :326 |
| `phase-19-exports-and-export-log.md` (364) | `## Phase 19.1 amendment (2026-10-24)` (:349), with `### Affected Workstreams` (:358) | approved 2026-10-24 (:364) | :364 |
| `phase-19.1-notifications.md` (350) | `## Execution amendment 2 (2026-10-25)` (:342) | approved 2026-10-25 (:350) | :350 |

Every record already has earlier `approved by the pilot` lines. The M4 check must therefore read only the Phase 17 section (`sed -n '/^## Phase 17 amendment/,$p'`). That works because Phase 17's section comes last.

The design direction's anchors all exist, each in the section the plan expects:

- `Notification panel (CSRM extension, 2026-10-01)`: `csrm-design-direction.md:439`, under `### Dialogs` (:429).
- `Record picker (CSRM extension, 2026-09-27)`: :403, under `### Forms` (:393).
- `Field decisions and similar records (CSRM extension, 2026-10-01)`: :377, under `### Status & risk badges` (:359).
- `Compact lifecycle stepper (CSRM extension, 2026-09-28)`: :427, under `### Lifecycle stepper` (:425).

The glossary anchors exist too:

- `**Released for response (Risk Assessment stage)**:` at `CONTEXT.md:13`, with its `_Avoid_` line at :15.
- `**Risk owner**:` at :17, with its `_Avoid_` line at :19.

None of the new items exists yet: no Phase 17 record, no "Round panel" or "Person picker" entry, and neither new glossary entry.

**Grep A (shared files), run from the repository root with `grep -rlE`:**

| Pattern | iam files | lms files |
| --- | --- | --- |
| **all of grep A** | **42 (exit 0)** | **33 (exit 0)** |
| `csrm-authorization` | 9 | 12 |
| catalogue | 13 | 5 |
| `served-operations` | 21 | 17 |
| `specification.json` | 12 | 11 |
| `conflict-reasons` | 0 | 0 |
| `eligible-person` or `isEligiblePerson` | 8 | 0 |
| `released-assessment-read` | 0 | 0 |
| `assessment-scope` | 0 | 0 |
| `strapi-http-harness` | 13 | 5 |
| `development-fixture-subjects` | 0 | 0 |
| `idambox-realm` | 10 | 4 |
| `seed-assessment-navigation-lifecycle` | 0 | 0 |
| `users?search` or `/v1/users` | 1 | 0 |

The single iam match for the people search is `iam/phases/02-…/02-06-SUMMARY.md:83`. It says the shared `/api/v1/users` search excludes services before applying its 20-person limit.

**Grep B (Phase 17's own names):** 0 files in both iam and lms (exit 1).

**Direct callers outside `apps/csrm` and `apps/backend/src/api/csrm-*`.** The only one is iam's `apps/backend/tests/iam-human-selectors.integration.test.ts`:

- it calls `GET /api/v1/users` at :73, :79, :162 and :171;
- it asserts **400** with `CSRM Risk reference is invalid.` and `CSRM ControlImplementation owner is invalid.` when a registered service is named as risk, treatment or control owner (:67-70, :116-140);
- it creates risks through `risk_assessments` routes.

Nothing in `packages/`, `docker/` or `scripts/` calls these routes; outside that test, the only hits are the catalogue's two URLs. lms has no caller.

**Phase 17's changes to shared files across all 19 plans, with the position each record must state:**

1. **People search** (17-04: `assessment-scope.ts`, `eligible-person.ts`, `risk-workflow.ts`, `csrm-risk.ts`).
   - Today it accepts 1 to 100 characters and only the `search` key (`assessment-scope.ts:691`). It returns 20 active users matched by `$containsi`, with registered services excluded (`risk-workflow.ts:386`).
   - Phase 17 raises the minimum to 2 characters and also excludes agent-role holders. **iam's registered-service exclusion stays.** Fields, limit and sort are unchanged.
   - The service identity is newly refused with 403. Today the Requestor, the analyst and the agent all hold this operation, and the matrix row at `authorization-matrix.ts:1941` is `everyIdentity(200)`. Use `everyPerson(200)` (:327).
   - Compatible for iam's caller, which sends terms of at least 2 characters as a human. lms has no caller.
2. **Owner writes** (17-05).
   - A registered service keeps today's 400 and its exact messages (iam's test depends on them).
   - An inactive user or the agent becomes 409 `OWNER_NOT_ELIGIBLE`.
   - The assigned analyst gets 409 `OWNER_IS_ASSIGNED_ANALYST`.
   - Only csrm's tests cover the inactive case.
3. **Widened assessment reads** (17-07 and 17-08: `released-assessment-read.ts`, `assessment-scope.ts`). `RequestorReleasedAssessmentDetail` is renamed `ParticipantAssessmentDetail`. That rename breaks any generated client, but csrm is the only reader: iam and lms have 0 references and no code that reads it.
4. **New refused-set members.** 17-04 adds the people search; 17-09 and 17-11 add the rounds read and the three response operations.
   - `serviceIdentityDenialMessage` (`csrm-authorization.ts:221-224`) has two message families today: notifications and exports. Its comment already says "Phase 17 next".
   - Each new group needs its own family and sentence. That is **new copy**, so the pilot approves it in the records.
   - Proposed sentences: "CSRM people search is refused to automation identities." and "CSRM responses are refused to automation identities."
5. **Catalogue** (17-04, 17-05, 17-08, 17-09, 17-11, 17-13, 17-14).
   - Each new Function is granted on both sides (the Function's `roleIds` and the role's `functionIds`), and never to the agent.
   - Existing FunctionApi descriptions change (17-04; 17-07 and 17-08 under D-65).
   - The design note takes index 15 (15 notes exist today).
6. **Conflict reasons** (17-03). Appended on both sides. The `reason` enums of the existing `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` (98 values each) are modified. iam and lms: 0 references.
7. **Specification and inventory.** Eleven plans change the specification and eight change the served inventory. New paths are additive and carry the bearer. Existing keys are modified by 17-03 (enums), 17-04 (the `search` parameter and its description) and the read widenings.
8. **The W-2 digest test** (`contract-catalogue.integration.test.ts:3058`, owned by iam and lms).
   - Before hashing, the test removes a closed `PHASE17_CONTRACT_DELTA`: additions by key, before-images for modified keys, and Phase 17's operations dropped from `servedHuman` after their bearer is asserted.
   - Both digests (`e8435422…`, `e35454762…`) and the count 129 stay unchanged.
   - The record states this change the way 19.1's record did (its change (1)).
9. **Harness** (17-02, 17-03, 17-07). Additive. 17-07's seventh matrix caller changes `MatrixExpectation`'s shape; 17-07's own lane must state that.
10. **Fixture subjects and realm** (17-02). Additive, apart from iam's digest pin (2.1).
11. **Security event log** (17-04). One additive event.
12. **`eligible-person.ts`** (17-04). A new export. `isEligiblePerson` itself is unchanged; 8 iam planning files reference it.

**Proposed Affected Workstreams content** (in the 19.1 form, `phase-19.1-notifications.md:293`):

- **`phase-17-response-rounds.md`.** csrm is the only reader of the three new types and the gate pair. Include greps A and B with their counts and exit statuses, re-run on the day the record is written. State positions 4 (response operations), 5, 6, 7, 8 and 9.
- **`phase-17-participant-read.md`.** The same greps. iam is affected through `iam-human-selectors.integration.test.ts`, which stays green unchanged under positions 1 and 2. State positions 3, 4 (people search), 11 and 12, plus the 17-02 exception facts (10).
- **Amendments** (each under `### Affected Workstreams`):
  - Phase 04: position 3.
  - Phase 16: the history sources `nomination` and `response`; `proposalItem` stays optional for `ai-run`. csrm only (iam and lms have 0 `risk-history` references).
  - Phase 12: the run operation and units. csrm only.
  - Phase 13 assignment: eligibility and the unassignment refusal. iam's registered-service exclusion (`request-assignment.ts:358`) is kept.
  - Phase 13 notes: the AI-input mark refusal. csrm only.
  - Phase 19: positions 1 and 4, quoting the exact literal `GET:/api/v1/users?search={query}` and the new sentences.
  - Phase 19.1: a registry row, an enum value and a parser value, with no schema change (`phase-19.1-notifications.md:70`).

## 3. M1 to M8 per plan

| Plan | M1 | M2 | M3 | M4 | M5 | M6 | M7 | M8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 17-01 | 1 (hard rule) | 2 | 2 | 5 (the executor writes approvals; old form; case-sensitive; 2026-10-01 in Task 1's verify; no Affected Workstreams) | 4 (base taken from `git log --grep`; literal `PHASE_17_BASE` ×3) | 2 (`! grep`) | n/a | 1 (`GET:/api/v1/users`) |
| 17-02 | 3 | 2 (the ledger is missing from Task 2's filter) | 2 | n/a | 1 (the Keycloak check is not base-relative) | 2 (suite and Playwright in the foreground) | 2 (Tasks 1 and 2) | 10 (`idp/` ×9; `navigation.ts`) |
| 17-03 | 4 | 1 | 2 | 1 (case-sensitive precondition) | 1 (the literal base word in the freeze) | 1 (suite) | 1 (Task 3) | 2 (error-schema names; append order) |
| 17-04 | 4 | 1 | 2 | n/a | 0 | 1 (suite) | 0 (`lint`) | 3 (the refused literal; the registered-service exclusion; the pickers) |
| 17-05 | 4 | 1 | 2 | n/a | 0 | 1 (suite) | n/a | 2 (`content-api-token`; the `proposalItem` rule) |

## 4. Findings

### Blockers

**A-B1 (17-02, Tasks 1 and 2): the Keycloak paths do not exist.**
- **Required property:** every changed file exists at the path the plan cites.
- **Evidence:** the plan names `idp/keycloak/import/idambox-realm.json` and `idp/README.md`. `idp/` does not exist; commit `d32bb257` moved it.
- **Fix:** use `docker/keycloak/import/idambox-realm.json` and `docker/README.md`. The README rows are at :253-258, :271-272 and :288, and the volume note is already at :292.

**A-B2 (17-02, Task 2): the plan edits an lms fixed input.**
- **Required property:** no CSRM plan edits an lms fixed visual input without an exception.
- **Evidence:** the plan edits `apps/csrm/e2e/helpers/navigation.ts:4`. `phase2-visual.manifest.json` lists that file as fixed, and `validateInputs` (:90) then fails.
- **Fix:** add `apps/csrm/e2e/helpers/persona-sign-in.ts` with `signInAsPersona`, and remove `navigation.ts` from the files list, the key_link and the acceptance criteria. 17-19's journey then uses the new helper.

**A-B3 (17-02 Task 2, 17-03 Task 3, 17-04 Task 2, 17-05 Task 3): long commands run in the foreground.**
- **Required property:** no foreground command runs longer than 9 minutes.
- **Evidence:** each task runs `pnpm --dir apps/backend test`, which takes about 50 minutes. 17-02 also runs `test:e2e`. None has a background rule.
- **Fix:** add a hard rule: "the executor runs that verify in the background per `.planning/workstreams/csrm/prompts/phase-executor-rules.md` 'Long commands' (a fresh log in `$S`, `echo "EXIT=$?" >> log`, foreground polls of at most 9 minutes)".

**A-B4 (17-02): the Keycloak path change has no exception record.**
- **Required property:** a Keycloak path change that other workstreams read has an exception the pilot reviews, and a base-relative path check.
- **Evidence:**
  - The plan writes no exception.
  - Its only check is `git log --grep='(17-02)'` over three config files.
  - iam's digest (`journey-seed.test.mjs:52`) and lms's `lms-token-binding.unit.test.ts:50` both read the realm.
- **Fix:**
  1. Record the exception in the summary, listing facts (a) to (f) from 2.1 and naming iam and lms.
  2. Read `BASE` from `17-PLAN-CHECK.md`, as in A-B6. 17-02 may commit before 17-01's summary exists.
  3. Add this acceptance check: `KC=$(git diff --name-only "$BASE"..HEAD -- docker/keycloak apps/backend/src/keycloak) && test "$(printf '%s\n' "$KC" | LC_ALL=C sort | tr '\n' ' ')" = "apps/backend/src/keycloak/development-fixture-subjects.ts docker/keycloak/import/idambox-realm.json "`.
  - The exception itself is the pilot's call.

**A-B5 (17-01 Tasks 1 to 3, and 17-03 Task 1's precondition): the approval lines and their checks break G-6.**
- **Required property:** the pilot writes every G-6 line, and every check accepts the canonical form (M4).
- **Evidence:**
  - Task 3 has the executor write the approvals.
  - Task 1's verify hard-codes `(2026-10-01)`, so it fails on an amendment correctly dated the day it is written.
  - No record or amendment has an Affected Workstreams section.
  - The artifact `contains:` values, Task 3 and 17-03's precondition all match `Approved by the pilot on` case-sensitively. The pilot's `Status: **approved by the pilot on …** (G-6)` fails that match.
- **Fix:**
  - Task 1 writes the canonical awaiting lines, dated `## Phase 17 amendment (YYYY-MM-DD): {title}` headings with `### Affected Workstreams`, and `## Affected Workstreams` in both records, as 2.2 describes. Its check becomes `grep -Eq '^## Phase 17 amendment [(][0-9]{4}-[0-9]{2}-[0-9]{2}[)]: '`.
  - Task 2 is where the pilot writes the approval lines.
  - Task 3 only checks:
    - `test -f "$R" && tr -d '*' < "$R" | grep -Eiq '^Status: approved by the pilot on [0-9]{4}-[0-9]{2}-[0-9]{2} [(]G-6[)]'`;
    - the amendment check, scoped by `sed -n '/^## Phase 17 amendment/,$p'`;
    - `test -z "$(grep "awaiting the pilot's approval (G-6)" "$R")"`.
  - 17-03's precondition and the artifacts use the same form.

**A-B6 (17-01 Tasks 1 and 2, 17-03 Task 1): base-relative checks have no recorded base.**
- **Required property:** every base-relative check reads a recorded `PHASE_17_BASE`.
- **Evidence:**
  - 17-01 derives the base from `git log --grep='(17-02)'` (:149).
  - The acceptance criteria pass the literal word `PHASE_17_BASE` to git (17-01 :213, :217, :246; 17-03 :162).
  - Nothing proves the contract surface is unchanged if 17-02 commits first (W-4).
- **Fix:**
  - Record `PHASE_17_BASE=861b3010` in `17-PLAN-CHECK.md`. It is HEAD, and no Phase 17 commit exists yet.
  - Give 17-01 this pre-approval check: `BASE=$(grep -oE '^PHASE_17_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/17-mitigation-response-and-residual-reassessment/17-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && CHANGED=$(git diff --name-only "$BASE"..HEAD -- docs/references 'apps/backend/src/api/*/content-types/*' apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json) && test -z "$CHANGED"`.
  - Copy `PHASE_17_BASE=861b3010` bare into `17-01-SUMMARY.md`, checked with `grep -qxE 'PHASE_17_BASE=[0-9a-f]+'`.
  - 17-03 uses the canonical `FROZEN=` form with its four sorted files.

**A-B7 (17-03 Task 3, 17-04 Task 2, 17-05 Task 3; W-2): the contract changes break the iam- and lms-owned digest test.**
- **Required property:** the digest test stays green without re-pinning.
- **Evidence:**
  - The test removes only `PHASE19_1_CONTRACT_DELTA` (:2951) before hashing (:3121, :3132). No Phase 17 plan lists the file.
  - Additions:
    - 17-03: `ReleaseForResponseNotReadyErrorResponse`, `ResponseIncompleteErrorResponse`, `ReleaseForResponseRequirementKey`.
    - 17-05: path `/v1/risk_assessments/{assessmentId}/risk_owners`; `RiskOwnerNominationRequest`, `-Result` and `-Response`; `function.risk_owners.nomination_api` and its `.api.01`; the `role.security_analyst` grant; design note 15.
  - Modifications:
    - 17-03: the `reason` enums of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`.
    - 17-04: the `search` parameter of `/v1/users` (`minLength` and description), and the descriptions of `function.risk_assessment_requests.new_request.api.04` and `function.risk_assessments.risk_assessment_details.api.11`.
  - 17-05's operation is a served human operation, so `USER_BEARER_OPERATION_COUNT` 129 fails.
- **Fix:**
  - 17-03 Task 3 adds the test file and a closed `PHASE17_CONTRACT_DELTA`, using the 19.1 pattern for additions.
  - It adds a closed before-image fixture of exactly the modified keys, copied from `$BASE` and restored before hashing.
  - It excludes Phase 17's operations from `servedHuman` after asserting their bearer.
  - 17-04 and 17-05 each extend the delta in the task that changes the contract.

**A-B8 (17-04 Tasks 1 and 2, 17-01 records): the refused-set literal is wrong.**
- **Required property:** the refused-set literal must be the operation string the policy checks.
- **Evidence:** the policy compares the route's operation (`csrm-authorization.ts:558`). For the people search that operation is `GET:/api/v1/users?search={query}` (`operations.ts:9`; `served-operations.json:1946`). The plans add `GET:/api/v1/users`, which never matches. The service identity is therefore not refused, and the matrix probe of `serviceAgent: 403` fails.
- **Fix:**
  - Add `"GET:/api/v1/users?search={query}"` to the policy and to its mirror (`authorization-matrix.ts:151`; the mirror test strips the query at :325-327).
  - Change the matrix row to `everyPerson(200)`.
  - Use the same literal in record 2 and the Phase 19 amendment.

**A-B9 (17-04 Task 1): the search loses iam's registered-service exclusion.**
- **Required property:** the hardened search must keep iam's registered-service exclusion.
- **Evidence:** the planned `findEligiblePeopleByName` excludes only agent-role holders. Today's search also excludes `registeredSourceServiceUserDocumentIds` (`risk-workflow.ts:387-390`), and iam's `iam-human-selectors.integration.test.ts:72-80` depends on that. `isEligiblePerson` (`eligible-person.ts:24`) also refuses `registeredSourceService`.
- **Fix:** exclude the union of the agent-role ids and `registeredSourceServiceUserDocumentIds(strapi)` through `$notIn`. Run `iam-human-selectors.integration.test.js` in Task 1's verify.

**A-B10 (17-05 Task 2): owner writes break iam's test.**
- **Required property:** owner writes must stay compatible with iam's test.
- **Evidence:** today a registered service is refused with 400 and fixed messages (`risk-workflow.ts:76-82`, `control-implementation-workflow.ts:122-127`). iam's test asserts exactly that (`iam-human-selectors.integration.test.ts:67-70` and `:116-140`). The plan changes the refusal to 409 `OWNER_NOT_ELIGIBLE`.
- **Fix:** keep the registered-service check first, with its 400 unchanged. Use 409 `OWNER_NOT_ELIGIBLE` only for an inactive user or the agent. Run the iam test in Task 2's verify. The alternative, changing iam's test, needs iam's approval, which the pilot would have to obtain.

**A-B11 (17-05 Tasks 1 and 3; W-3): the new route uses the wrong auth strategy.**
- **Required property:** every new human route must authenticate with the shared bearer.
- **Evidence:** the plan registers the route with the `content-api-token` strategy, which no route in `src` uses. `csrm-assessment.ts` uses `idambox-keycloak` 15 times.
- **Fix:** register `auth: { strategies: ["idambox-keycloak"] }` with the two policies, in the form `csrm-notification/routes/notifications.ts` uses. Give the operation `security: [{ idamboxKeycloakBearer: [] }]` in the specification.

**A-B12 (17-04 Task 3): the people pickers.**
- **Required property:** every person picker follows the two-letter rule, and no non-person picker changes.
- **Evidence:**
  - The acceptance grep `search: z.string().trim().min(1)` also matches the Control search (`assessment-actions.ts:109`) and the shared relation schema (`risk-actions.ts:65-68`, which covers owners, assessments, systems and assets).
  - The risk register's owner `RelationPicker` (in `risk-register-filters.tsx` and `risk-detail-editor.tsx`) is not in the plan's files. Once the server requires two letters, a one-letter search there returns 400, which the picker shows as "Relation search is unavailable. Try again."
  - `OwnerCombobox` is also used by `administration-form.tsx:21`.
- **Fix:**
  - Apply the two-letter minimum only when `kind === 'owners'`, and leave the Control schema alone.
  - Add the owner `RelationPicker` call sites and their tests to the plan.
  - Point the acceptance grep at `activeUserSearchInputSchema` and the owners branch by name.

### Warnings

- **A-W1 (all five plans, M1).** Every verify uses the `/c/ProgramData/nvm/v24.19.0` preamble. Use the canonical preamble and hard rule instead.
- **A-W2 (all five plans, M3).** The "Written ahead … `e7d0620`" headers are stale. Restate them at `861b3010`.
  - Today's baselines: Strapi 3,298 passed and 17 skipped; web 6,777.
  - 13-07, 10-13 and 19.1-07 landed with the names these plans cite.
- **A-W3 (17-01 Task 3, 17-02 Task 2 and all the hard rules, M2).** The clean-tree check does not allow for the ledger. Use the canonical filter and hard rule.
- **A-W4 (17-01 Task 3, M6).** It uses `! grep … || exit 1` twice. Use `test -z "$(grep …)"` after a `test -f`.
- **A-W5 (17-02 Tasks 1 and 2, 17-03 Task 3, M7).** Run `node scripts/lms/check-semantic-styles.mjs` after `typecheck`.
- **A-W6 (17-03 Task 3).** Appending the new reasons breaks the "Phase 19 closes the list" assertions on both sides (`conflict-reasons.unit.test.ts:225-228`, and the web `conflict-reasons.test.ts:138`).
  - Replace them with a Phase 17 closing assertion.
  - The "request workflow" and "assignment" error schemas the plan cites do not exist. Only `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` carry the reason enum.
- **A-W7 (17-04 Task 1, records).** `serviceIdentityDenialMessage` (`:221-224`) would refuse the people search in export wording (BE2-06).
  - Add a people-search branch, and map it in `authorization-policy.unit.test.ts:854-856` (add that file to the plan).
  - The new sentence is new copy, so the pilot must approve it.
- **A-W8 (17-04 Task 1).** The event name `csrm.people.search` breaks Phase 14's convention: lines start with the `csrm.security_event` prefix (`security-event-log.ts:19`), event names look like `export.completed`, and `SECURITY_EVENT_LEVELS` is a typed Record (:124).
  - Recommend naming the event `people.search`, with its own union member and level. That is the pilot's decision; if the pilot keeps the original name, the record must state it.
- **A-W9 (17-02 Task 1).** Riley needs the claimed-fixture seed (`seed-csrm-data.ts:1126-1157`), not `reconcile`.
- **A-W10 (17-05 Task 1).** "proposalItem exactly when the source is `response`" breaks `ai-run`, which may carry an optional `proposalItem` (`risk-history.ts:135-136`).
  - State it as: required for `response`, optional for `ai-run`, refused otherwise.
  - Require `batchId` only for `nomination`.
- **A-W11 (17-05 Task 3).**
  - Grant the Function on the role side as well (`role.security_analyst.functionIds`).
  - Add `contract-catalogue.integration.test.ts` to the files, since the action edits it.
- **A-W12 (17-05 Task 1).** The human-only refusal of nomination falls through to the questionnaire-governance default (`:253`).
  - Add a branch with its own sentence.
  - The new sentence is new copy for the record.
- **A-W13 (`17-VALIDATION.md` :117-130).** These rows mirror the old verifies. Update them along with the fixes.

### Info

- **A-I1 (W-9).** The fixes rename the refused literal and possibly the event and the helper. Tell the 17.1 check.
- **A-I2 (W-8).** The client additions are negligible, so the route budgets hold.
- **A-I3 (17-03).** In `LC_ALL=C` order, `csrm-assessment-round/` sorts before `csrm-assessment/`. Write the exact string.
- **A-I4 (17-02 Task 2).** Use `GET /api/v1/me/access?application=csrm`.

```yaml
issues:
  - {plan: "17-02", dimension: drift, severity: blocker, required_property: "Every changed file exists at its cited path", description: "idp/ paths do not exist; the realm is docker/keycloak/import/idambox-realm.json and the README is docker/README.md", fix_hint: "Replace both paths"}
  - {plan: "17-02", dimension: cross_workstream, severity: blocker, required_property: "No CSRM plan edits an lms fixed visual input without an exception", description: "Task 2 edits apps/csrm/e2e/helpers/navigation.ts, which is a fixed input", fix_hint: "Add a new persona-sign-in.ts helper instead"}
  - {plan: "17-02,17-03,17-04,17-05", dimension: verify_command_sanity, severity: blocker, required_property: "No foreground command runs longer than 9 minutes", description: "The full Strapi suite and test:e2e run in the foreground", fix_hint: "Add the background hard rule from phase-executor-rules.md"}
  - {plan: "17-02", dimension: context_compliance, severity: blocker, required_property: "A Keycloak path change has an exception the pilot reviews and a check relative to the base", description: "No exception exists; the iam digest and an lms test read the realm; the check uses git log --grep", fix_hint: "Record exception facts (a) to (f); require the KC diff from BASE to equal the two files"}
  - {plan: "17-01,17-03", dimension: approval_flow, severity: blocker, required_property: "The pilot writes the G-6 lines and the checks use the canonical form", description: "The executor writes the approvals; 2026-10-01 is hard-coded; no Affected Workstreams sections; the greps are case-sensitive", fix_hint: "Use the canonical M4 lines and checks"}
  - {plan: "17-01,17-03", dimension: dependency_correctness, severity: blocker, required_property: "The base comes from a recorded PHASE_17_BASE", description: "The base is computed with git log --grep; the literal word PHASE_17_BASE is passed to git", fix_hint: "Record PHASE_17_BASE=861b3010 in 17-PLAN-CHECK.md and capture it before the checks run"}
  - {plan: "17-03,17-04,17-05", dimension: cross_workstream, severity: blocker, required_property: "The iam and lms digest test stays green without re-pinning", description: "The plans add and modify specification and catalogue keys with no PHASE17_CONTRACT_DELTA, and the bearer count grows", fix_hint: "Add a closed delta with before-images and a servedHuman exclusion"}
  - {plan: "17-04,17-01", dimension: key_links_planned, severity: blocker, required_property: "The refused literal equals the policy operation", description: "GET:/api/v1/users never matches GET:/api/v1/users?search={query}", fix_hint: "Use the full literal; set the row to everyPerson(200)"}
  - {plan: "17-04", dimension: cross_workstream, severity: blocker, required_property: "The search keeps excluding registered services", description: "findEligiblePeopleByName drops the exclusion, so the iam test at :72 fails", fix_hint: "Exclude the union of both sets; run the iam test"}
  - {plan: "17-05", dimension: cross_workstream, severity: blocker, required_property: "Owner writes stay compatible with the iam test", description: "Registered services change from 400 to 409", fix_hint: "Keep the existing 400 check first"}
  - {plan: "17-05", dimension: claude_md_compliance, severity: blocker, required_property: "New human routes use idambox-keycloak", description: "The new route uses content-api-token", fix_hint: "Use idambox-keycloak and add bearer security"}
  - {plan: "17-04", dimension: requirement_coverage, severity: blocker, required_property: "Every person picker follows the rule and no other picker changes", description: "The acceptance grep forces a minimum of 2 on the control and relation searches; the owner RelationPicker is missing", fix_hint: "Apply the minimum to owners only; add the call sites"}
  - {plan: "17-01..17-05", dimension: verify_command_sanity, severity: warning, required_property: "No verify names a host Node path", description: "The ProgramData preamble appears in every verify", fix_hint: "Use the canonical preamble"}
  - {plan: "17-01..17-05", dimension: drift, severity: warning, required_property: "Headers name the current HEAD", description: "The headers still cite e7d0620", fix_hint: "Restate them at 861b3010"}
  - {plan: "17-01,17-02", dimension: verify_command_sanity, severity: warning, required_property: "The clean-tree filter accepts the ledger", description: "The ledger is left out of the filter", fix_hint: "Use the canonical M2 filter"}
  - {plan: "17-01", dimension: verify_command_sanity, severity: warning, required_property: "No check uses a bare ! grep", description: "Task 3 has two", fix_hint: "Use test -z"}
  - {plan: "17-02,17-03", dimension: claude_md_compliance, severity: warning, required_property: "The style check runs after typecheck", description: "The style check is missing", fix_hint: "Run check-semantic-styles.mjs"}
  - {plan: "17-03", dimension: drift, severity: warning, required_property: "The parity tests stay valid", description: "The Phase 19 test closes the list; the plan names schemas that do not exist", fix_hint: "Add a Phase 17 closing assertion"}
  - {plan: "17-04", dimension: context_compliance, severity: warning, required_property: "Each refusal set family has its own sentence", description: "The refusal falls back to export wording", fix_hint: "Add a people search branch; the pilot approves the copy"}
  - {plan: "17-04", dimension: pattern_compliance, severity: warning, required_property: "The event name follows Phase 14", description: "csrm.people.search does not follow it", fix_hint: "Use people.search"}
  - {plan: "17-02", dimension: cross_workstream, severity: warning, required_property: "A persona that carries a subject uses the claimed-fixture seed", description: "The plan uses a plain reconcile", fix_hint: "Use the claimed-fixture logic the Jane and Bob seeds use"}
  - {plan: "17-05", dimension: data_contracts, severity: warning, required_property: "ai-run keeps its optional proposalItem", description: "The plan requires proposalItem exactly when the source is response", fix_hint: "Require it for response only"}
  - {plan: "17-05", dimension: key_links_planned, severity: warning, required_property: "The new Function is granted on both catalogue sides", description: "The role functionIds are not updated and the test file is not listed", fix_hint: "Add both"}
  - {plan: "17-05", dimension: context_compliance, severity: warning, required_property: "The human-only refusal has its own sentence", description: "It falls back to the governance default", fix_hint: "Add a nomination branch"}
  - {plan: "17-VALIDATION", dimension: nyquist_compliance, severity: warning, required_property: "The rows match the verifies", description: "The rows are stale", fix_hint: "Update them"}
  - {plan: "17-01..17-05", dimension: drift, severity: info, required_property: "Renames are announced", description: "The literal, the event and the helper change name", fix_hint: "Tell the 17.1 check"}
  - {plan: "17-02,17-04", dimension: scope_sanity, severity: info, required_property: "The route budgets hold", description: "The additions are negligible", fix_hint: "None"}
  - {plan: "17-03", dimension: verify_command_sanity, severity: info, required_property: "The freeze list is exact and sorted", description: "The sort order differs", fix_hint: "Use the LC_ALL=C string"}
  - {plan: "17-02", dimension: verify_command_sanity, severity: info, required_property: "The query is explicit", description: "/me/access is called without the application parameter", fix_hint: "Add ?application=csrm"}
```

## 5. What still holds at HEAD

- **Shared helpers:**
  - `isEligiblePerson` and `SECURITY_ANALYST_AGENT_ROLE_NAME` (`eligible-person.ts:24`, `:5`).
  - `withRequestLock` (`request-lock.ts:49`).
  - `assertAssessmentEditable`, `withAssessmentLock` and `withMutableAssessmentMutation` (`assessment-workflow.ts:170`, `:565`, `:592`).
  - `isActiveRisk` (`active-risk.ts:20`).
  - The readability helpers in `released-assessment-read.ts` (`:109`, `:137`, `:160`, `:176`).
- **Risk history:** `RISK_HISTORY_SOURCES` is `["analyst","ai-run"]` (`risk-history-changes.ts:32`). The history entity already has `batchId` and `proposalItem`, so 17-05 needs no schema change. `recordRiskHistory` is at `risk-history.ts:183`.
- **Reasons:** `REQUEST_UNASSIGNED` and `NOT_ASSIGNED_ANALYST` exist only in `request-assignment-policy.ts` (`:111`, `:113`). `ASSESSMENT_NOT_RELEASED` and `RISK_WITHDRAWN` exist on both sides.
- **Matrix:** the refused set (`csrm-authorization.ts:177`) and its mirror (`authorization-matrix.ts:151`) have an equality guard. `everyPerson` exists (`:327`).
- **People search:** the spec declares `/v1/users` with `minLength` 1 and `maxLength` 100, responses 200, 400 and 403, and the bearer. The parser already refuses any extra key.
- **Security event log:** `logSecurityEvent` exists (`security-event-log.ts:298`).
- **Records and direction:**
  - The four direction anchors, both glossary anchors and all seven amended records exist.
  - There are 15 design notes, so the Phase 17 note will be index 15.
  - Every file listed under "read first" in 17-02 to 17-05 exists.

## 6. Drifted anchors (old → today)

- **Realm import:** `idp/keycloak/import/idambox-realm.json` → `docker/keycloak/import/idambox-realm.json`. **README:** `idp/README.md` → `docker/README.md`.
- **Refused-set member:** `GET:/api/v1/users` → `GET:/api/v1/users?search={query}`.
- **Route auth:** `content-api-token` → `idambox-keycloak`.
- **Error schemas:** "the request workflow error schema and the 13-03 assignment error schema" → `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` only.
- **Search exclusions:**
  - The search filters on active users → it now also excludes registered services (`risk-workflow.ts:387`).
  - The owner paths refuse registered services with 400 (`risk-workflow.ts:76`, `control-implementation-workflow.ts:122`).
- **People pickers:** `OwnerCombobox` only → plus the owners `RelationPicker` (`risk-actions.ts:65-81`) and `assessment-service.ts:585`.
- **Base derivation:** `git log --grep` → `PHASE_17_BASE=` read from `17-PLAN-CHECK.md`, then from `17-01-SUMMARY.md`.
