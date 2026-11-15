# Phase 17 Plan Check

## Iteration 1

**Plans checked:** 19 (17-01 to 17-19), waves 1 to 18
**Result:** ISSUES FOUND: 0 blockers, 1 warning, 1 info

### Deterministic probes
- `check verify-command-paths 17`: not_applicable for all 57 commands, with no unresolved target.
- `check verify-failure-directions 17`: ok for all 57 commands; every automated command states its failing direction.

### Gate rules (stage2-rules.md section 3)
- Requirement coverage: ASSESS-11, 12, 13, 21, 22 and 23 are each claimed by several plans, and 17-01 and 17-19 each claim all six.
- Contract gaps: 17-01 Task 1 writes `phase-17-response-rounds.md`, `phase-17-participant-read.md` and seven amendments, each marked as awaiting approval. The blocking `checkpoint:decision` task (17-01) comes before 17-03, the only plan that changes schemas.
- Participant read: 17-07 splits Phase 19's one record-read check (19-10) in place into "readable now", which is the participant predicate opened by the gate fact, and "released". It widens the detail, risks and control-implementation reads.
- Refusals: the API refusals (404 for Maya, 403 for Riley and Bob) and the in-shell not-found page in the UI are proven at every stage-changing step by the 17-19 `expectApiRefusals` and `expectNotFoundForMaya` helpers. Integration tests cover the refusals in 17-07 and other plans.
- People search (G-17): 17-04 allows 2 to 100 characters, returns at most 20 people through 19.1's `isEligiblePerson`, and writes one `csrm.people.search` line per search through Phase 14's security event log. Unit and integration tests cover it.
- Response notifications: 17-12 sends them through Phase 19.1's notification centre, which applies the "readable now" visibility.
- Fixtures: 17-02 adds Riley Chen to `development-fixture-subjects.ts` and to the realm import in one task. The existing unit test compares the two files and no Keycloak flag changes (T-17-04). Maya is the unrelated Requestor.
- Journey: in 17-19, `risk-owner-journey.spec.ts` has one `@journey` test, which runs on both the desktop and the mobile project because the mobile `testMatch` lists the spec. It holds four slice functions over one `JourneyContext`. The request is a `Project` request. The insertion comment for 17.1 (`submitFinalAssessment`), 17.2 and Phase 20 is present, and every slice carries the negative cases.
- Clean tree: every plan's hard rules require `git status --short` to show only the three operator items, and treat a Playwright change as a harness defect.
- Paths: no plan file contains a pre-rename app path.
- Dependencies: the graph is a linear chain after the two wave-1 plans, with no cycle and no forward reference.

### Warnings
**1. [scope_sanity] Plans above 15 files carry a scope note**
- Plan: 17-02
- Evidence: 16 files in `files_modified`, but the plan has no scope note. All the other plans above 15 files have one.
- Example fix (non-binding): add a one-line scope note to 17-02, as section 3a recommends.

### Advisories
**1. [scope_sanity] Four-task plans are noted**
- Plans: 17-10, 17-14
- Evidence: each has 4 tasks, which is a borderline count. Both carry scope notes, so no re-split is needed under section 3a.

### Structured Issues
```yaml
issues:
  - plan: "17-02"
    dimension: scope_sanity
    severity: warning
    required_property: "Every plan above 15 files carries a recorded scope note"
    description: "17-02 lists 16 files_modified and contains no scope note"
    fix_hint: "Add a scope note line to 17-02's context"
  - plan: "17-10, 17-14"
    dimension: scope_sanity
    severity: info
    required_property: "Borderline task counts are acknowledged"
    description: "4 tasks each; scope notes present"
    fix_hint: "None required"
```

### Recommendation
0 blockers. Record the warning as a note in 17-02. No re-plan is needed.

---

## Orchestrator disposition (2026-10-01)

The warning (17-02, 16 files, with no scope note) is settled the way this report prescribes: a scope note is recorded at the top of the plan's objective. The info item needs nothing. Under the pilot's economy rule, no re-check runs. **Verdict: PASSED, iteration 1, with the warning settled by a recorded note.**

---

## Fresh pre-execution check (iteration 2, 2026-10-26)

### Why a fresh check, and the base

The 19 plans were written ahead on 2026-10-01, against the tree at `e7d0620` plus the planned outputs of earlier phases, and iteration 1 passed them with one warning. Since then the working branch has received:

- Phases 10 to 16, 19 and 19.1, each with a code review and stage-B fixes, and quick tasks through 261026-9wd;
- the lms workstream's Phase 1 (merged at `4ab93002`: app-scoped grants and the grant cache, ADR 0007; `Role.application`, `Role.birthright` and `IdamBoxUser.grantsGeneration`; the generic FunctionAPI gate; the iam- and lms-owned contract digest test);
- lms's Phase 2 (merged at `49be21be`: every human route on the shared `idambox-keycloak` bearer; the web transport on `packages/web-auth`; the design tokens in `@idambox/design-tokens`; the style check in `lint`; the `idambox-job` runner; lms's frozen visual evidence and contract-batch record pinning CSRM files).

`.planning/PROJECT.md` ("The shared backend") requires the plan check to be re-run against the other workstreams' latest backend changes before a phase that touches `apps/backend` executes. HEAD is `861b3010`, equal to `origin/csrm`; the `lms`, `iam` and `main` branches hold nothing this branch lacks.

**Method.**
- The worker ran the deterministic probes and checked the cross-plan facts first (below).
- Four parallel, read-only `gsd-plan-checker` lanes then checked the plans against today's tree from one brief (the delta above, the recurring defects M1 to M8 with their canonical fixes from Phases 19 and 19.1, the settle list and the worker's findings W-1 to W-9):
  - lane A: 17-01 to 17-05;
  - lane B: 17-06 to 17-10;
  - lane C: 17-11 to 17-14;
  - lane D: 17-15 to 17-19 and the gate.
- No lane ran a suite, a build or a server.
- Lane reports: `17-PLAN-CHECK-lane-A.md`, `-lane-B.md`, `-lane-C.md` and `-lane-D.md`, with every finding's evidence.

**The base.** `PHASE_17_BASE` is the HEAD at the end of this check, after the plan-check commits (the pilot's instruction). It is written once, on its own line, under "The base" at the end of this iteration. The plan-check commits change only `.planning/`, so every base-relative check (the contract surface before approval, the content-type freeze, the Keycloak paths, lms's fixed visual inputs, the dependency files, the budgets) means the same as it would from `861b3010`. Every Phase 17 check is a single segment from the base to HEAD. If a fast-forward brings other workstreams' commits in before the gate, the plan check is re-run, and the gate takes Phase 19.1's two-segment form.

### Deterministic probes (worker)

- **Structure and frontmatter.** `verify plan-structure`: all 19 plans are valid, with 0 errors. 17-19 carries one warning ("[plan-criteria R4] A fallible `git` in a non-final pipeline stage is swallowed …"; see B15). `frontmatter validate --schema plan`: all 19 are valid.
- **Commands.** All 57 `<automated>` commands pass `bash -n`. `check verify-command-paths 17` reports not_applicable for all 57. `check verify-failure-directions 17` reports ok for all 57.
- **Waves.** A linear chain after wave 1 (17-01 and 17-02), with no cycle and no forward reference.

### What the worker found before the lanes

- **W-1, lms's frozen visual inputs.** `apps/csrm/e2e/phase2-visual.manifest.json` lists **fixed** inputs. `scripts/lms/verify-visual-evidence.mjs` `validateInputs` (:90) refuses any change to them without an exception at the exact new digest, and refuses any new CSS file under `apps/csrm/app` or `apps/csrm/src`. The fixed inputs include:
  - `apps/csrm/e2e/helpers/navigation.ts`;
  - `apps/csrm/playwright.config.ts`, excepted only at its current digest;
  - `apps/csrm/e2e/design-system-conformance.spec.ts`;
  - `apps/csrm/src/lib/testing/e2e-ui-state.ts`;
  - `apps/backend/src/bootstrap/seed-questionnaire-workflow.ts`.

  `globals.css` is a token input, which the verifier accepts. At HEAD every committed blob matches its frozen or excepted digest. On this Windows host the live verifier test fails only through CRLF conversion.
