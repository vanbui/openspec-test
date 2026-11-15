# Phase 17 plan check, iteration 2: lane B (17-06 to 17-10)

- **Lane:** B. **Plans:** 17-06 (guard owner rule, assignment, seeds), 17-07 (participant read, seventh matrix caller), 17-08 (My risk assessments, exports, stage family), 17-09 (release for response, close round), 17-10 (lifecycle, holder, queue, Phase 11 and 13 copy).
- **HEAD:** `861b3010` (branch `csrm`, clean). **Date:** 2026-10-26. Read-only; no suite, build or server run.
- **Verdict: ISSUES FOUND. 6 BLOCKER, 13 WARNING, 6 INFO.**

## 1. Deterministic probes

- Brief section 7 holds for these plans: 16 `<automated>` commands (17-06 x3, 17-07 x3, 17-08 x3, 17-09 x3, 17-10 x4), all `bash -n` clean, structure and frontmatter valid.
- Marker counts (`$S/17-digest.txt`, confirmed): ProgramData 9/9/9/9/12 (3 per verify); `e7d0620` 1 each; "Written ahead" 2 each; `! grep` 0; `PHASE_17_BASE` 0/0/1/0/0; ledger 0 everywhere; `check-semantic-styles` 0 everywhere. The full Strapi suite runs in 17-06/07/08/09 and `test:e2e` in 17-06 and 17-10.
- Every test file the verifies run either exists today or is created by the plan. Existing: `risk-register-seed.integration`, `assessment-workflow.integration`, `risk-curation.integration`, `request-assignment.integration` and `.unit`, `exports.integration`, `notification-readability.integration`, `risk-proposals.integration`, `request-lifecycle.unit`, `my-requests.integration`, `review-queue-buckets.integration`, `request-status-summary.integration`, `review-queue.unit`, `request-workflow.integration`, web `contract-operation-chain.test.ts`. Created: `assessment-guard.unit`, `risk-owner-rules.integration`, `participant-read.integration`, `assessment-participation.integration`, `response-rounds.unit` and `.integration`.
- Every Playwright spec these plans run is in the mobile `testMatch` today: `apps/csrm/playwright.config.ts:206` requestor-request-workflow, `:208` risk-register-workflow, `:210` navigation-and-home, `:211` review-lists, with grep `@journey`. So "both widths" holds with no config edit (W-1 ruling 2 respected).
- No plan in this lane edits a fixed lms input or adds a CSS file. 17-10's copy change does break a fixed input it cannot edit (B-B4).

## 2. Lane questions, answered

**17-06.** Phase 16's one guard is `assertAssessmentEditable` (`assessment-workflow.ts:170`). Today it refuses a blank actor (400), then calls `assertMutableAssessment` (`:151`, called at `:174`). Its doc comment (`:158-168`) already reserves G-11's rule and 17.1's lock for this spot.

`isAssessmentEditable` (`:178`) is the guard wrapped to return false on a 409, so it checks the actor too. That is why the plan has to cut it back to the record-level checks, and the plan says so.

Guard callers:
- `withMutableAssessmentMutation` (`:592`, guard at `:607`);
- `releaseAssessment` (`:677`, guard at `:688`);
- enqueue in `risk-proposal-workflow.ts:192`;
- the job lapse at `:263` (`isAssessmentEditable` with `job.initiatingAnalystDocumentId`).

`assessmentReleasePopulate` (`:518`) loads `risks.riskOwner`.

Phase 13 today:
- `isEligibleAssignee(user, request)` is at `request-assignment-policy.ts:43`. It composes iam's `isEligiblePerson`, which the plan leaves unchanged, and its comment at `:36` reserves the G-11 exclusion.
- It has three callers: `request-assignment.ts:257` (assign), `:376` (assignable list), and `assertAssignedAnalyst` (`request-assignment-policy.ts:148`).
- `ASSIGNMENT_REQUIRED` already exists for released requests (`request-assignment.ts:262`), inside `withRequestLock` (`:239`).
- The note AI-input mark is the `changesAiInputs` flag on note create (`request-notes.ts:94`, `:276` `canMarkAiInputs`, `:285` `parseNoteCreate`). It is not a separate action (I-3).

Seeds:
- `seed-risk-register-workflow.ts:129-130, :184-185` and `seed-analyst-insights.ts:241-242` name Bob or the analyst as risk and treatment owner. The plan's acceptance grep matches exactly those lines.
- `seed-questionnaire-workflow.ts` holds no `riskOwner`, so W-1 is untouched.
- The spec filters `risk-register-workflow.spec.ts:533-534` use the Bob Doe option for `riskOwner` and `treatmentOwner`, so the plan's Jane Doe anchor fits.
- Phase 13's unit cases (`request-assignment.unit.test.ts:58-66`) call `isEligibleAssignee` with two arguments (I-2).

**17-07.** `released-assessment-read.ts` today has:
- `AssessmentViewer`, kind `requestor` (`:31`);
- `RELEASED_ASSESSMENT_FILTERS` (`:50`);
- `whereReleasedAssessmentReadable` (`:109`, with the requestor link hard-coded at `:118-123`);
- `readableAssessmentFilters` (`:137`);
- `isReadableReleasedAssessment` (`:160`);
- `findReadableReleasedAssessment` (`:176`).