- **W-2, the contract digest test.** The iam- and lms-owned test "IAM root SCIM contract is additive and preserves all existing operations and grants" (`apps/backend/tests/contract-catalogue.integration.test.ts:3058`) hashes:
  - the whole non-SCIM specification, pinned at `e8435422…` (:3121);
  - the whole catalogue, pinned at `e35454762…` (:3132);
  - and counts 129 bearer operations (:3110).

  Only Phase 19.1's closed delta is removed before hashing. No Phase 17 plan has a delta of its own (X1).
- **W-6, the realm import.** The realm import and its README are `docker/keycloak/import/idambox-realm.json` and `docker/README.md`. `idp/` was moved in `d32bb257`.
- **W-7, the realm's readers.** The realm import is read by:
  - csrm's `keycloak-identity.unit.test.ts:304`;
  - lms's `lms-token-binding.unit.test.ts:50`, which reads clients only;
  - iam's `docker/midpoint/e2e/journey-seed.test.mjs:52`, which pins a digest of the whole realm except `smtpServer`. That pin already fails at HEAD: lms `4667c6b8` added the `idambox-lms` client on 2026-10-22, after iam pinned on 2026-10-17. No CSRM gate runs it.
- **The seeds.** Jane and Bob are seeded with iam's claimed-fixture logic (`seed-csrm-data.ts:1126-1190`). Maya and Sam use a plain `reconcile` and have no Keycloak subject.
- **W-8, route budgets.** `/app/requests/{documentId}` measures 291,977 bytes against the 300,000 budget.

### Verdict and merged findings (iteration 2)

**Verdict: ISSUES FOUND.**

| Lane | Plans | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | 17-01 to 17-05 | 12 | 13 | 4 |
| B | 17-06 to 17-10 | 6 | 13 | 6 |
| C | 17-11 to 17-14 | 4 | 11 | 6 |
| D | 17-15 to 17-19 | 6 | 9 | 5 |
| **All lanes** | | **28** | **46** | **21** |

Several findings are one defect seen from different plans. Merged, that is **20 blockers, 32 warnings and 21 info**. Five of the warnings are carried defects found in many plans (M1, M2, M3, M7 and M8). The ids below are this merge's; the lane ids in brackets lead to the evidence.

**Carried defects (fixed in every plan they touch):**

| Id | Severity | Plans | Finding |
| --- | --- | --- | --- |
| M1 | warning (lane B: blocker) | 17-02 to 17-19, and 17-01's hard rule | 55 verifies name the host Node path `/c/ProgramData/nvm/v24.19.0`. This breaks `.planning/PROJECT.md`'s portability rule, and those verifies fail on any other host. Use the canonical Node 24.19 preamble and its hard rule. [A-W1, B-B3, C-W8, D-W2] |
| M2 | warning | 17-01, 17-02, 17-06, 17-10 to 17-19, and every hard rule | The clean-tree filters and hard rules do not accept the committed, modified verification ledger. [A-W3, B-W11, C-W10, D-W1] |
| M3 | warning | all 19 | The "Written ahead … `e7d0620` …" headers and the old baselines are stale. Restate them at `861b3010` with today's baselines. [A-W2, B-W12, C-W10, D-W3] |
| M7 | warning | 17-02, 17-03, 17-07, 17-08, 17-10, 17-12 and 17-14 verifies; 17-10's stepper CSS | `check-semantic-styles.mjs` does not run after `typecheck`. 17-10 names `--text-caption` and `--color-text-secondary`, which are not custom properties. [A-W5, B-W9, C-W11, D-I1] |
| M8 | warning | per plan | Drifted files, identifiers and lines, each listed under its finding and in the lane reports' "Drifted anchors". |

**Cross-plan blockers:**

| Id | Plans | Finding |
| --- | --- | --- |
| X1 | 17-03, 17-04, 17-05, 17-07, 17-08, 17-09, 17-10, 17-11, 17-13, 17-14 | **The iam- and lms-owned contract digest test fails on every Phase 17 change to the specification or the catalogue.** Every verify that runs `contract-catalogue.integration.test.ts` or the full Strapi suite fails from 17-03 on. No plan defines a `PHASE17_CONTRACT_DELTA` or lists the test file. Additions can be stripped by key. Modified or removed existing keys need restored before-images, for example: the conflict-reason enums, the `/v1/users` search parameter, `AssessmentDetailGetResponse`, the removed `RequestorReleasedAssessmentDetail`, `AssessmentRiskListItem`, the lifecycle and holder enums, `AiRun.operation`, `RiskAiRunFacts`, `RiskAiProposalItem`, and the D-65 FunctionApi descriptions. New served human operations must leave `servedHuman` and the 129 count after their bearer is asserted. The digests are never re-pinned (Phase 19.1 ruling 3). 17-12's enum values sit inside 19.1's stripped `NotificationKind` key. [A-B7, B-B1, C-B1] |
| X2 | 17-02 to 17-19 | **Long commands run in the foreground.** Every verify that runs the Strapi suite (about 50 minutes) or Playwright (5 to 15 minutes targeted, about 34 full; the gate about 90) does so in the foreground with no "Long commands" rule. A 10-minute foreground timeout kills the run, so the verify cannot pass. [A-B3, B-B2, C-W9, D-B4] |
| X3 | 17-01, 17-02, 17-03, 17-08, 17-19 | **The approvals and the base.** (a) The executor writes the G-6 approval lines, in a case-sensitive form that rejects the pilot's `Status: **approved by the pilot on …** (G-6)`. Task 1's verify hard-codes amendment dates of `2026-10-01`. No record or amendment has an Affected Workstreams section. 17-01 Task 3 has two `! grep`. (b) The base is derived at execution from `git log --grep`. The literal word `PHASE_17_BASE` is passed to git (17-01 :213, :217, :246; 17-03 :162; 17-08 :229). 17-19's base is read unanchored, with no `test -n`, `cat-file` or ancestry check. If 17-02 commits first, 17-01 cannot prove the contract surface unchanged. [A-B5, A-B6, B-B6, D-B3] |
| X4 | 17-02, 17-10, 17-19 | **lms's frozen fixed inputs are edited.** 17-02 Task 2 edits `apps/csrm/e2e/helpers/navigation.ts` (`SignInRole`). 17-19 Task 1 edits `apps/csrm/playwright.config.ts`, the mobile `testMatch`; that is against Phase 19.1's ruling 2, and its verify needs `--project mobile` to report `1 passed`. 17-10's UI-D14 renames the Home section "With the Security Analyst", which `apps/csrm/e2e/design-system-conformance.spec.ts:207-209` asserts, so the full Playwright run fails unless that fixed file changes. No plan forbids new CSS files. [A-B2, D-B2, B-B4, D-W9] |
| X5 | 17-05 (blocker); 17-09, 17-11, 17-13, 17-14 (warning) | **The shared bearer.** 17-05 registers its route with `content-api-token`, which no route uses since lms 02-07. The others never state the route form (`auth: { strategies: ["idambox-keycloak"] }` and the two policies) or the operation's `security: [{ idamboxKeycloakBearer: [] }]`. [A-B11, B-W8, C-W5] |

**Plan-specific blockers:**

| Id | Plan | Finding |
| --- | --- | --- |
| B1 | 17-02 | The realm import and README paths name `idp/`, which does not exist. Use `docker/keycloak/import/idambox-realm.json` and `docker/README.md`. [A-B1] |
| B2 | 17-02 | The Keycloak-path change has no reviewed exception, and its only check is a `git log --grep` over three config files. It needs the pilot's exception (decision 2 below) and a base-relative check that lists exactly the two files and limits their change to the persona. [A-B4] |
| B3 | 17-04 | The refused-set literal `GET:/api/v1/users` never matches the policy operation `GET:/api/v1/users?search={query}` (`csrm-risk/operations.ts:9`). The service identity would not be refused, and the matrix probe fails. [A-B8] |
| B4 | 17-04 | The hardened search drops iam's registered-service exclusion (`risk-workflow.ts:387-390`), so iam's `iam-human-selectors.integration.test.ts:72-80` fails. Exclude registered services and agent-role holders together. [A-B9] |
| B5 | 17-04 | The acceptance grep would force a two-letter minimum on the control, assessment, system and asset searches. The owners `RelationPicker` call sites are missing. Apply the rule to the owners kind only. [A-B12] |
| B6 | 17-05 | Owner writes would answer a registered service with 409 instead of today's 400 and its messages, which iam's test asserts (`:67-70`, `:116-140`). Keep the 400 check first. Use 409 `OWNER_NOT_ELIGIBLE` for inactive users and the agent. [A-B10] |
| B7 | 17-10 | Task 4 changes and runs the wrong specs. `Step 2 of 8` lives in `request-relationship-states.spec.ts:245-297`. `review-lists.spec.ts` holds no "Awaiting Requestor". The Home region is also asserted in `accessibility.spec.ts:255`, `request-pick-up.spec.ts:664` and `requestor-request-workflow.spec.ts:361`. The fallback grep would steer an executor into the fixed conformance spec (X4). [B-B4] |
| B8 | 17-10 | The new `participants` holder breaks Phase 19's export label parity (`export-vocabulary.test.ts:37`, `:81`). The export would also print the raw code. Add the label to both vocabulary copies, `cmp` them, and run `src/features/exports`. [B-B5] |
| B9 | 17-11 | On `my_response`, Bob (a non-participant human analyst) gets 404, not 403 `NOT_A_PARTICIPANT`. The policy's `humanAnalyst` reads the route's own operation (`csrm-authorization.ts:578`), which is granted to `role.requestor` only. Decide it from a fixed analyst read instead, for example `CSRM_ASSESSMENT_OPERATIONS.findOne`. [C-B2] |
| B10 | 17-12 | `response-submitted` is not added to `NOTIFICATION_REVERSAL_READS["change-assignee"]` (`notification-kinds.ts:149-154`). That breaks 19.1 D-21 and the test at `notification-kinds.unit.test.ts:443-447` that Task 1 runs. [C-B3] |
| B11 | 17-12 | The web's closed destination parser (`notifications-domain.ts:8-14`, `:69`) is not in the plan. Every new destination (`#your-response`, `/app/review/assessments/…`, `#participants`) fails it, so the whole list fails to parse for anyone who holds one. [C-B4] |
| B12 | 17-17 | The report route's "This report isn’t available yet" copy is in no checked-in approved-copy contract. `report/page.tsx` is a Phase 19 allow-listed copy module (`interface-copy-guard.test.ts:722-726`) and is not in the plan. The full web suite fails (decision 8). [D-B5] |
| B13 | 17-18 | The acceptance grep for `My Risk Assessments` cannot pass. It matches the checked-in `approved-copy/10-UI-SPEC.md` and 17-15's spec, and the heading is already `My risk assessments` (`page-headings.ts:12`). [D-B6] |
| B14 | 17-19 | The Strapi helper sends `Authorization: Bearer` with `CSRM_E2E_DEVELOPMENT_API_TOKEN` alongside `x-csrm-dev-identity`. With an authorization header, `keycloak-auth-strategy.ts:41-49` never resolves the development identity, so every refusal proof reads a bare 403. Send only `x-csrm-dev-identity`, as `risk-curation.spec.ts:60-69` does. [D-B1] |
| B15 | 17-19 | The gate does not take Phase 19.1's form. It names the `idp/` path. Its approval grep is case-sensitive and checks no amendment. Its base is unchecked and its dependency diff can pass vacuously (the R4 warning). It has no ledger filter, route bytes, budget-constant, fixed-input or CSS checks, and runs about 90 minutes in the foreground. [D-B3] |

**Warnings that would make execution fail or go wrong (fixed in the revision):**

| Id | Plans | Finding |
| --- | --- | --- |
| W1 | 17-02 | Riley carries an `externalSubject`, so Riley needs Jane's claimed-fixture seed logic, not Maya's `reconcile`. Otherwise iam's reseed rule breaks. [A-W9] |
| W2 | 17-03 | Appending the reasons breaks the "Phase 19 closes the list" assertions on both sides (`conflict-reasons.unit.test.ts:225-228`, web `conflict-reasons.test.ts:138`). Only `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` carry the reason enum. [A-W6] |
| W3 | 17-04, 17-05, 17-09, 17-11, 17-13 | The new refused-set and human-only members would fall back to the export or questionnaire-governance sentence (`serviceIdentityDenialMessage` :221-224; `humanAnalystDenialMessage` :240-253). Each family needs its own sentence. That is new copy for the pilot (decision 5). [A-W7, A-W12, C-W4] |
| W4 | 17-04 | `csrm.people.search` breaks Phase 14's event naming. D-54 fixes no name (decision 6). [A-W8] |
| W5 | 17-05 | "`proposalItem` exactly when the source is `response`" would refuse `ai-run`'s optional `proposalItem` (`risk-history.ts:135-136`). [A-W10, C-I5] |
| W6 | 17-05 | The role-side `functionIds` grant and the catalogue test file are missing. The seed grants a role only what its `functionIds` hold. [A-W11] |
| W7 | 17-07 | Renaming `AssessmentViewer`'s kind breaks `export-views.ts:920` and `notification-readability.integration.test.ts:149`, `:490`, which are not in the plan. [B-W1] |
| W8 | 17-07 | The acceptance forces web files that are not listed: `assessment-server-schema.ts`, `assessment-service.test.ts`, `assessment-report.test.tsx`, `released-assessment-route.test.ts`, and the parity registry at `assessment-service.ts:175-181`. [B-W2] |
| W9 | 17-07 | There is no "Requestor risk list item" schema. `AssessmentRiskListItem` serves both actors. [B-W3] |
| W10 | 17-07 | The blanket participant matrix variant would also cover the export row (`authorization-matrix.ts:1546`), which answers 404 in 17-07 and 409 from 17-08. [B-W4] |
| W11 | 17-07 | The title change turns specs red that later plans own. No owner is recorded. [B-W5] |
| W12 | 17-08 | `export-vocabulary.test.ts` (`FAMILY_PARITY`) is not listed. [B-W6] |
| W13 | 17-09 | The round check in the one guard fails open. Paths that load the assessment themselves (`risk-proposal-workflow.ts:192`, `:260-263`; `releaseAssessment`) would read "no round open". [B-W7] |
| W14 | 17-10 | The copy lives in `requestor-home-presentation.ts:88` and `analyst-dashboard-presentation.ts:303`, `:313` (and their tests), which are not listed. [B-W9] |
| W15 | 17-10 | 17-10 edits Strapi and the contract but never runs the full suite (`17-VALIDATION.md:64`). [B-W13] |
| W16 | 17-10, 17-17, 17-18 | Client JavaScript is added to near-budget routes, and to the shell, without measurement. The participant page is not a key route (decision 9). [B-W10, D-W7] |
| W17 | 17-12 | The order of the round reads is unstated, and the read shapes have no round filter. Opening round n could read round n's own `response-requested`. [C-W1] |
| W18 | 17-12 | The analyst-participant destination is chosen by actor class, against 19.1 D-08 and D-17 and the assumption-delta test (`notification-kinds.unit.test.ts:449-470`) (decision 10). [C-W2] |
| W19 | 17-12 | The plan does not name the 19.1 pins and seams it must change: the kinds and parts pins, `namesActor`, `SentenceForms` without facts, a third `risk-owner` readability branch, and TE-03 on every new branch. [C-W3] |
| W20 | 17-11 | The cited `expectedSavedAt` compare-and-set does not exist. The analog is `ASSIGNMENT_CHANGED` (`request-assignment.ts:35`). [C-W5] |
| W21 | 17-13 | The inner create path is `createControlImplementationWithinMutation` (:220), not `createControlImplementationInner`, with `removeControlImplementationWithinMutation` (:272). The lapse belongs inside `withdrawRisks`' mutation. [C-W6] |
| W22 | 17-14 | Missing files: `assessment-context.ts:14` (`AiRunOperation`), `risk-proposal-envelope.ts:22`, and `risk-curation-domain.ts:61`, `:98`. The adjustment code sits on `RiskAiRunFacts`, not on the item. That makes 27 files (decision 11). [C-W7] |
| W23 | 17-15 | The parity inventory is wrong. `parser-free-modules.ts` registers action modules, and `contract-response-parity.test.ts:527-555` must gain `responses-service`. [D-W4] |
| W24 | 17-16 | `Open AI rewrites` is in `ai-proposals-section-client.tsx:159` and asserted at `ai-proposals-section.test.tsx:240-252`, neither of which is listed. U5 belongs beside `risk-curation-refusal-copy.ts`. [D-W5] |
| W25 | 17-15 | `src/features/responses` is not in the copy guard's `guardedDirectories` (`interface-copy-guard.test.ts:94-99`). [D-W6] |
| W26 | 17-19 | The helper names are stale. `createDraftRequest` is now `createSubmittedRequest` or `createCompleteDraftRequest`, and `Payroll Manager` needs the persona sign-in from X4. [D-W8] |
| W27 | 17-VALIDATION | The per-task rows mirror the old verifies. [A-W13] |