Callers:
- the controller: `csrm-assessment.ts:193` `requestorViewer`, `:361` detail, `:463-471` rating summary, `:482` risks, `:503` control implementations, `:532-539` export;
- `assessment-scope.ts:182` (My list) and `:525`;
- `export-views.ts:920`;
- `notification-repository.ts:237` (19.1's `requestor` part, `assessment-released`).

**Notification readability stays right under the planned recomposition.** `whereRequestorPartReadable` (`notification-repository.ts:226`) already ANDs `requestorLinkNames(callerRowId)`. For a Requestor, the participant predicate equals today's rule (own request, gated or legacy-released). So readable-and-released never widens the `requestor` part. The rename of kind `requestor` breaks callers outside the plan's file list (W-B1).

Spec: `AssessmentDetailGetResponse.data` is a `oneOf` of `AnalystAssessmentDetail` and `RequestorReleasedAssessmentDetail`, with discriminator mapping `requestor`. `AssessmentRiskListItem` is the one list item both actors use (its description: "the read both actors' released views render"). There is no "Requestor risk list item schema" (W-B3).

Web:
- `assessment-schema.ts:564` (`RequestorReleasedAssessmentDetail` type);
- `assessment-service.ts:175-181` (parity registry entries, branch `RequestorReleasedAssessmentDetail`) and `:501` (`getReleasedAssessment`);
- `released-assessment-report.ts:38` (`cache(getReleasedAssessment)`);
- the page `apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx` exists.

Matrix: six callers today. `MatrixActor` (`authorization-matrix.ts:28`) is owner, other, analyst, serviceAgent, noIdentity, noToken.
- `MatrixExpectation` (`:235`) has `noToken?` optional.
- Helpers: `everyIdentity`, `everyPerson`, `humanAnalystOnly`, `analystAndAgent` (`:323-339`).
- `ProvenanceActor` (`helpers/matrix-provenance.ts:14-23`) maps by identity regex.
- The harness identities type is at `authorization-matrix.ts:334`.

Adding `riskOwner` touches all of these plus `strapi-http-harness.ts`, and all are in the plan's files. The 17.1 names `findReadableAssessment` and `isReleasedAssessment` are kept (W-9; nothing renamed).

**17-08.**
- **Existing keys it modifies.** Catalogue: the descriptions of `function.risk_assessments.risk_assessment_details_read_only.api.01` and `function.risk_assessments.my_risk_assessments.api.01` and `.api.02`. Spec: operations `assessment-workflow/get-my-released-risk-assessments` and `assessment-workflow/export-my-released-risk-assessments` (new filter parameters), and the list item schemas (`AssessmentSummary` / `AssessmentListResponse` items).
- Both vocabulary copies are byte-identical today (`cmp` silent).
- `FAMILY_PARITY` (`apps/csrm/src/features/exports/export-vocabulary.test.ts:29-40`) requires the label families to equal the web mappings key for key (`:81`). So `labels.stage` needs a matching entry in a file the plan does not list (W-B6).
- `status-badge.tsx` and its test exist.
- The copy guard's allow-list (`interface-copy-guard.test.ts:722-747`) does not cover `status-badge.tsx` or the vocabulary JSON.

**17-09.**
- `response-rounds.ts` is new.
- Release readiness is `projectReleaseReadiness` (`assessment-workflow.ts:358`) and `validateReleaseReadiness` (`:418`); the spec has `ReleaseReadiness*` schemas.
- The operations file is `apps/backend/src/api/csrm-assessment/operations.ts`.
- Routes use `auth: { strategies: ["idambox-keycloak"] }` with `policies(...)` (`routes/csrm-assessment.ts:13-16`, `:34-92`).
- `HUMAN_ANALYST_ONLY_OPERATIONS` is at `csrm-authorization.ts:147` and `SERVICE_IDENTITY_REFUSED_OPERATIONS` at `:177`. The matrix mirror is at `authorization-matrix.integration.test.ts:288` and `:322`.
- `served-operations:write` exists (`apps/backend/package.json:15`).
- Phase 13's source assertion is `request-assignment.unit.test.ts:222-228`, a substring check for `request-assignment-policy` over `csrm-assessment`.
- **The `response-requested` emission is in 17-12** (17-12-PLAN `:108`, inside `openResponseRound`). 17-09 emits nothing, so the two plans agree.
- **The round lock in the one guard** is planned as an attached fact read by the loaders. That fails open (W-B7).

**17-10.**
- `REQUEST_LIFECYCLE_STEPS` has eight steps (`request-lifecycle.ts:14-18`). `holderFor(key)` is at `:34`. `RequestHolder` (`:9`) has no `participants`. "Step 7 of 9" is correct for the inserted step.
- The web `requestHolders` (`request-domain.ts:25`) and `requestHolderPresentation` (`:298`) feed the export parity (B-B5).
- The stepper is a client component (`request-lifecycle-stepper.tsx:1`) on `/app/requests/[documentId]/page.tsx` (W-B10).
- The Home section copy lives in `requestor-home-presentation.ts:88`.
- "Awaiting Requestor" is in `assessment-list.tsx:227` and also in `analyst-dashboard-presentation.ts:303, :313` and their tests.
- The specs do not hold the old copy where the plan says (B-B4).
- The new copy is in the approved 17-UI-SPEC (status approved; UI-D14 `:776`, UI-D15 `:777`, section 14.2 `:577-580`, U6). 17-UI-SPEC does not word the "With others" partial-failure alert; today it reads "We couldn’t load requests with the Security Analyst".

## 3. M1 to M8 per plan

| Plan | M1 host Node path | M2 ledger filter | M3 stale header | M4 approval | M5 base | M6 long cmd | M7 tokens / style check | M8 drift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 17-06 | 3 | 1 (T3) | 1 | 0 | 0 | 1 (T3: suite + Playwright) | n/a | 1 (I-1) |
| 17-07 | 3 | 0 | 1 | 0 | 0 | 1 (T3 suite) | 1 (T1 web, no style check) | 3 (W-B1, W-B2, W-B3) |
| 17-08 | 3 | 0 | 1 | 0 | 1 (T3 acceptance, literal PHASE_17_BASE) | 1 (T3 suite) | 1 (T2 status-badge, no style check) | 1 (W-B6) |
| 17-09 | 3 | 0 | 1 | 0 | 0 | 1 (T3 suite) | 0 | 0 |
| 17-10 | 4 | 1 (T4) | 1 | 0 | 0 | 1 (T4 Playwright x3) | 2 (stepper tokens; T1 no style check) | 3 (B-B4, W-B9) |

No plan in this lane passes vacuously through `! grep`, `grep -F -i` or an unchecked base, apart from B-B6.

## 4. Findings

### BLOCKERs

**B-B1. [W-2] The contract digest test fails on every spec or catalogue change these plans make (17-06 T3 by inheritance, 17-07 T3, 17-08 T3, 17-09 T3; 17-10 changes keys but runs no suite).**
- **Required property:** every Phase 17 spec and catalogue change sits in a closed `PHASE17_CONTRACT_DELTA` that `contract-catalogue.integration.test.ts` removes before hashing. Additions are stripped by key. Modified or removed existing keys get their before-images restored from a closed fixture copied from `PHASE_17_BASE`. New served human operations are left out of `servedHuman` and the 129 count, and their bearer is checked as the `PHASE19_1_USER_BEARER_*` checks do.
- **Evidence:** the test "IAM root SCIM contract is additive …" (`apps/backend/tests/contract-catalogue.integration.test.ts:3058`) pins `digest(legacy)` at `:3121` and `digest(preserved)` at `:3132`, and `USER_BEARER_OPERATION_COUNT` 129 at `:3110`. Only `PHASE19_1_CONTRACT_DELTA` (`:2951`) is removed first. No Phase 17 plan names a `PHASE17_CONTRACT_DELTA` (grep over the phase directory finds nothing). Every verify that runs `pnpm --dir apps/backend test` therefore fails on a correct implementation.
- **Keys per plan:**
  - **17-06:** no contract change, but its T3 suite already fails on 17-03, 17-04 and 17-05's changes.
  - **17-07:**
    - adds schemas `AssessmentStage`, `ParticipantPart`, `ParticipantRequestSummary`, `ParticipantRoundSummary`, `ParticipantAssessmentDetail`;
    - modifies `AssessmentDetailGetResponse` (oneOf and discriminator) and `AssessmentRiskListItem` (`beingPrepared`, nullability);
    - removes `RequestorReleasedAssessmentDetail`, an existing key that needs its before-image.
  - **17-08:**
    - modifies existing operations `assessment-workflow/get-my-released-risk-assessments` and `assessment-workflow/export-my-released-risk-assessments` (filter parameters), the list item schemas (`AssessmentSummary.stage`; the My item fields), and `assessment-workflow/get-my-risk-assessment-rating-summary` if its shape changes;
    - modifies the FunctionApi descriptions `function.risk_assessments.risk_assessment_details_read_only.api.01` and `function.risk_assessments.my_risk_assessments.api.01` and `.api.02`.
  - **17-09:**
    - adds paths `/v1/risk_assessments/{assessmentId}/response_rounds` and `/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close`;
    - adds schemas `ResponseRoundOpenRequest`, `ResponseRound`, `ResponseRoundResponse`, `AssessmentParticipant`, `ResponseRoundsSummary`, `ReleaseForResponseReadiness`, `ViewerParticipation`;
    - adds Function `function.response_rounds.manage_api` with `.api.01` and `.api.02`, the `role.security_analyst` grant, and the Phase 17 design note if this plan writes it;
    - modifies `AnalystAssessmentDetail` and the `ReleaseReadiness*` key enum;
    - adds two served human operations, which take the bearer set past 129.
  - **17-10:** modifies `AssessmentRequestLifecycleStep` (state `skipped`), `AssessmentRequestLifecycleNextAction`, `MyRequestItem` (holder enum), `MyRequestHolderCounts` (`participants`), and the My requests list and export `holder` parameter enums.
- **Fix:** the plan that first changes the contract (17-03, lane A) creates `PHASE17_CONTRACT_DELTA` with a missing-key check, the two stripping helpers and a before-image fixture (for example `apps/backend/tests/fixtures/phase17-contract-before.json`, holding exactly the modified keys copied from the base). 17-07, 17-08, 17-09 and 17-10 each add the keys listed above to the delta and fixture in the same commit as their spec change, and each verify runs `contract-catalogue.integration.test.js` by file. The digests are never re-pinned (19.1 ruling 3). **Pilot:** confirm that deleting `RequestorReleasedAssessmentDetail` from a spec iam and lms read is acceptable with an Affected Workstreams note in the participant-read record (recommended; lane A owns the record).

**B-B2. [M6] Verifies run the roughly 50-minute Strapi suite and Playwright in the foreground (17-06 T3, 17-07 T3, 17-08 T3, 17-09 T3, 17-10 T4).**
- **Required property:** no foreground command runs longer than 9 minutes. A plan whose verify runs the suite or Playwright says, in a hard rule, that the executor runs it in the background per `prompts/phase-executor-rules.md` "Long commands".
- **Evidence:** `pnpm --dir apps/backend test` at 17-06:199, 17-07:240, 17-08:225 and 17-09:225; `pnpm --dir apps/csrm test:e2e` at 17-06:199 and 17-10:249. None of the five plans' hard rules mentions background running.
- **Fix:** add the canonical hard rule: a fresh log in `$S`, `echo "EXIT=$?" >> log`, foreground polls of at most 9 minutes.

**B-B3. [M1] All 16 verifies name the host Node path.**
- **Required property:** no verify names a host Node path; each starts with the canonical Node 24.19+ and pnpm preamble, and the plan carries the canonical hard rule.
- **Evidence:** every verify starts `export PATH="/c/ProgramData/nvm/v24.19.0:$PATH" && pnpm() { /c/ProgramData/nvm/v24.19.0/node ... }`: 17-06:141/171/199, 17-07:177/209/240, 17-08:163/196/225, 17-09:163/195/225 and 17-10:164/193/224/249.
- **Fix:** use brief section 4 M1's preamble and hard-rule sentence.

**B-B4. [M8, W-1] 17-10 Task 4 changes and runs the wrong specs. The Home rename breaks specs it does not run, one of them a fixed lms input.**
- **Required property:** every spec that asserts copy 17-10 changes is named, changed and run. No fixed lms input changes without an lms exception at its exact digest.
- **Evidence:**
  - `Step 2 of 8` is in `apps/csrm/e2e/request-relationship-states.spec.ts:245, :271, :290, :297` (test `UX08_PHONE_STEPPER`, `:229`), not in `requestor-request-workflow.spec.ts`. That file has no "Step n of" text, so its acceptance ("contains Step 2 of 9") cannot be met honestly.
  - `review-lists.spec.ts` holds no "Awaiting Requestor", so its acceptance ("contains Awaiting the business") would mean adding an assertion.
  - The Home region "With the Security Analyst" is asserted in `accessibility.spec.ts:255`, `request-pick-up.spec.ts:664`, `requestor-request-workflow.spec.ts:361` and `navigation-and-home.spec.ts:229-275`.
  - It is also asserted in `design-system-conformance.spec.ts:207-209`, with the alert text "We couldn’t load requests with the Security Analyst". That file is a **fixed** input in `apps/csrm/e2e/phase2-visual.manifest.json` (`:264`), and `scripts/lms/verify-visual-evidence.mjs` `validateInputs` (`:90`) fails on any edit to it.
  - The Task 4 fallback grep (Awaiting Requestor, "of 8", With the Security Analyst) would steer the executor into editing that fixed file. It also matches holder labels that legitimately stay (`review-lists.spec.ts:212-296`, holder `analyst`).
- **Fix:**
  - Name the real anchors:
    - `request-relationship-states.spec.ts` for the step count;
    - `navigation-and-home.spec.ts`, `requestor-request-workflow.spec.ts:361`, `accessibility.spec.ts:255` and `request-pick-up.spec.ts:664` for the Home region.
  - Run them all in Task 4. request-relationship-states and accessibility are desktop-only and set their own viewport.
  - Drop review-lists from the step and queue anchors.
  - Restrict the fallback grep to the Home region name.
  - **Pilot decision** for `design-system-conformance.spec.ts:207`. Recommendation: lms records an exception at the new digest, and 17-10's summary records the change for the pilot to pass to lms, as ruling 4 does for `globals.css`. Keeping the accessible name "With the Security Analyst" would contradict UI-D14.

**B-B5. [17-10, data contract] The new `participants` holder breaks Phase 19's export label parity and leaves the My requests export printing a raw code.**
- **Required property:** after 17-10, the `requestHolder` label family in both vocabulary copies equals `requestHolderPresentation`, and the export words every holder.
- **Evidence:**
  - `FAMILY_PARITY.requestHolder = labelsOf(requestHolderPresentation)` (`apps/csrm/src/features/exports/export-vocabulary.test.ts:37`) must equal `labels.requestHolder` (`:81-83`).
  - Both copies hold only `requestor`, `analyst` and `none` (`apps/csrm/src/features/exports/export-vocabulary.json:19`).
  - `exportLabel` falls back to the raw value (`apps/backend/src/csrm/exports/export-vocabulary.ts:289-292`), so the export would print "participants".
  - 17-10 lists neither vocabulary copy, and none of its verifies runs `src/features/exports`.
- **Fix:** add both `export-vocabulary.json` copies to 17-10 Task 3, with `participants` worded "With other participants". Add `cmp` of the two copies and `vitest run src/features/exports` to that task's verify.

**B-B6. [M5] 17-08 Task 3's acceptance passes the literal word PHASE_17_BASE to git.**
- **Required property:** base-relative checks read `BASE` from `17-01-SUMMARY.md` capture-first, and expand `"$BASE"`.
- **Evidence:** 17-08:229 runs `D="$(git diff PHASE_17_BASE -- docs/references/idambox-csrm-role-function-api-catalogue.json)"`. git fails on the unknown revision, so the criterion fails on a correct implementation.
- **Fix:** read `BASE` with brief M5's grep over `17-01-SUMMARY.md`, then `test -n "$BASE" && git cat-file -e "$BASE^{commit}"`, then capture `D="$(git diff "$BASE"..HEAD -- docs/references/idambox-csrm-role-function-api-catalogue.json)"` and keep the plan's existing url-line test on `$D`.

### WARNINGs

**W-B1. [17-07 T1, M8] Renaming `AssessmentViewer`'s kind `requestor` to `participant` breaks callers outside the plan's files.**
- **Required property:** every caller is listed, and 19.1's parity test keeps proving the requestor rule.
- **Evidence:** `apps/backend/src/csrm/exports/export-views.ts:920`, and `apps/backend/tests/notification-readability.integration.test.ts:149` and `:490` (the parity test at `:461`). tsc over the tests fails until all three change, and the plan's file list holds neither file.
- **Fix:** add both files to Task 1, and keep the parity test asserting that `whereReleasedAssessmentReadable` equals `RELEASED_ASSESSMENT_FILTERS` plus the Requestor filter. 17-08 edits `export-views.ts` again.

**W-B2. [17-07 T1, M8] The web file list misses files the rename forces.**
- **Required property:** every file the acceptance forces is listed.
- **Evidence:** "git grep getReleasedAssessment -- apps/csrm prints nothing" forces edits to:
  - `assessment-server-schema.ts:62, :86`;
  - `assessment-service.test.ts:499, :634`;
  - `assessment-report.test.tsx:25-307`;
  - `released-assessment-route.test.ts:12-65`.

  The parity registry entry is `assessment-service.ts:175-181`, not only the parity test.
- **Fix:** list these files.

**W-B3. [17-07, M8] There is no "Requestor risk list item schema".**
- **Required property:** the participant risk item names a real schema, and the analyst list does not change silently.
- **Evidence:** the spec's `AssessmentRiskListItem` serves both actors (its description says so). A required `beingPrepared` and nullable fields would reach analysts too.
- **Fix:** name `AssessmentRiskListItem` and state that analysts receive `beingPrepared: false`, or add `ParticipantRiskListItem` with a oneOf. Record the choice in the B-B1 delta.

**W-B4. [17-07 T3] The blanket participant variant gives the wrong expectations on the export and report rows.**
- **Required property:** each matrix row states the outcome its read gives.
- **Evidence:** the plan says "the rows that read an assessment … gain the variant (owner 200 … riskOwner 200)". That covers `GET:/api/v1/risk_assessments/{assessmentId}/export` (`authorization-matrix.ts:1546`), which reads through `findReadableReleasedAssessment` (readable and released) and answers 404 in 17-07 and 409 from 17-08.
- **Fix:** limit 17-07's variant to the detail, risks and control-implementation rows (`:1530`, `:1578`, and the control-implementation row). Leave the export to 17-08's variant.

**W-B5. [17-07] The page title change turns existing journeys red until later plans.**
- **Required property:** every spec that asserts "Released risk assessment" has a named owner plan before the gate.
- **Evidence:** `assessment-navigation-lifecycle.spec.ts:136`, `assessment-release-workflow.spec.ts:386, :390, :395`, `exports-and-imports.spec.ts:279` and `production-hardening.spec.ts:515` (page title). 17-07 runs no Playwright.
- **Fix:** list them in 17-07's summary with their owner plans (17-15, 17-17, 17-18, 17-19), or change them in 17-07.

**W-B6. [17-08 T2] The plan does not list `export-vocabulary.test.ts`.**
- **Required property:** the parity family list changes with the vocabulary.
- **Evidence:** `export-vocabulary.test.ts:29-40` and `:81`.
- **Fix:** add the file, with `stage: labelsOf(statusPresentation.stage)`.

**W-B7. [17-09] The round check in the one guard fails open.**
- **Required property:** `assertAssessmentEditable` refuses, rather than passes, when the open-round fact was not loaded.
- **Evidence:** the plan attaches `openResponseRound` only in the loaders behind `withMutableAssessmentMutation`. Other paths load the assessment themselves: `risk-proposal-workflow.ts:260-263` (job lapse, `assessmentReleasePopulate`), `:192` (enqueue) and `releaseAssessment` (`assessment-workflow.ts:685-688`). An absent attachment reads as "no round open".
- **Fix:** have the guard throw on an undefined round fact, so every loader must prove it read the fact, and list the lapse loader in Task 2.

**W-B8. [17-09, W-3] The plan never mentions the shared bearer.**
- **Required property:** both new routes register `auth: { strategies: ["idambox-keycloak"] }` and the two policies, and both spec operations carry `security: [{ idamboxKeycloakBearer: [] }]`.
- **Evidence:** the plan's routes and contract text omit it; the 19.1 form is at `routes/csrm-assessment.ts:34-92`.
- **Fix:** state the form in the Contract decision and add an acceptance grep.

**W-B9. [17-10, M7, M8] Copy and token anchors have drifted.**
- **Required property:** copy is changed where it lives, CSS names only custom properties, and the style check runs after typecheck.
- **Evidence:**
  - The Home heading is in `requestor-home-presentation.ts:88`, which is not listed.
  - "Awaiting Requestor" is also in `analyst-dashboard-presentation.ts:303, :313` and their tests (`analyst-dashboard-presentation.test.ts:262-316`, `analyst-dashboard.test.tsx:264-268`), which the acceptance grep forces.
  - The stepper caption names `--text-caption` and `--color-text-secondary`, which are not custom properties (they appear only in a comment, `globals.css:1306-1307`).
  - Task 1 changes the stepper, but its verify has no style check.
- **Fix:**
  - List the presentation and dashboard files.
  - Use `text-xs` and `text-muted-foreground` (`10-UI-SPEC.md:95-102`).
  - Add `node scripts/lms/check-semantic-styles.mjs` after `typecheck` in Task 1.

**W-B10. [17-10, W-8] Client JS is added to `/app/requests/{documentId}` without measurement.**
- **Required property:** a plan that adds client JS to a route this close to budget measures it.
- **Evidence:** `request-lifecycle-stepper.tsx:1` carries the use-client directive, and the plan adds a skipped branch and a `SkipForward` import. The route is at 291,977 of the 300,000 budget (`performance.spec.ts:55`), leaving 8,023 bytes.
- **Fix:** record the route bytes before and after in the summary, from a background performance run. **Pilot:** whether 19.1's 295,000 headroom applies to Phase 17 (recommendation: yes).

**W-B11. [M2] The clean-tree filters lack the ledger alternative.**
- **Evidence:** 17-06:199 and 17-10:249.
- **Fix:** use brief M2's canonical filter and its hard rule.

**W-B12. [M3] Each plan keeps a "Written ahead … against e7d0620" paragraph.**
- **Evidence:** 17-06:79, 17-07:98, 17-08:88, 17-09:88 and 17-10:96.
- **Fix:** restate at `861b3010` with the identifiers cited in section 2.

**W-B13. [17-10] 17-10 edits Strapi and the contract but never runs the full suite.**
- **Required property:** 17-10 meets the validation strategy, which runs the full Strapi suite at the end of every plan that edits Strapi.
- **Evidence:** `17-VALIDATION.md:64` and its rows `:143-146`.
- **Fix:** add the suite (run in the background) to Task 2's verify, after B-B1's delta.

### INFO

- **I-1 (17-06, 17-09).** `git grep -n "assertMutableAssessment(" -- apps/backend/src` already lists the definition (`assessment-workflow.ts:151`) and the guard's call (`:174`). State "exactly these two lines". 17-09's `closeResponseRound` then calls `assertMutableAssessment` directly, which contradicts that rule; a named guard variant without the round check avoids it.
- **I-2 (17-06).** `isEligibleAssignee` has a third caller, `assertAssignedAnalyst` (`request-assignment-policy.ts:148`), and nine two-argument unit cases (`request-assignment.unit.test.ts:58-66`). Make `namedOwnerDocumentIds` optional (default empty), or say that 17.1 passes it.
- **I-3 (17-06).** The AI-input mark is a note create with `changesAiInputs` true (`request-notes.ts:285`). Refuse there, and make `canMarkAiInputs` (`:276`) false for a named owner so the UI agrees.
- **I-4 (17-08).** The descriptions of `risk_assessment_details_read_only.api.02` and `.api.03` still say "released assessment" after the widening. D-65 restates only `.api.01`; the pilot may extend it.
- **I-5 (W-9).** No fix here renames `findReadableAssessment`, `isReleasedAssessment`, `assertActorNotRiskOwner`, `loadOpenResponseRound` or the round `kind` and `outcome` strings, so the 17.1 citations stand.
- **I-6 (17-09).** Phase 13's source assertion (`request-assignment.unit.test.ts:222-228`) is a substring match: even a comment naming `request-assignment-policy` in another `csrm-assessment` file fails it. Say so in the narrowing.

```yaml
issues:
  - {plan: "17-06,17-07,17-08,17-09,17-10", dimension: verification_derivation, severity: blocker, required_property: "Every Phase 17 spec and catalogue change is in a closed PHASE17_CONTRACT_DELTA, removed before the iam/lms digest test hashes (additions by key, modifications by before-image); new bearer operations are excluded from servedHuman and the 129 count", description: "contract-catalogue.integration.test.ts:3058/3110/3121/3132 hashes everything except PHASE19_1_CONTRACT_DELTA; no Phase 17 plan defines a delta; the full-suite verifies in 17-06 to 17-09 T3 fail", fix_hint: "17-03 creates the delta and a before-image fixture; each plan appends its keys in the same commit and runs contract-catalogue by file"}
  - {plan: "17-06,17-07,17-08,17-09,17-10", dimension: task_completeness, severity: blocker, required_property: "No foreground command exceeds 9 minutes", description: "The Strapi suite and Playwright run in the foreground with no Long-commands hard rule", fix_hint: "Add the background-run hard rule per phase-executor-rules.md"}
  - {plan: "17-06,17-07,17-08,17-09,17-10", dimension: claude_md_compliance, severity: blocker, required_property: "No verify names a host Node path; canonical Node 24.19+ preamble", description: "All 16 verifies use /c/ProgramData/nvm/v24.19.0", fix_hint: "Brief M1 preamble and hard rule"}
  - {plan: "17-10", dimension: key_links_planned, severity: blocker, required_property: "Every spec asserting changed copy is changed and run; no fixed lms input is edited without an exception", description: "Step 2 of 8 is in request-relationship-states.spec.ts:245-297, not requestor-request-workflow; review-lists has no Awaiting Requestor; the Home region is asserted in accessibility.spec.ts:255, request-pick-up.spec.ts:664 and the fixed input design-system-conformance.spec.ts:207", fix_hint: "Retarget Task 4; the pilot rules on an lms exception for design-system-conformance"}
  - {plan: "17-10", dimension: cross_plan_data_contracts, severity: blocker, required_property: "The requestHolder family is equal in both vocabularies and in requestHolderPresentation", description: "export-vocabulary.test.ts:37/81 parity breaks; exportLabel falls back to the raw value participants", fix_hint: "Add the participants label to both vocabulary copies, cmp them, run src/features/exports"}
  - {plan: "17-08", dimension: verification_derivation, severity: blocker, required_property: "Base-relative checks expand a recorded BASE, captured first", description: "17-08:229 passes the literal PHASE_17_BASE to git diff", fix_hint: "Read BASE from 17-01-SUMMARY.md per M5"}
  - {plan: "17-07", dimension: task_completeness, severity: warning, required_property: "Every caller of the renamed viewer kind is listed; the 19.1 parity test keeps the requestor rule", description: "export-views.ts:920 and notification-readability.integration.test.ts:149/490 are not listed", fix_hint: "List both files"}
  - {plan: "17-07", dimension: task_completeness, severity: warning, required_property: "Files the acceptance forces are listed", description: "assessment-server-schema.ts, assessment-service.test.ts, assessment-report.test.tsx, released-assessment-route.test.ts; the registry is at assessment-service.ts:175-181", fix_hint: "Add them to files_modified"}
  - {plan: "17-07", dimension: verification_derivation, severity: warning, required_property: "The participant risk item names a real schema without silently changing the analyst list", description: "AssessmentRiskListItem is shared by both actors", fix_hint: "Name it and give analysts beingPrepared false, or add ParticipantRiskListItem"}
  - {plan: "17-07", dimension: verification_derivation, severity: warning, required_property: "Each matrix variant has the outcomes its row read gives", description: "The blanket 200 variant would include the export row (authorization-matrix.ts:1546), which answers 404 or 409", fix_hint: "Limit it to the detail, risks and control-implementation rows"}
  - {plan: "17-07", dimension: verification_derivation, severity: warning, required_property: "Specs asserting the old title have owner plans before the gate", description: "assessment-navigation-lifecycle:136, assessment-release-workflow:386-395, exports-and-imports:279, production-hardening:515", fix_hint: "Record their owners, or change them in 17-07"}
  - {plan: "17-08", dimension: task_completeness, severity: warning, required_property: "The parity family list changes with the vocabulary", description: "export-vocabulary.test.ts:29-40 is not listed", fix_hint: "Add stage to FAMILY_PARITY"}
  - {plan: "17-09", dimension: architectural_tier_compliance, severity: warning, required_property: "The round check in the guard fails closed", description: "The round is an attached fact; risk-proposal-workflow.ts:260-263 and releaseAssessment load the assessment outside the loaders", fix_hint: "Throw on an absent round fact; list the lapse loader"}
  - {plan: "17-09", dimension: key_links_planned, severity: warning, required_property: "New routes and operations use the shared bearer", description: "The plan names neither idambox-keycloak nor idamboxKeycloakBearer", fix_hint: "State the 19.1 route and security form"}
  - {plan: "17-10", dimension: pattern_compliance, severity: warning, required_property: "Copy is changed where it lives; CSS names custom properties; the style check runs after typecheck", description: "requestor-home-presentation.ts:88 and analyst-dashboard-presentation.ts:303/313 are not listed; --text-caption and --color-text-secondary are not custom properties", fix_hint: "List the files; use text-xs and text-muted-foreground; add check-semantic-styles"}
  - {plan: "17-10", dimension: scope_sanity, severity: warning, required_property: "Client JS added to a near-budget route is measured", description: "The client stepper on /app/requests/{documentId} (291,977 of 300,000)", fix_hint: "Measure and record the route bytes"}
  - {plan: "17-06,17-10", dimension: verification_derivation, severity: warning, required_property: "The clean-tree filter accepts the modified ledger", description: "17-06:199 and 17-10:249 lack the ledger alternative", fix_hint: "Canonical M2 filter"}
  - {plan: "17-06,17-07,17-08,17-09,17-10", dimension: verification_derivation, severity: warning, required_property: "Headers are restated at the current HEAD", description: "Written-ahead paragraphs against e7d0620", fix_hint: "Restate at 861b3010"}
  - {plan: "17-10", dimension: verification_derivation, severity: warning, required_property: "A Strapi-editing plan runs the full suite (17-VALIDATION.md:64)", description: "17-10 runs no suite", fix_hint: "Add the suite, in the background, after the delta"}
  - {plan: "17-06,17-09", dimension: task_completeness, severity: info, required_property: "A grep acceptance states its exact expected lines", description: "assertMutableAssessment( is already at :151 and :174; the 17-09 close calls it directly", fix_hint: "State both lines; expose a guard variant"}
  - {plan: "17-06", dimension: task_completeness, severity: info, required_property: "Existing callers of isEligibleAssignee stay valid", description: "assertAssignedAnalyst at :148 and the unit cases at :58-66", fix_hint: "Make the set optional, default empty"}
  - {plan: "17-06", dimension: task_completeness, severity: info, required_property: "The AI-input refusal sits where the mark is made", description: "changesAiInputs on note create (request-notes.ts:285, :276)", fix_hint: "Refuse on create; canMarkAiInputs false for owners"}
  - {plan: "17-08", dimension: context_compliance, severity: info, required_property: "The descriptions of the widened reads are accurate", description: "details_read_only.api.02 and .api.03 still say released", fix_hint: "The pilot may extend D-65"}
  - {plan: "17-07,17-09", dimension: dependency_correctness, severity: info, required_property: "Names cited by 17.1 stay unchanged", description: "No fix renames them", fix_hint: "none"}
  - {plan: "17-09", dimension: task_completeness, severity: info, required_property: "The narrowed source assertion is understood as a substring match", description: "request-assignment.unit.test.ts:222-228", fix_hint: "Note that comments trip it"}
```

## 5. What still holds at HEAD

- The guard, its wrappers, `releaseAssessment` and the AI paths match the names 17-06 uses (`assessment-workflow.ts:151-186, :518, :592-607, :677-688`; `risk-proposal-workflow.ts:13-16, :192, :260-263`). The guard comment reserves both later rules.
- Phase 13's assignment rules, `withRequestLock` and `ASSIGNMENT_REQUIRED` exist as named. iam's `isEligiblePerson` is composed, not changed. The seeds and the spec filters are where 17-06 says.
- The seven names 17-07 builds on exist in `released-assessment-read.ts` (`:31, :50, :109, :130, :137, :160, :176`). Notification readability composes `whereReleasedAssessmentReadable` inside the `requestor` part (`notification-repository.ts:226-239`), so the recomposition keeps it correct.
- The controller's three Requestor branches and its export branch are as 17-07 and 17-08 describe (`csrm-assessment.ts:358-363, :478-524, :529-540`).
- The matrix has six callers. The seventh is a type and helper change in files 17-07 lists.
- Both catalogue copies and both vocabulary copies are byte-identical. The three D-65 FunctionApi ids exist.
- For 17-09, the route form, the human-only and service-refused sets, and `served-operations:write` all exist. 17-09 and 17-12 agree that 17-12 emits `response-requested`.
- `REQUEST_LIFECYCLE_STEPS` has eight steps, `holderFor(key)` exists, and all of the backend test files 17-10 runs exist. The specs 17-06 and 17-10 run are in the mobile `testMatch`.
- 17-UI-SPEC is approved and holds UI-D6, UI-D14, UI-D15, section 14 and the being-prepared line verbatim.

## 6. Drifted anchors (old to today)

- 17-07 "Requestor risk list item schema" → `AssessmentRiskListItem` (shared by both actors).
- 17-07 "parity registry entry" → `apps/csrm/src/features/assessments/assessment-service.ts:175-181`; the released parse is also in `assessment-server-schema.ts:62-86`.
- 17-10 `requestor-request-workflow.spec.ts` "Step 2 of 8, eight list items" → `request-relationship-states.spec.ts:229-297` (`UX08_PHONE_STEPPER`).
- 17-10 `review-lists.spec.ts` "the queue labels" → none there. The label is in `assessment-list.tsx:227` and `analyst-dashboard-presentation.ts:303, :313`.
- 17-10 Home section copy in `requestor-home.tsx` → `requestor-home-presentation.ts:88`.
- 17-10 stepper `--text-caption` / `--color-text-secondary` → `text-xs` / `text-muted-foreground` (`10-UI-SPEC.md:95-102`).
- 17-06 "the AI-input mark" → `changesAiInputs` on note create (`request-notes.ts:94, :276, :285`).