**Info:** A-I1 to A-I4, B-I1 to B-I6, C-I1 to C-I6, and D-I1 to D-I5. The revision applies the cheap ones that prevent a wrong step:

- B-I1: state the guard's exact `assertMutableAssessment(` lines, and expose a guard variant for close.
- B-I2: `isEligibleAssignee`'s new set is optional, defaulting to empty, for its third caller and the two-argument cases.
- B-I3: refuse the AI-input mark on note create (`changesAiInputs`), and make `canMarkAiInputs` false for a named owner.
- C-I2: 17-07's readable-now predicate stays callable from the notification repository's knex.
- A-I3: the freeze list's exact `LC_ALL=C` order.
- A-I4: `?application=csrm` on `/me/access`.

Two are for the Phase 17.1 check:

- A-I1: the renamed refusal literal, event and helper.
- D-I2: 17.1-18 and `17.1-CONTEXT.md:587` assume the mobile project runs the journey.

The rest need no change.

**What still holds** (detail in the lane reports):

- Every requirement (ASSESS-11, 12, 13, 21, 22, 23) and success criterion is still claimed by plans that can deliver it once fixed.
- The wave chain is linear.
- These exist as the plans use them: the guard `assertAssessmentEditable` (`assessment-workflow.ts:170`), `withRequestLock`, `withAssessmentLock`, `withMutableAssessmentMutation`, `isEligiblePerson` (unchanged) and `isEligibleAssignee`.
- The released-read module exists, with `findReadableReleasedAssessment` and `whereReleasedAssessmentReadable`. 19.1's requestor-part readability composes it, so 17-07's recomposition keeps it right.
- The risk history entity already has `batchId` and `proposalItem`.
- The catalogue copies are identical, with 15 design notes, so Phase 17's note goes at index 15.
- **Notifications:** 19.1's notification schema needs no change: `kind` and `recipientPart` are strings. `notify` already enforces the transaction, the exclusions and the request lock. 17-09, 17-11 and 17-12 agree that 17-12 emits.
- **AI:** Phase 15's process-local proposal job registry hosts `residual:{assessmentId}`. AI units apply only through Phase 12's decision operation, so AI output stays advisory.
- **Web:** every web module the UI plans change exists in the stated shape, and the sampled 17-UI-SPEC strings are verbatim. `safeReviewState` and `AI_PROPOSALS_SLOT_KEY` are questionnaire-side, so they don't collide with 17-16.
- **The gate's static part,** dry-run by lane D with a stand-in base `861b3010`, passes today on every check that must always hold. It fails, as it must, on every check that only the phase can satisfy.

### Decisions for the pilot's ruling (iteration 2)

Each is a worker decision, pending the pilot's confirmation. The revision is written to the recommendation.

1. **The base.** `PHASE_17_BASE` is the HEAD after the plan-check commits, recorded under "The base" below. Every Phase 17 check is a single segment from it. A mid-phase fast-forward means a re-check and Phase 19.1's two-segment form.

2. **17-02's Keycloak-path exception.** Recommendation: approve D-67 as written, with this exception:

   > **Reviewed exception (Keycloak paths, Phase 17).** Plan 17-02 changes exactly two files whose paths name keycloak:
   >
   > - `apps/backend/src/keycloak/development-fixture-subjects.ts`: one entry, `"riley.chen@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03"`, and the file comment's "the two local fixture people" becomes "the local fixture people";
   > - `docker/keycloak/import/idambox-realm.json`: one user, `riley.chen`, in Jane's shape, with that id and the local-only non-temporary password `riley`.
   >
   > These are the development-only persona subject for the risk owner who is not the Requestor (D-67), kept consistent with ADR 0004's fixture subjects:
   >
   > - The id continues the sequence `…e01` and `…e02`.
   > - `developmentFixtureSubject` writes it only with the development identity on and provisioning off.
   > - "The fixture ids match the local realm import" (`apps/backend/tests/keycloak-identity.unit.test.ts`, which is run but not changed) proves the two files agree.
   >
   > No Keycloak flag changes. No `.env` file is read or changed. Keycloak is not started and no volume is reset. No other realm setting, client, scope, mapper or role changes. `docker/README.md`, whose path does not name keycloak, gains the user's rows.
   >
   > iam's realm digest pin (`docker/midpoint/e2e/journey-seed.test.mjs:52`) changes again. It is already stale at HEAD since lms `4667c6b8`, and iam re-pins it. lms's reader of the realm (`apps/backend/tests/lms-token-binding.unit.test.ts`) reads clients only.
   >
   > The phase gate checks the exception: the files changed since `PHASE_17_BASE` whose paths name keycloak are exactly these two, and their change is exactly the one entry and the one user.

   **The alternative** follows Sam's and Maya's precedent. Riley gets no Keycloak subject and no realm user. Then no Keycloak path changes, no exception is needed, and iam's pin is untouched. D-67's local Keycloak walk of the flow is lost. Choosing it reverses a locked decision.

3. **lms's frozen fixed inputs (X4).** Recommendation:

   - **(a)** 17-02 leaves `navigation.ts` unchanged. A new `apps/csrm/e2e/helpers/persona-sign-in.ts` exports `signInAsPersona(page, 'Payroll Manager')`, with `signInAs`'s steps.
   - **(b)** `risk-owner-journey.spec.ts` keeps one journey function and runs it as two tests in the desktop project, `the risk owner journey at 1440 @journey` and `… at 375 @journey`.
     - Each test sets every actor's viewport.
     - `JourneyContext` gains `viewport`, and slices read it instead of `primaryViewport(testInfo)`.
     - `response-stage.spec.ts`'s both-width test does the same.
     - `playwright.config.ts` stays unchanged, per Phase 19.1's ruling 2.
     - The Phase 17.1 check restates 17.1-18 to match.
   - **(c)** 17-10 changes exactly the two UI-D14 assertions in `design-system-conformance.spec.ts:207`, `:209` (the region `With others`, and the alert `We couldn’t load requests with others`). This is the only fixed-input change, gate-checked to those four diff lines. 17-10's summary records the file's new digest. The pilot carries it to the operator for an lms exception, because lms's exceptions are approved by the operator.

     The alternative keeps the region's old name, against UI-D14.

4. **The contract digest strategy (X1), following Phase 19.1's ruling 3.**
   - One closed `PHASE17_CONTRACT_DELTA` in `contract-catalogue.integration.test.ts`, created by 17-03 and extended by each later contract plan in the same commit as its change:
     - additions are removed by key;
     - Phase 17's operations are asserted to carry the bearer, then leave `servedHuman`;
     - modified and removed existing keys are restored from a closed before-image fixture, `apps/backend/tests/fixtures/phase17-contract-before.json`, copied from `PHASE_17_BASE` and restored in the base's key order.
   - Both digests and the 129 stay byte-identical.
   - The change is disclosed as a compatibility position in `phase-17-response-rounds.md`'s Affected Workstreams, as Phase 19.1's change (1) was.

5. **New refusal sentences (new copy, in the G-6 records for approval).**
   - Service identity, people search: "CSRM people search is refused to automation identities."
   - Service identity, the rounds read and the three response operations: "CSRM responses are refused to automation identities."
   - Human-only, nomination: "CSRM risk owner nomination requires a human Security Analyst."
   - Human-only, opening and closing rounds and the response decisions: "CSRM response rounds require a human Security Analyst."
   - Residual reassessment joins `RISK_AI_PROPOSAL_OPERATIONS` and keeps its existing sentence.
   - Also derived copy:
     - the Home partial failure "We couldn’t load requests with others" (Phase 11's approved "We couldn’t load {noun}" with 17-UI-SPEC §14.2's noun);
     - the export label "With other participants" (UI-D14).

6. **The people-search event.** Name it `people.search` (outcome `searched` or `refused`), as a Phase 14 security event under the `csrm.security_event` prefix, in place of 17-01's `csrm.people.search`. D-54 asks only for "a stable event name".

7. **iam's compatibility positions** (stated in `phase-17-participant-read.md`'s Affected Workstreams):
   - The search keeps iam's registered-service exclusion and adds agent-role holders.
   - It needs two characters.
   - It refuses the service identity with 403, and its matrix row becomes `everyPerson(200)`.
   - Owner writes keep the registered-service 400 and its messages.
   - `RequestorReleasedAssessmentDetail` leaves the specification. iam and lms read the file but never that schema.

8. **17-17's report copy (B12).** Copy `17-UI-SPEC.md` verbatim into `apps/csrm/src/lib/performance/approved-copy/`, with its README row, and have the guard read it among its contracts for the report modules. This extends Phase 19's R1 contract set (the pilot's ruling of 2026-10-17).

9. **Route budgets.** Extend Phase 19.1's headroom rule to Phase 17:
   - `/app/risks/{documentId}` and `/app/requests/{documentId}` at most 295,000 bytes;
   - `/app` at most 300,000;
   - the editor `/app/review/assessments/{documentId}` at most its 460,000 override.

   Each figure is measured since T0 in each plan that runs `performance.spec.ts` and in the gate. An executor stops and reports before a breach. The participant page stays outside the key routes: D-72 is met by its server render and the on-demand client form, and 17-17's summary says so.

10. **The analyst-participant destination (W18).** Approve the exception to 19.1 D-08 and D-17 that 17-UI-SPEC §12 needs. A `response-requested` in the `requestor` or `risk-owner` part, for a recipient who is a human Security Analyst, opens `/app/review/assessments/{id}#your-response`. It is recorded in the Phase 19.1 amendment, and the assumption-delta test is extended.

11. **17-14's scope.** 27 files and 4 tasks, with a scope note, and no split, as 17-10's 25 files and 19.1-04's 19 were accepted.

12. **D-65's descriptions.** Restate `function.risk_assessments.risk_assessment_details_read_only.api.02` and `.api.03` too, since 17-07 widens those reads (B-I4).

13. **Telling iam and lms.** The pilot carries these to the operator:
    - iam's stale realm pin (decision 2);
    - the conformance spec's digest (decision 3c);
    - every `globals.css` edit (a token input of lms's visual manifest) and every `served-operations.json` change (digest-listed in lms's contract-batch record, `lms-platform-packages-approval.md:428`), which each plan's summary records.

    No csrm unit edits an iam or lms record, test or evidence file.

The re-check revisions (rounds 1 and 2) added four decisions that the plans cite as "17-PLAN-CHECK.md iteration 2, decision N" but that were never listed here. They are listed now with their text as the plans state it, so that the pilot's rulings of 2026-11-06 cover 1 to 15.

14. **iam's owner test (re-check RA-B1; 17-05 Task 2; disclosed in `phase-17-participant-read.md`, position (2)).** D-20 stays: the request's assigned analyst is refused as risk owner on every path, the risk update included. iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` test "risk and treatment owner creates and updates reject services and keep persisted owners unchanged" (:116-128) PATCHes `riskOwner: protectedId` and expects 200, while the file's earlier test (:91) assigns `protectedId` as the request's analyst. So 17-05 Task 2 makes the minimal edit to that one test, keeping its intent (registered services refused; a protected human and an ordinary human accepted):
    - for `riskOwner`, the protected-human acceptance names a protected human who is not the request's assigned analyst, created in that test the way the file creates `protectedId` (`runManualProtection`, username `selector-protected-owner`);
    - one added assertion proves `riskOwner: protectedId` is refused with 409 `OWNER_IS_ASSIGNED_ANALYST` and the risk unchanged;
    - `treatmentOwner` keeps `protectedId`; nothing else in iam's file changes, and 17-05 Task 2's verify runs it and compares the rest of the file with the base.

    The precedent is Phase 19.1's disclosed edit of lms's `lms-role-migration.integration.test.ts` (19.1-04), accepted by the pilot on 2026-10-24. The alternative: iam changes its own test before 17-05 executes, and 17-05 Task 2 takes that change as a precondition.

15. **lms's two count pins (added in the re-check revisions; 17-05, 17-09, 17-11, 17-13, 17-14; disclosed in `phase-17-response-rounds.md`'s Affected Workstreams).** lms's `apps/backend/tests/lms-transport-identity.unit.test.ts` (lms 02-07; its test "register selects the named content-API strategy and every served human route selects it", :143) proves its invariant (every served human route names `idambox-keycloak`; `unbound` is empty) and pins two change detectors beside it:
    - `assert.equal(settings, …)` (:160, 114 at `a3695eb9`): the `strategies: ["idambox-keycloak"]` literals in the 20 route files its `02-07-PLAN.md` lists, `routes/csrm-assessment.ts` and `routes/risk-proposals.ts` among them;
    - the non-SCIM served count (:165, 132 at `a3695eb9`), read from `docs/references/served-operations.json`.

    Every Phase 17 plan that serves a new human operation (17-05, 17-09, 17-11, 17-13, 17-14) raises, in the task that regenerates the inventory, the served count by its number of new served operations and the settings count by the number of those literals it adds to the 20 files (none for a route in a new router file), each from the value the file holds before that plan, changes no other line of the file, and runs it. Each plan's acceptance and the gate's `LMS_COUNT_SCOPE` prove it. The precedent is 19.1-04; the alternative is that lms makes the two counts generic before Phase 17 executes, as lms did with `withoutNewFunctions` in `815f8852`.

16. **The residual run's default task line (17-16 Task 3; new copy, pending the pilot's approval).** `ai-run-sheet.tsx`'s `RISK_DEFAULT_TASKS` (`:225-228`) gains `'residual-reassessment': 'None: the AI reassessed residual risk from the mitigation controls'`, and `ai-run-sheet.test.tsx` gains its case. Without it a residual run started with no instruction (source `default-task`, which 17-14 Task 1 allows) would read the questionnaire fallback `None: the AI suggested the questions it judged still needed`, and no UI-SPEC holds a residual line. The line follows 16-UI-SPEC §10.3's `None: the AI …` form with 17-UI-SPEC's terms. 17-16's summary records it for the pilot.

17. **The gate's form (17-19 Task 3; re-check B15).** The gate's static checks are frozen in `17-gate-static.sh`, committed by the plan check before `PHASE_17_BASE` and never edited during execution, because one command of their length is truncated by the harness's Bash transport. 17-19 Task 3's verify is the wrapper, byte for byte the worker's `17-19-gate-wrapper.sh` (checked with `cmp`). The wrapper runs, in order: Node and pnpm; the listener probe (round 3); the base read from `17-01-SUMMARY.md`; the script's integrity (present at the base, unchanged in every commit since, its working-tree text with carriage returns removed equal to the base's); `bash -c` of that text; then `api:check`, typecheck, lint, the web suite, the Strapi suite, the full Playwright run, the route check (decision 9) and the clean tree. Round 3's revision of the script is listed under "Re-check round 3" below.

## Re-check round 3 (2026-11-06)

### Why a third round, and what it checked

- **Rounds 1 and 2 (2026-10-26).** Their lane reports are `17-PLAN-CHECK-recheck-A.md` to `-D.md` and `17-PLAN-CHECK-recheck2-A.md` to `-D.md`. In round 2, lanes A, C and D found no blocker and no warning. Lane B found two blockers and one warning on 17-10 (R2B-B1, R2B-B2, R2B-W1), one warning on 17-09 (R2B-W2) and one info on 17-07 (R2B-I1). The revision for round 2 was paused at the operator's instruction and committed unverified in `86375239`.
- **The delta.** Since iteration 2's `861b3010` the branch received:
  - lms's Phase 3, the LMS domain model, merged at `037a87f3`: 30 content types under `apps/backend/src/api/lms-*` with no route, its boot steps in `apps/backend/src/index.ts`, its seeds after every CSRM seed, four development people with fixed Keycloak subjects (`…e11` to `…e14`) in `development-fixture-subjects.ts` and the realm import, and 27 new `apps/backend/tests/lms-*` files;
  - the demo workstream's container and showcase infrastructure (`apps/csrm/e2e/showcase/`, `docker/showcase/`, `playwright.config.ts`'s `testIgnore`, `next.config.ts`'s opt-in standalone output, `helpers/requests.ts`'s optional asset name);
  - csrm quick tasks 261106-cc6 and 261106-cl7, and the pilot's quick task 261106-j9v (`baa99507`, `4fcf5a6d`, a test-only fix of `UX07_LABEL_EQUALS_HEADING` in `apps/csrm/e2e/navigation-and-home.spec.ts`, lines 290 onward).
  
  `.planning/PROJECT.md` ("The shared backend") requires the plan check to be re-run against them. The specification, both catalogue copies, `contract-catalogue.integration.test.ts` (the pins `e8435422…` and `e35454762…` and the count 129 hold at HEAD, `:3110`, `:3121`, `:3132`), `lms-transport-identity.unit.test.ts` (114 and 132), `seed-csrm-data.ts` and every web source file but one test are unchanged since `861b3010`.
- **Host portability, a new class of blocker.** Every verify, hard rule, the gate and the executor rules must behave the same in Git Bash on Windows (GNU tools, bash 4 or later) and on the macOS host (bash 3.2, BSD tools).

**Method.** The worker completed the round-2 revision, re-based the plans and made them portable (`22b87a55`). Four parallel, read-only `gsd-plan-checker` lanes then checked every plan against that HEAD from one brief: round 2's open findings and their fixes, the delta, the portability rule, M1 to M8 with their canonical fixes, and the pilot's rulings. The lanes were A (17-01 to 17-05), B (17-06 to 17-10), C (17-11 to 17-14) and D (17-15 to 17-19, the gate and the executor rules). No lane ran a suite, a build or a server, and dry runs used throwaway clones in the scratchpad. The lane reports are `17-PLAN-CHECK-recheck3-A.md` to `-D.md`. The worker then fixed every finding (`7db4a979`).

### What the worker's revision changed before the lanes (`22b87a55`)

- **Round 2's findings.** R2B-B1 (the csrm-owned pins `contract-catalogue.integration.test.ts:1004-1008`, `:1281`, `:1282`, `:1285`, `:1337`, `:1367` and `contract-response-parity.test.ts:1034`, `:1252`, `:1258-1262`), R2B-B2 (`request-schema.ts:280` and `:317`, `analyst-home.tsx:20` and the typed fixtures), R2B-W1 (`request-schema.ts:134`), R2B-W2 (17-09's participants from `participantsOf`, with the scan in Tasks 1 and 3) and R2B-I1 (17-07's right-hand predicate admits dots) were already written in `86375239`. The worker confirmed each against the code, and lane B confirmed them with dry runs. 17-19 Task 3's wrapper is now byte for byte the worker's `17-19-gate-wrapper.sh`, written with the Write tool and checked with `cmp`, with the portable listener probe as its first check after Node and pnpm.
- **The delta.**
  - Every plan's "Checked against HEAD" header was restated at the code of `a3695eb9`.
  - The baselines (M3) were restated: web 6,777 of 6,777 (261106-cc6); Strapi 3,713 tests, 3,677 passed, 0 failed, 36 skipped (261106-cl7); Playwright 291 passed and 40 skipped of 331. The last figure is the pilot's baseline run at `a3695eb9` on the macOS host (31.1 minutes: 290 passed, 40 skipped and 1 failed, `navigation-and-home.spec.ts:296`, a test race that 261106-j9v fixes).
  - Ruling 2 was restated for lms's four people. The fixture comment's "Jane and Bob for CSRM" becomes "Jane, Bob and Riley for CSRM", and Riley's realm user goes directly after Bob's.
  - Drifted anchors were restated: in 17-02, the fixture file, the realm blocks and `docker/README.md` :414-419, :432-433, :449 and :453; in 17-19, `playwright.config.ts` (+1 line) and `helpers/requests.ts` :39 and :49.
  - iam's realm pin (`docker/midpoint/e2e/journey-seed.test.mjs:54`) is now current at HEAD (lms `cf6af1c5`) and goes stale at 17-02.
  - Two lms fixed visual inputs have stale digests from before the base: `playwright.config.ts` (`a71f56c6…` against its exception's `1feda922…`) and `next.config.ts` (`f91d12aa…` against its frozen `cd33f9c5…`, with no exception). Both are recorded as the operator's (decision 13), never as Phase 17 changes.
  - A new conflict, lms's realm count pin, is decision 18 below.
- **Portability.**
  - The listener rule `netstat -ano | grep -E ':(1337|3000) .*LISTENING'`, which passes vacuously on macOS, was replaced by the pilot's portable Node probe in all 19 plans, the executor rules and the gate wrapper.
  - "in Git Bash" became "in a POSIX shell (Git Bash on Windows; bash 3.2 with BSD tools on macOS)".
  - Every automated verify runs under bash from a file written with the Write tool (decision 19).
  - The executor rules gained a "Shell" section, and their Node, listener, line-ending and Long commands lines were restated for both hosts.
- **The pilot's rulings 1 to 15** are marked approved wherever the plans cite them.

### Probes (worker, after both revisions)

- **Structure.** `verify plan-structure --ws csrm`: all 19 plans are valid, with 0 errors and 0 warnings. `frontmatter validate --schema plan --ws csrm`: all 19 are valid. (`check verify-command-paths` and `check verify-failure-directions` do not exist in this host's gsd-tools.)
- **Syntax.** All 57 `<automated>` commands and `17-gate-static.sh` pass `/bin/bash -n` under bash 3.2.57: 58 of 58 before the revision and 58 of 58 after.
- **Portability grep** (`portability-probe.sh`, BSD grep), over the 57 commands and the gate:

  | Construct class | Before | After |
  | --- | --- | --- |
  | bash-4-only (`declare -A`, `mapfile`, `${v,,}`, `\|&`, globstar, `&>>`, `coproc`, `wait -n`) | 0 | 0 |
  | GNU-only flags and tools (`sed -i` without a suffix, `sed -r`, `grep -P`, `find -printf`, `stat -c`, `date -d`, `head -n -N`, `timeout`, `readlink -f`, `sha256sum`, `tac`) | 0 | 0 |
  | Windows-only paths and tools (`/c/…`, `cygpath`, `cmd //c`, `.cmd`, `netstat`) | 0 | 0 |
  | `wc -l` output compared as a string | 0 | 0 |

  The one `wc -l` is in 17-10 Task 4 and is compared with `-eq`, which accepts BSD's padding (tested). The one unquoted list variable, `$FIXED`, is inside the gate, which runs under `bash -c`.
- **Prose instructions** across the plans, `17-VALIDATION.md` and the executor rules:

  | Instruction | Before | After |
  | --- | --- | --- |
  | `netstat -ano` as the listener check | 21 | 0 |
  | "in Git Bash" as an instruction | 20 | 0 |
  | Node pinned to `v24.19.x` | 1 | 0 |

  The remaining hits are the rules that name those constructs as forbidden.
- **The gate's dry run** (`gate-dryrun.sh`, in a throwaway `--shared` clone, under `/bin/bash` 3.2 with BSD tools, against a stand-in base). The planned end of Phase 17 passes: the records approved, Riley in both Keycloak files per ruling 2, the conformance spec's two replacements, iam's owner-test edit, lms's two counts raised, and lms's realm count per decision 18. All 20 scoped mutations fail:
  - the realm user appended last, another user changed, Riley not in Jane's shape, a whitespace-only realm edit;
  - the fixture comment unchanged, the entry moved, `keycloak/config.ts` touched;
  - lms's realm count raised by two, another line of that file changed, lms's transport count lowered, another lms test touched;
  - iam's test edited outside its owner test, an owner-test token missing;
  - `docker/showcase`, iam's evidence, an lms record or lms's planning touched;
  - a third conformance change, an awaiting line left, a new CSS file.
  
  Lane D's 22 further mutations all fail, except a CRLF copy of the fixture file, which git stores as LF. `wrapper-dryrun.sh` proved the wrapper's integrity part: a clean copy and a CRLF working copy pass; an edited working copy, a committed edit and an empty base line fail.

### Verdict and merged findings (round 3)

| Lane | Plans | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | 17-01 to 17-05 | 0 | 1 | 3 |
| B | 17-06 to 17-10 | 1 | 1 | 2 |
| C | 17-11 to 17-14 | 3 | 1 | 1 |
| D | 17-15 to 17-19, the gate, the executor rules | 1 | 3 | 4 |
| **All lanes** | | **5** | **6** | **10** |

Merged, that is **2 blockers, 6 warnings and 10 info**: R3B-B1 and R3C-B1 to B3 are one defect, which the worker also found in 17-05. Every finding is fixed in `7db4a979`, except the items that are the pilot's to decide (decisions 18 and 21).

**Verdict: PASSED after the revision, with one open blocker for the pilot: decision 18 (lms's realm count pin).** 17-02 Task 1 is written to the worker's recommendation but cannot run until the pilot records a ruling: its precondition and its verify's first check fail closed.

| Id | Severity | Plans | Finding | Disposition (`7db4a979`) |
| --- | --- | --- | --- | --- |
| X6 (R3B-B1, R3C-B1 to B3) | blocker | 17-05, 17-09, 17-11, 17-13, 17-14 | lms's `apps/backend/tests/lms-transport-contract.unit.test.ts` (lms 02-07, `:51-57`) asserts that the working tree's `Object.keys(paths)` equals `git show HEAD:docs/references/specification.json`'s. Each of these tasks adds a specification path and ran the full Strapi suite before its commit, so the suite failed on a correct implementation (dry runs: `KEYS_DIFFER`, then `KEYS_EQUAL` after the commit). No plan named the test. | The contract-digest hard rule in all 19 plans now says a task that adds a path commits before any full suite and verifies on the committed tree, and the test is never edited (ruling 13). The five tasks commit first. Rows 17-05-03, 17-09-03, 17-11-03, 17-13-03 and 17-14-04 say so. |
| R3D-B1 | blocker | the gate | Iam's owner-test edit (decision 14) was gate-checked by file name only, against ruling 13 as corrected. | The gate gained `IAM_OWNER_TEST_SCOPE` in 17-05 Task 2's form: the rest of the file equal to the base's with carriage returns stripped, and the owner test holding its five tokens. 17-19, `17-VALIDATION.md`, 17-01 and 17-05 name it. Dry-run proven. |
| R3A-W1 | warning | 17-02 | Decision 18's lms line was scope-checked in prose only. | Lane A's dry-run command is now in Task 1's acceptance. |
| R3B-W1 | warning | 17-10 | The export's About-sheet queue chip (`apps/backend/src/csrm/exports/export-views.ts:330`, printed at `:396`) kept "Awaiting Requestor". | It changes in Task 2, is listed in Task 2's files, and the acceptance grep also covers `apps/backend/src`. |
| R3C-W1 | warning | 17-12 | Tasks 1 and 2 edit files under the ownership scan without naming the participant source or running the scan. | The participants come from `participantsOf`, and both tasks' verifies run the scan (rows 17-12-01 and 17-12-02). |
| R3D-W1 | warning | 17-19 | The must-have truth and `<verification>` omitted the new checks. | Both restated. |
| R3D-W2 | warning | 17-19 | The header cited `requests.ts:36`, `:46` and said no `createDraftRequest` exists. | Restated as :39 and :49; `createDraftRequest` (:103) is noted as existing and unused. |
| R3D-W3 | warning | 17-18 | `navigation-and-home.spec.ts:365`, `:529` drifted with 261106-j9v. | Restated as :373 and :537. |
| R3A-I1, R3A-I2 | info | 17-01, 17-02 | The base's writer was "the worker" in two places; 17-02's scope note said 16 files. | Both say "the pilot"; the scope note says 17 files. |
| R3A-I3 | info | this record | It lacked the rulings, decisions 14 to 17 and the base line. | Added here. |
| R3B-I1, R3B-I2 | info | 17-10, 17-09 | `navigation-counts.test.ts`'s helper wording; the participant order. | The helper keeps three keys and returns four; the re-sort by name is stated as deliberate. |
| R3C-I1 | info | 17-14 | Ruling 11 approves 27 files; the plan lists 31. | Decision 21. |
| R3D-I1 | info | 17-18 | Round 2's R2D-I2: the five contract-unbounded fields were not named. | Named in the parity entry. |
| R3D-I2 | info | the executor rules | The clean-tree list omitted `?? example-risk-assessment-questions/`; a full Playwright run was "about 32 minutes". | Both aligned. |
| R3D-I3 | info | the gate | The frozen gate hard-codes decision 18's recommendation. | The pilot rules on decision 18 before `PHASE_17_BASE`. |
| R3D-I4 | info | the gate | The demo's `docker/showcase`, which renders the realm, was unprotected. | Added to the gate's unchanged paths. |

### Decisions for the pilot's ruling (round 3)

Each is a worker decision, pending the pilot's ruling. The revision is written to the recommendation.

18. **lms's realm count pin (open blocker; raised by the delta).**
    - **The conflict.** lms's `apps/backend/tests/lms-domain-development-people.integration.test.ts` (lms 03-12, merged after iteration 2's base) asserts at `:61` that the realm import holds exactly 7 users: Jane, Bob, lms's four people and the service account. The CSRM Strapi suite runs this test. Ruling 2 adds Riley's user, so the test fails from 17-02 on. Ruling 13 as corrected allows csrm no edit to an lms-owned test beyond decisions 14 and 15. The rulings cannot all hold at today's tree.
    - **Recommendation.** Approve one more disclosed edit, in decision 15's pattern:
      - in 17-02 Task 1's commit that adds the user, that one line goes from `7` to `8` and nothing else in the file changes;
      - lms's other tests in the file pass unchanged (lane A read it in full: nothing else counts users or roles that Riley changes, and lms's `$or` seed lookup never matches Riley);
      - the participant-read record discloses it in position (10), the summary records it for the operator, and the gate proves its scope (`LMS_PEOPLE_COUNT_SCOPE`: exactly that line, raised by exactly one).
      
      The plans and the gate are written to this. To approve it, the pilot adds a line to this file whose text, with bold removed, starts `- Decision 18: approved by the pilot on YYYY-MM-DD`. 17-02 Task 1's precondition and the first check of its verify look for that line, and they stop the task until it exists.
    - **Alternatives.**
      - (b) lms changes its own test first, for example counting the users it owns. 17-02 then takes that change as a precondition and edits no lms file. The base moves, so the plan check is re-run.
      - (c) Riley follows Sam's and Maya's precedent, with no Keycloak subject and no realm user. That reverses ruling 2 and D-67's local Keycloak walk.
      
      Either alternative is a planning revision of 17-01, 17-02, the gate (its `OWNED` list and `LMS_PEOPLE_COUNT_SCOPE`) and `17-VALIDATION.md` before `PHASE_17_BASE`.
19. **Verifies run under bash from a file.**
    - **The evidence.** On the macOS host the Bash tool runs the login shell, zsh 5.9. There, unquoted `$VAR` is not word-split, `test a == b` is refused, `$x[...]` is a subscript, and `grep` is a shell function that wraps ugrep. The plans were written for bash.
    - **The rule.** The executor writes each automated verify byte for byte with the Write tool to a file in `$S` and runs it with `bash` (bash 3.2 on macOS, bash 4 or later in Git Bash). That also keeps every backslash. The rule is in every plan's first hard rule and in the executor rules' new "Shell" section, which also lists the portable command forms.
20. **Additions to the operator list (ruling 13).** The pilot carries these to the operator:
    - `apps/csrm/next.config.ts`'s stale lms digest (demo `80a1fa7b`; `f91d12aa…` against its frozen `cd33f9c5…`, with no exception), beside `playwright.config.ts`'s;
    - iam's realm pin (`docker/midpoint/e2e/journey-seed.test.mjs:54`), current at HEAD and stale from 17-02 (this replaces decision 13's "already stale");
    - decision 18's lms line, if approved;
    - lms's Phase 3 batch verifier, `scripts/lms/verify-phase3-contract-batch.mjs`, which lists the specification and both CSRM catalogue copies as no-change for its completed batch. Phase 17 changes all three, and no CSRM gate runs that verifier.
21. **17-14's scope.** Ruling 11 approved 27 files and 4 tasks. The plan now lists 31 files: the re-check rounds added four, each explained in its scope note. Recommendation: confirm 31 under ruling 11.

### The pilot's rulings (2026-11-06)

1. **The base:** approved as written. PHASE_17_BASE is the HEAD after the plan-check commits, and every check is one segment from it. A mid-phase fast-forward means a re-check and Phase 19.1's two-segment form. (The pilot records the line after quick task 261106-j9v lands; see "The base" below.)
2. **17-02's Keycloak-path exception:** approved (D-67; the resume prompt asks to keep ADR 0004's fixture subjects and the realm import consistent). Restated for the lms delta:
   - `development-fixture-subjects.ts` gains exactly one entry, `"riley.chen@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03"`, after Bob's line. Its comment's "Jane and Bob for CSRM" becomes "Jane, Bob and Riley for CSRM".
   - The realm import gains exactly one user, `riley.chen`, in Jane's shape, with that id and the local-only, non-temporary password `riley`.
   - Nothing else in either file changes. No flag, `.env` file or other realm setting changes, and Keycloak is never started.
   - The gate's two Keycloak checks prove exactly that against the base.
3. **lms's frozen fixed inputs:** (a), (b) and (c) approved as recommended. (c) is the only fixed-input change, gate-checked to its four diff lines. 17-10's SUMMARY records the file's new digest, and the pilot carries it to the operator for an lms exception.
4. **The contract digest strategy (X1):** approved as recommended. The closed `PHASE17_CONTRACT_DELTA` and the before-image fixture, with both digests and the 129 byte-identical and never re-pinned.
5. **The new refusal sentences and the derived copy:** approved as worded. They are recorded in the G-6 records, which the pilot approves at their checkpoints.
6. **The people-search event:** `people.search` (outcome `searched` or `refused`) under `csrm.security_event`, approved.
7. **iam's compatibility positions:** approved as listed.
8. **17-17's report copy:** approved. It goes into `approved-copy/` with its README row, and the guard reads it.
9. **The route budgets:** approved. At most 295,000 bytes for `/app/risks/{documentId}` and `/app/requests/{documentId}`, 300,000 for `/app` and 460,000 for the editor, each measured since T0, and an executor stops before a breach.
10. **The analyst-participant destination:** the exception to 19.1 D-08 and D-17 is approved. It is recorded in the 19.1 amendment, and the assumption-delta test is extended.
11. **17-14's scope:** 27 files and 4 tasks, with no split, approved. (The plan now lists 31 files: decision 21.)
12. **D-65's descriptions:** restating `.api.02` and `.api.03`, approved.
13. **Carrying items to the operator** (as corrected by the pilot on 2026-11-06): approved. Carry the listed items to the operator, plus `playwright.config.ts`'s stale lms exception digest. No csrm unit edits an iam or lms record or evidence file. The only edits to iam- or lms-owned tests are decision 14's and decision 15's, each disclosed in its record's Affected Workstreams and gate-checked to its scope.
14. **iam's owner test:** approved. D-20 refuses the request's assigned analyst as risk owner on every path (G-11's separation of duties), so `apps/backend/tests/iam-human-selectors.integration.test.ts` takes exactly the one disclosed edit to its test "risk and treatment owner creates and updates reject services and keep persisted owners unchanged", following the 19.1-04 precedent. The pilot carries it to the operator for iam.
15. **lms's two count pins:** approved. `apps/backend/tests/lms-transport-identity.unit.test.ts` changes only in its two count assertions, and neither count may fall below its base value. The pilot carries it to the operator for lms.

16. **The residual run's default task line:** approved as worded, `None: the AI reassessed residual risk from the mitigation controls`. It follows 16-UI-SPEC §10.3's `None: the AI …` form, and 17-16's summary records it.
17. **The gate's form:** approved. That covers the frozen `17-gate-static.sh`, the 17-19 wrapper byte for byte, and round 3's additions: the listener probe, the realm order and additions-only check, `IAM_OWNER_TEST_SCOPE`, `LMS_PEOPLE_COUNT_SCOPE`, and the iam, lms and demo paths kept unchanged.
18. **lms's realm count pin:** approved, the recommendation (a). Ruling 13 now also allows this one edit to an lms-owned test, in decision 15's pattern:
    - in 17-02 Task 1's commit that adds Riley, `apps/backend/tests/lms-domain-development-people.integration.test.ts:61` goes from `7` to `8`, and nothing else in the file changes;
    - the participant-read record discloses it in position (10);
    - the gate proves its scope (`LMS_PEOPLE_COUNT_SCOPE`).

    The count pins a shared fixture, the realm import that every workstream's development people live in. So the pilot also carries a recommendation to the operator for lms: count only the users lms owns, so that another workstream's persona never needs an edit to an lms test again. Alternatives (b) and (c) are rejected. (b) waits on another workstream's change. (c) would reverse ruling 2 and D-67's local Keycloak walk, for a one-line disclosed edit.
19. **Verifies run under bash from a file:** approved. The executor writes each `<automated>` command byte for byte with the Write tool to a file in `$S`, and runs it with `bash` on either host.
20. **Additions to the operator list:** approved. The pilot carries all four to the operator, with decision 18's recommendation.
21. **17-14's scope:** 31 files and 4 tasks, with no split, confirmed under ruling 11.

- Decision 18: approved by the pilot on 2026-11-06 (recommendation (a): the one disclosed edit of `lms-domain-development-people.integration.test.ts:61` from 7 to 8 in 17-02 Task 1's commit, gate-checked by `LMS_PEOPLE_COUNT_SCOPE`; carried to the operator for lms).

Every decision of iteration 2 and round 3 (1 to 21) is now ruled.

### The base

PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd
Recorded by the pilot on 2026-11-06. The base is the HEAD after quick task 261106-j9v (`8a284be9`), so it includes every plan-check commit and the pilot's rulings (`e9e0465e`). Only this planning-only record comes after it.
