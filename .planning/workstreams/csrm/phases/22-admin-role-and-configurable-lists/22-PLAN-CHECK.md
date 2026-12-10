# Phase 22 Plan Check

## Iteration 1

## VERIFICATION PASSED

**Phase:** 22 Admin role and configurable lists
**Plans verified:** 25 (22-01 to 22-25)
**Issues:** 0 blocker(s), 0 warning(s), 0 info

### Deterministic probes
- `check verify-command-paths 22`: not_applicable for all 71 commands (no unresolved targets).
- `check verify-failure-directions 22`: ok for all 71 commands (every automated command states its failing direction).

### Coverage

| Requirement | Plans | Status |
|---|---|---|
| ADMIN-07 | 01-10, 12-15, 17-25 | Covered |
| ADMIN-08 | 01, 02, 11, 12, 16, 17, 19, 25 | Covered |

### Phase 22 specifics
- Records before approval: 22-01 Task 2 writes the four phase-22 records and eleven amendments "awaiting the pilot's approval (G-6)"; Task 3 is a blocking checkpoint; Task 4 writes dated approvals; 22-03 (first schema plan) depends on 22-01. 22-01 Task 1 (tracer) only records design-direction extensions, glossary entries and the brief note (no schema). 22-02 (Wave 1, parallel) is pure modules and unit tests, no content-type change.
- `role.admin` in both catalogue copies (22-04, 22-05 and later plans touch the docs and bootstrap copies); Administration writes move to Admin-only Functions while analysts keep reads (22-04 `/me/access` truths).
- Admin fixture (22-17): seed, `development-fixture-subjects.ts` and `idambox-realm.json` changed together; fixture-subject unit test asserts equality; no Keycloak start; OIDC tests stay green.
- Role assignment stays in the identity platform (role-change recording and role holders read only; 22-01 record 1).
- Service agent's explicit Administration grants withdrawn (22-04).
- Settings apply forward; the open round keeps its criteria snapshot (22-06 getters, 22-07 snapshot at "Submit final assessment").
- One append-only change log, one writer, no route writes (22-01 record 2, 22-03); create-only seeds (22-08, 22-11).
- Carried items: Information Asset owner (22-08, record 3); G-20 manual start (22-14, 22-15, 22-24); attachment retention as the records-retention setting (22-05, 22-06, 22-23); read-notification retention declined with recorded rationale (CONTEXT D-17, 19.1 D-34), matching the ROADMAP's "candidate" wording; hidden-types residual (22-01 residual rows, 22-03 test).
- Grants and refusals: Strapi integration tests per plan; Security Analyst without Admin reads but cannot change; direct URLs render the permission state (22-18 to 22-23, 22-25).
- Playwright: 22-25 specs restore settings in teardown, then `git status --short` shows only the three operator items; journey spec stays green under defaults (no new slice, per D-27).

### Dimensions
- Dependencies: linear chain, acyclic, waves consistent.
- Scope: every plan above 15 files (01, 12, 14, 18-22) carries a scope note; 22-20's four tasks are recorded in its scope note (stage2-rules 3a). 22-01's four tasks include one checkpoint.
- Paths: no pre-rename app paths in any phase file.
- Dimension 7c, 11, 12: responsibility tiers respected (authorisation in Strapi against the resolved user); research questions resolved in CONTEXT; PATTERNS analogs cited.

### Structured Issues

```yaml
issues: []
```

### Recommendation
Plans verified. Proceed to `/gsd-execute-phase 22` in Stage 3 (re-run this check just before execution).

---

## Iteration 2

A fresh pre-execution check of the 25 plans, run on 2026-12-05 by the Phase 22 worker against HEAD `29dfdcfbc86b1d55f91fdd459137368343c37025` on `csrm` (Phase 21 complete; its final gate green at `d841b1ffa`: web 374 files, 10,540 tests; Strapi 7,865 tests, 7,802 passed, 0 failed, 63 skipped; Playwright 381/0/0/40; every route within its limit). The tree was clean.

### Why a fresh check

The plans were written on 2026-10-01 against the *planned* outputs of Phases 10 to 21; iteration 1 passed them without reading built code. Since then every earlier phase was built, and Phases 18, 20 and 21 adopted the canonical forms (21-PLAN-CHECK, iteration 2, "Canonical forms (21)", and the rulings P21-E1 to P21-E11) that none of these plans carry. The shared backend: since `PHASE_21_BASE` (`4d34e541`) the only merges are PR #72/#73 (csrm) and #74/#75 (lms); #74 touched only `apps/lms/**` and #75 only `.github/workflows/*` and `docs/guides/*`, so no other workstream changed `apps/backend`. lms, iam and demo call no Administration operation (lane A).

### Method

- Worker probes (`$S/worker22/lane-brief-common.md`): every plan keeps the Windows `ProgramData` preamble, "Git Bash" and `netstat`; 22-04 to 22-12 and 22-14 run the full Strapi suite in plan text; 22-01 derives `PHASE_22_BASE` from `git log --grep`, and 22-03, 22-17 and 22-25 pass the word to git; 22-01 has the executor write the approval lines. Pins at HEAD: lms settings 133 and non-SCIM served 197 (`lms-transport-identity.unit.test.ts` :187, :192); human-only `74 + insightOperations.size` (`authorization-matrix.integration.test.ts` :374); the closed deltas through `PHASE21_CONTRACT_DELTA` (:4093); bearer 129 and the legacy digest `e8435422…` (:5897).
- Six parallel read-only `gsd-plan-checker` lanes (`--ws csrm`) from one common brief: A 22-01 to 22-05; B 22-06 to 22-10; C 22-11 to 22-15; D 22-16 to 22-20; E 22-21 to 22-25 with 22-VALIDATION, 22-UI-SPEC and the gate's design; F the carried items (every item earlier phases, records and rulings route to Phase 22, the follow-up amendment's items and Phase 21's deferrals).
- Merge rule (Phases 20 and 21): one defect seen from several lanes is one finding; a file a plan must change but does not list is a blocker when it crosses a guarded boundary.

### Lanes

| Lane | Plans | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | 22-01 to 22-05 | 9 | 9 | 3 |
| B | 22-06 to 22-10 | 6 | 8 | 2 |
| C | 22-11 to 22-15 | 6 | 8 | 3 |
| D | 22-16 to 22-20 | 7 | 6 | 3 |
| E | 22-21 to 22-25, gate, VALIDATION, UI-SPEC | 8 | 10 | 3 |
| F | carried items (39 rows) | 9 | 8 | 4 |
| **All lanes** | | **45** | **49** | **18** |

### Verdict and merged blockers

**Verdict: ISSUES FOUND.** Merged: **27 blockers.** The design of 22-CONTEXT holds against the built code where it was checked (X-74 to X-80 are free, Phase 21 ended at X-73; the catalogue copies are byte-identical; the policy and matrix names exist; Strapi already hides a type with `pluginOptions` (`lms-public-rate-limit-bucket`); the Admin's 403 on the analyst queue is planned). Warnings and info are in the lane reports and are each closed in plan text by the revision or routed with a reason; the re-check confirms.

| Id | Plans | Finding (evidence at HEAD) | Fix | Ruling | Lane ids |
| --- | --- | --- | --- | --- | --- |
| G-B1 | all 25 | No canonical form: Windows preamble, `netstat`, full Strapi suite and full suites in the foreground, the base from `git log`, no `grading:build`, no form 6b, 14, 15, 17. | Forms (22) below. | no | A-B1, B-B1, C-B1, D-B7, E (once) |
| G-B2 | 01 | The executor writes the approval lines (T4, :115, :122, :282-303). | Form 11 (22). | no | A-B2 |
| G-B3 | 01 | No `## Affected Workstreams` in any record or amendment. | Form 11 (22); lms, iam, demo named. | no | A-B3 |
| G-B4 | 01 | The amendment list misses records Phase 22 narrows: `phase-20-followup-amendment.md`, 17.1 review and peer approval, 18 bulk risk changes and import, 19 import tolerance, 21 AI job history, 07 derived insights, 04 deterministic draft jobs, `phase-20-reminders-and-email.md` (20 D-26 not taken over), the 21 stage-history record (the manual-start cause; LW-08's deferral), and the agent-access records (23 hits). | Ruling 4. | 4 | A-B4, F-W8, C-B3 |
| G-B5 | 01, 04 | FunctionApi numbers differ from the built catalogue: export `.api.07`, template `.api.05`, error report `.api.06`. | Use the built ids. | no | A-B5 |
| G-B6 | 03 to 16 | No `PHASE22_CONTRACT_DELTA`, Phase 22 bearer exclusion or before-images, yet nearly every backend plan changes the specification or catalogue; the legacy digest and bearer 129 would break; `phase20-contract-after.json` pins the moved ids. | Form 7 (22). | 5 | A-B6, B-B2, C-W6 |
| G-B7 | 05, 12, 13, 14 | New routes use `content-api-token` without `global::csrm-app-enabled`; every built csrm route uses `idambox-keycloak` and lms's transport test fails on any other strategy. | Built route form. | no | A-B7 |
| G-B8 | 04, 05, 12, 13, 14 | Pinned counts unlisted: the human-only literal, the manual-start literals' served check (:381), lms non-SCIM served 197 (+3 at 22-05, +4 at 22-12, +5 at 22-13, +2 at 22-14), and 22-14's routes in an lms-counted file (settings 133 → 135). | Ruling 6. | 6 | A-B8, C-B2 |
| G-B9 | 03 | `apps/backend/types/generated/contentTypes.d.ts` is tracked and not listed. | Form 10 (22). | no | A-B9 |
| G-B10 | 06 | "Switch every caller" lists none of the eight AI data policy callers (`assessment-context.ts` hard-codes `"Internal"`). | List them by name. | no | B-B3 |
| G-B11 | 07 | The in-round readers miss `release-mapping.ts:46` and `executive-approvers.ts:129`; the static guard would fail on the built `?? riskAppetite()` fallbacks in `decision-sequence.ts`. | Complete inventory; ruling 10. | 10 | B-B6 |
| G-B12 | none | Follow-up item 4 (serve `reviewerPart`/`reviewerName`) and 17.1 WD-11 (`acceptance-domain.ts:277` hard-codes Low/Moderate): once the appetite is the Admin's, the web's copies (`treatment-domain.ts:186` `decisionReviewerOf`) drift from Strapi. | Ruling 11. | 11 | B-B4, F-B1 |
| G-B13 | none | Follow-up items 6 and 7 (owner read: category, Risk Type, mitigation controls; earlier reviews) in no plan. | Ruling 12. | 12 | B-B5, F-B8, F-B9 |
| G-B14 | none | Follow-up item 3 (`NO_COMPLETION_BASE` 1970 sentinel, `treatment-domain.ts:123`) in no plan. | Ruling 13. | 13 | F-B7 |
| G-B15 | none | Follow-up items 10, 11, 12 (descriptions) in no plan. | Ruling 14. | 14 | F-W1 to F-W3 |
| G-B16 | none | Phase 19's routed security items (an export rate/concurrency bound, a byte bound on a built file) and BE1-09 (a status-filtered export loads its scope before the cap) in no plan. | Ruling 15. | 15 | C-B6, F-B4, F-B5 |
| G-B17 | none | BE2-13 (a bound on concurrent AI provider calls), carried by 22-CONTEXT, in no plan. | Ruling 16. | 16 | F-B3 |
| G-B18 | none | 10 W-1's remainder: the draft start and retry return 409 with no reason (`assessment-workflow.ts:1413-1576`). | Ruling 17. | 17 | F-B6 |
| G-B19 | 04, 18, 25 | 21 D-25 (the Admin gets no metrics) is implicit: no plan names a Phase 21 operation or route in the API, web or browser. | Ruling 18. | 18 | F-B2, A-W5, D-B5, E-B7 |
| G-B20 | 11, 12 | The role record and role holders would cover lms roles (Parent, Student, Tutor) and show lms users to the CSRM Admin. | Ruling 19. | 19 | C-B4 |
| G-B21 | 13 | Saved views lock per owner (`withOwnerLock`, `saved-views.ts:113-128`), not per view; a transfer would check the new owner's limits without that owner's lock. | Ruling 20. | 20 | C-B5 |
| G-B22 | 14 | `STAGE_CAUSE_ACTS` allows one act per cause, and the guard pins 13 causes; 22-14 sends both starts through one cause and lists neither test. | Ruling 21. | 21 | C-B3 |
| G-B23 | 17 | Built paths differ: the realm file is `docker/keycloak/import/…`, the fixture rows are in `docker/README.md`, there is no `verify-keycloak-idp.mjs`, personas seed in `seed-assessment-navigation-lifecycle.ts`. | Built paths. | no | D-B1 |
| G-B24 | 17 | A realm user breaks lms's realm count (`lms-domain-development-people.integration.test.ts:64`, 14) and iam's realm digest (`docker/midpoint/e2e/journey-seed.test.mjs:56`). | Ruling 22. | 22 | D-B2 |
| G-B25 | 17, 18, 21, 25 | `signInAs` in `e2e/helpers/navigation.ts` is an lms fixed input; `helpers/requests.ts` and `helpers/response-journey.ts` `.fill()` Division and Business unit and create an Information System as Bob (:58), used by the fully pinned journey; the frozen gate's `e2e-helpers` group forbids helper changes. | Ruling 23. | 23 | D-B3, E-B1, E-B4 |
| G-B26 | 04, 18 to 25 | Pinned `design-system-conformance.spec.ts:896-906` expects Bob to see `Create Risk Type` and `Import`; specs that create or import reference data as Bob break when writes move (ai-context-provenance, risk-curation, risk-register-workflow, exports-and-imports, accessibility, production-hardening); route measurements for the new Admin routes and the shell modules are missing (forms 14, 15). | Rulings 23 to 25. | 23-25 | E-B2, E-B3, D-B6, E-W2 |
| G-B27 | 16, 22, 24, 25 | Built seams differ: the agent holds 14 Functions, and its proofs include `risk-curation` :650, `contract-catalogue` :940/:1186/:1220 and the provenance unit test (discovery by a foreground full suite is forbidden); the register's division filter is in `risk-register-more-filters.tsx` and Risk Type controls are record pickers; 22-24's `refusal-copy.ts` zero-count cannot pass in scope; there is no frozen `22-gate-static.sh` or empty allow-list. | Plain fixes; rulings 2, 26, 27. | 2, 26, 27 | D-B4, E-B5, E-B6, E-B8 |

### Iteration 2 rulings (worker, 2026-12-05, under the pilot's delegation; each flagged for the pilot's confirmation at 22-01's G-6 checkpoint)

1. **The base.** Form 5 (22): one segment with the first-parent merge walk (P20-E3) from the start, recorded under "### The base" after the revision is committed; every plan reads it from this file. The base descends from `29dfdcfbc86b1d55f91fdd459137368343c37025` and holds `21-VERIFICATION.md`. Its figures are Phase 21's final gate at `d841b1ffa` if `git diff d841b1ffa <base> -- apps packages scripts docs/references docs/design pnpm-lock.yaml package.json pnpm-workspace.yaml` is empty.
2. **The gate.** A frozen `22-gate-static.sh` in `21-gate-static.sh`'s form (as amended through `PHASE_21_GATE`) and an empty `22-playwright-allow-list.json`, both committed before the base. Group changes: `freeze` = exactly the approved schema files (ruling 3); `amendments` the amended records; `direction` X-74 to X-80; `route-budgets` exactly the new `KEY_ROUTES` entries of ruling 25; `lms-count-scope` 133 and 197 + m (m fixed by the revision); `PHASE21_CONTRACT_DELTA` joins the closed deltas; `keycloak-paths` allows exactly the persona files of ruling 22; `pinned-specs` keeps `risk-owner-journey.spec.ts` and `request-pick-up.spec.ts` fully pinned and holds `design-system-conformance.spec.ts` by the hash of ruling 24; `e2e-helpers` allows exactly the files of ruling 23, each hash-pinned; `administration-workflow.spec.ts` changes deliberately (D-27) and is not pinned. 22-25 runs it.
3. **Schema scope.** Seven schema files, as planned (the four new types, `csrm-risk-type`, `csrm-information-asset`, Phase 17's round). LW-08 and MD-04's index on `csrm-stage-transition` are **not** added (see ruling 9). Only 22-03 regenerates and commits `contentTypes.d.ts` (form 10).
4. **Records.** Option (b): full dated Phase 22 amendments, each with `### Affected Workstreams`, to every substantive record G-B4 names (including `phase-20-followup-amendment.md` with the placement below, `phase-20-reminders-and-email.md` and the Phase 21 records saying what is not taken over), and a one-line dated pointer to record 1 in each agent-only record D-09 narrows. Amendments are dated with the execution date; the direction's labels keep `2026-10-01`, as X-68 to X-73 did (A-W8).
5. **The contract delta.** 22-03 creates `PHASE22_CONTRACT_DELTA` (`designNotePrefix: "Phase 22 "`, the next design-note index), `phase22DeltaMissing`, both strips innermost (`withoutPhase22Specification`, `withoutPhase22Catalogue`) and `phase22-contract-before.json`, and a Phase 22 bearer exclusion; each later plan extends it in the commit that changes the contract. Never re-pinned: bearer 129, both digests; the closed deltas (19.1 to 21) and their fixtures are never edited.
6. **Counts.** Every new route names `strategies: ["idambox-keycloak"]` with `global::csrm-app-enabled`, in a new route file lms does not count (22-14's in a new `manual-start.ts`), so lms settings stay 133; non-SCIM served rises in the commit that serves each route, disclosed in record 1's Affected Workstreams for lms. The manual-start operations join `HUMAN_ANALYST_ONLY_OPERATIONS` in 22-14, when they are served (option b), with the literal raised there and its history line; 22-04 lowers or keeps the literal only as the re-grant really moves operations, stated in its task.
7. **Appetite envelope** (A-W2, option a): the built `RiskAppetiteEntry` keeps `exception` and `executiveApproverRequired` derived from `authority`; `treatmentExpected` is the new per-band field D-14 defines, defaulting from decision 8.
8. **Seeds and demo** (B-W4): csrm's seeds become create-only; the shared `reconcileAssessmentRiskTypes` keeps its signature and iam/demo's `applyDemoReferenceData` keeps its current behaviour (an explicit option, default unchanged for that caller), recorded in record 3's Affected Workstreams for demo.
9. **Phase 21's deferrals.** MD-04's one-query episode read and the leadership view's cache are **declined** with the recorded reason that every route is within budget and no slowness has been measured. LW-08 and MD-04's index (a unique `(request, sequence)` index and a required request link) are **deferred to R-08-37's owner** (the PostgreSQL readiness work, where indexes and migrations are proven on the production engine; Strapi's schema sync cannot declare a composite unique index without a migration, and `database/migrations/` stays empty by precedent); the recorder's lock and `FOR UPDATE` remain the control and R-4 stays recorded. LW-06 (`notRecorded` per ageing table) is **deferred to the backlog** with the reason that Phase 22 has no reporting surface and requests predating stage recording age out. Each is written into 22-01's amendment of `phase-21-stage-history.md` and STATE's Deferred Items.
10. **The round's snapshot** governs every in-round act, including naming an executive approver during an open round (B ruling); the built `?? riskAppetite()` fallbacks become the snapshot's evaluator, and the guard pins the corrected inventory.
11. **Follow-up item 4 and WD-11** are built in **22-07**: Strapi serves `reviewerPart`/`reviewerName` on both decision reviews and the approver-needed fact on the participant projection; the same plan deletes the web's `decisionReviewerOf`, its parity test and fixture, and `approverClearingLine`'s hard-coded bands.
12. **Follow-up items 6 and 7** are built in **22-09** (backend): the owner read serves `category`, `riskType {id, name, isActive}` and mitigation controls, and both decision reviews serve their earlier reviews (outcome, reviewer, part, instant, rationale), newest first, with their count; the web renders them in **22-22**, with copy from the 22-UI-SPEC pilot amendments. Accepting an AI proposal whose Risk Type was retired after it was proposed is refused 409 `RISK_TYPE_RETIRED`.
13. **Follow-up item 3** is built in **22-06** (its first contract-extending plan after 22-05): `base.completedAt` becomes nullable in `TreatmentReopeningRequest`, and the web's 1970 sentinel and its comment go in the same plan.
14. **Follow-up items 10, 11 and 12** are built in **22-03**'s contract commit through `PHASE22_CONTRACT_DELTA` with before-images, so the legacy digest is unmoved; item 10 lists the core delete's 409s (`REQUEST_HAS_ASSESSMENT`, `REQUEST_HAS_STAGE_HISTORY`). If the digest cannot be kept by the strip, item 10 is recorded and left to the operator, and the executor stops for the pilot.
15. **Phase 19's routed export items** (a per-actor concurrency bound and a byte bound on a built file around `run-export.ts`, and BE1-09's cap checked before the scope loads) are built in **22-12**, which already extends the export module; the planner may split them into a new plan in 22-12's wave chain if 22-12 would exceed four tasks.
16. **BE2-13** (a bound on concurrent AI provider calls) is built in **22-06**, as a code constant with an `.example` override defaulting to the constant, beside the AI policy getter.
17. **10 W-1's remainder** (reason codes on the draft start and retry 409s) is built in **22-14**, which adds `MANUAL_START_NOT_AVAILABLE` in the same workflow.
18. **21 D-25 is explicit:** 22-04 enumerates every Phase 21 operation (report records, heat map, cycle times, trend, AI assistance, the dashboard and leadership reads) for the `admin` caller (403); 22-18 proves the permission state on every Phase 21 route and an Admin Home with no figures; 22-25's browser sweep visits every Phase 21 route as the Admin.
19. **Role scope** (C-B4, option a): the role-change record and role holders cover only roles whose application is `csrm` (and the users holding them); the narrowing is recorded in record 1's Affected Workstreams for lms and iam.
20. **Shared-view governance locks:** each act takes the owner locks of every owner it touches (the current owner and, for a transfer, the new owner) in a fixed order by owner id, then the view row.
21. **The manual-start cause** (option b): only the draft start records a `manual-start` cause (14 causes; the guard's pin and `STAGE_CAUSE_ACTS` move in 22-14); the questionnaire start is verified not to change the stage. Record 1 of Phase 21 takes a dated Phase 22 amendment (ruling 4).
22. **The realm pins** (D-B2): lms's realm user count 14 → 15 and iam's realm digest are re-pinned in 22-17 under a reviewed Keycloak-path exception, as 17.1-17 did (`d7bd49f76`), each with a dated comment and disclosed in record 1's Affected Workstreams for lms and iam; the persona files are the built ones (`docker/keycloak/import/…`, `docker/README.md`, `development-fixture-subjects.ts`).
23. **E2E helpers** (D-B3, E-B1, E-B4, journey): the Admin joins `SignInPersona` in `persona-sign-in.ts` (callers use `signInAsPersona(page, 'Admin')`), and `navigation.ts` stays untouched. `helpers/requests.ts` and `helpers/response-journey.ts` change only to choose Division and Business unit from the lists (with seeded values) and, in `response-journey.ts`, to create the journey's Information System as the Admin through `strapi-api.ts`, so `risk-owner-journey.spec.ts` stays byte-identical. Those three files are the gate's only `e2e-helpers` exceptions, each pinned by the hash of its diff. If the pinned journey cannot pass without a change to the spec itself, the executor stops for the pilot.
24. **The pinned conformance test** (E-B2): `design-system-conformance.spec.ts:896-906` keeps Bob and asserts the read-only reference page's header (its Export action stacks full-width), the only change to that file, pinned by its hash in `pinned-specs` and `lms-fixed-inputs`; the other specs that write reference data as Bob switch to the Admin persona or to Admin API seeding.
25. **Spec order and full runs.** No full Playwright run may be red: the plan that moves the writes (22-04) and every plan until the browser can act as the Admin keep the existing specs green by moving each affected spec's reference writes to Admin API seeding in the same plan as the refusal; full runs (form 12) at the ends of 22-04, 22-10, 22-17, 22-21 and 22-24, and the gate at 22-25. Form 14: each new route (`/app/admin/configuration`, each `/app/admin/configuration/{key}`, the lists, shared views, role holders and change log pages, and the Admin's `/app`) is committed alone to `KEY_ROUTES` at 300,000 and measured by the plan that adds it; E-1's measurement of `/app` and the shell before every GREEN that touches a shell first-load module. A route over its limit is a stop.
26. **The register's list filters** stay single-value as grouped selects (active, retired, then recorded values not on the list), so the query contract does not change (E-B6).
27. **Refusal copy** (E-B5): 22-24's scope includes 12 §11.2's job-failure copy; its check counts only the AI policy lines, not every "Contact your administrator." in `refusal-copy.ts`.
28. **New copy.** Every string the rulings need that no approved UI-SPEC holds (items 4, 6, 7; the manual start's reason codes; Phase 21's deferred UI items: a reason for the bare `Not available`, one wording for the throughput statistic, X-69's axis-header exception) is drafted by the planner as one `## Pilot amendments (2026-12-05, plan check iteration 2)` section in `22-UI-SPEC.md`, reusing approved words, ending `Pilot amendments status: awaiting the pilot's approval (G-6).` The pilot approves it at 22-01's G-6 checkpoint; the Phase 21 UI items are applied by 22-23.
29. **Declined or deferred carried items** (lane F): IN-104's bounds table and the CPS 230/234 PDF leftovers go to quick tasks, recorded in STATE's Deferred Items; reminder timings (20 D-26) and ageing bands (21 D-12) stay in code, written as "not taken over" amendments (ruling 4).
30. **Settings in Playwright** (E-W1): a spec that changes a setting reads the value first, restores it through the API in its teardown, and a guard at the spec's start fails loudly if the defaults do not hold.

### Canonical forms (22)

These adapt "Canonical forms (21)" as Phase 21 executed them (21-18-PLAN.md holds the latest executed copies; P21-E4 and P21-E7 amended form 17). Every command must pass `/bin/bash -n` (bash 3.2.57).

1. **Preamble:** 21's form 1, byte for byte. 2. **Hard rules:** 21-18-PLAN.md's `## Hard rules (every Phase 21 plan)` first five bullets under `## Hard rules (every Phase 22 plan)`, with Strapi about 80 minutes and Playwright about 55 in full (Phase 21's gate). 3. **Listener probe:** 21's form 3. 4. **Clean-tree filter:** 21's form 4, byte for byte.
5. **The base read:** 21's form 5 with `PHASE_22_BASE`, this file's path, ancestor `29dfdcfbc86b1d55f91fdd459137368343c37025` and `$BASE:.planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-VERIFICATION.md`. No command passes the word `PHASE_22_BASE` to git or derives the base from `git log`.
6. **Long commands:** 21's form 6 and 6b; only 22-25 runs the full Strapi suite; targeted lists per plan (the lanes' lists) with `grading:build` and `tsc -p tests/tsconfig.json` first.
7. **The contract delta:** ruling 5, in 21's form 7 shape, with 21's closed-delta loop in every verify that edits `contract-catalogue.integration.test.ts`.
8. **lms's counts and the matrix:** 21's form 8 with form 5 (22)'s base read and ruling 6's numbers.
9. **The header:** "**Written ahead; checked against HEAD.** Written on 2026-10-01, ahead of Phases 10 to 21, and re-checked (22-PLAN-CHECK iteration 2, 2026-12-05) against `29dfdcfb`: Phases 10 to 21 as built, Phase 21 gated at `d841b1ffa`. Baselines at `PHASE_22_BASE`: the figures under "The base" at the end of `22-PLAN-CHECK.md`. This plan relies on, at that code:" then the corrected reliance list.
10. **Generated types:** 21's form 10, for 22-03 alone. 11. **Approvals:** 21's form 11 for the four records and every amendment; only the pilot writes approval lines; the section-scoped check runs in 22-01's last task, 22-03's precondition and the gate.
12. **Allow-list:** `22-playwright-allow-list.json`, empty; form 12's comparison at the full runs of ruling 25 and the gate. 13. **Form 13:** unused unless a content-bringing merge lands.
14. **Route measurement:** 21's form 14 list as at `d841b1ffa` plus Phase 21's six routes, and ruling 25's new routes. 15. **Web hard rules:** 21's form 15 with Phase 22's shared first-load modules (shell, `config/navigation/navigation.ts`, `lib/api/refusal-copy.ts`, `components/csrm/status-badge.tsx`). 16. **Web checks:** 21's form 16, byte for byte; `approved-copy/22-UI-SPEC.md` added by the first web plan.
17. **Per-unit static checks:** before each plan's last commit, the frozen `22-gate-static.sh`'s `lms-fixed-inputs` and `e2e-helpers` groups, extracted read-only by group name from `PHASE_22_GATE`'s copy (recorded with the base).

**Targeted Strapi lists:** the lanes' per-plan lists (`$S/worker22/lane-A.md` … `lane-D.md`), with form 6b's computed guards where `apps/backend/src` changes.

### The revision (2026-12-05 to 2026-12-06)

Five `gsd-planner` chunks along the lanes (A 22-01 to 22-05; B 22-06 to 22-10; C 22-11 to 22-15; D 22-16 to 22-20; E 22-21 to 22-25 with the frozen gate, the allow-list and the 22-UI-SPEC pilot amendments) revised the plans in place. Chunks A and B were cut off by the session's usage limit and were finished by two resumed planners from the cut-off state; then one reconciliation pass aligned the hand-offs and regenerated `22-VALIDATION.md`; then a small fix pass closed the re-check's findings. Changes of shape, all within the rulings:
- **Plans.** 28 plans. Three splits: **22-26** (from 22-07: Strapi serves the decision reviewer and the approver-needed fact, and the web's copies of the appetite rule go; ruling 11's item 4 and WD-11), **22-29** (from 22-21: the request form's list selects, the suggestions read narrowed to analysts, the helpers' selects and a full run) and **22-30** (from 22-22: the asset owner, reference history, the grouped list filters, the forward-effect Clear). 22-27 and 22-28 are unused. The order is linear: 01, 02 (wave 1) → 03 → 04 → 05 → 06 → 07 → 26 → 08 → 09 → 10 → 11 → … → 21 → 29 → 22 → 30 → 23 → 24 → 25 (waves 2 to 27).
- **The persona.** The Admin persona's backend (the seed through `seedClaimedFixturePersona`, the fixture subject `…5e05`, the realm user `avery.quinn` in `docker/keycloak/import/idambox-realm.json`, `docker/README.md`, lms's realm count 14 → 15 and iam's realm digest re-pinned with dated comments, and `strapi-api.ts`'s `Admin` key) lands in **22-04**, so the specs whose reference writes move to the Admin are migrated to Admin API seeding in the same plan as the refusal and 22-04's full run stays green; 22-17 keeps the web persona (`SignInPersona` in `persona-sign-in.ts`). 22-11 asserts the seed's one `role-assignment` row. 22-10 owns the list seed (with the E2E pairs the helpers type).
- **Counts.** Non-SCIM served 197 → 200 (22-05) → 202 (22-09) → 212 (22-10) → 216 (22-12) → 221 (22-13) → 223 (22-14 to the gate); lms settings 133 throughout; the human-only literal 74 → 66 (22-04, the re-grant) → 68 (22-14, the two starts); realm users 14 → 15 (22-04); `ADMIN_ONLY_OPERATIONS` spreads `REFERENCE_DATA_MANAGE_OPERATIONS` (22-04) and 22-05, 22-09, 22-10, 22-12 and 22-13 append theirs in their serving commits; `PHASE22_CONTRACT_DELTA` (`designNoteIndex: 21`) created by 22-03 and extended in every contract commit; bearer 129 and both digests never re-pinned.
- **The gate.** `22-gate-static.sh` (frozen, 34 groups in 21's form; fails closed with `GATE_STATIC base` until the base is recorded) and an empty `22-playwright-allow-list.json`. Freeze: the seven schema files. Amendments: 18 records, equal to 22-01's list. Route budgets: exactly 11 new Admin `KEY_ROUTES` entries (29 routes measured at the gate). The e2e-helper and conformance pins start `=unchanged` and are amended, each in its own commit after the change, by 22-04 (`strapi-api.ts`, `response-journey.ts`), 22-17 (`persona-sign-in.ts`), 22-18 (`design-system-conformance.spec.ts` in `pinned-specs` and `lms-fixed-inputs`) and 22-29 (`requests.ts`, `response-journey.ts`): each recomputes the hash of its changed-line diff with PINNORM, stops for the pilot on `PIN_DISAGREES`, proves the group fails against the base and moves `PHASE_22_GATE`. `risk-owner-journey.spec.ts` and `request-pick-up.spec.ts` stay fully pinned; `navigation.ts` is untouched.
- **UI-SPEC.** `22-UI-SPEC.md` gains "Pilot amendments (2026-12-05, plan check iteration 2)", items 1 to 9, each naming the plan that renders it, ending "awaiting the pilot's approval (G-6)".

### The re-check (2026-12-06, read-only, HEAD 29dfdcfbc plus the working tree)

Four `gsd-plan-checker` lanes: X (22-01 to 22-10, 22-26), Y (structural pass over the rest), then Y1 (22-11 to 22-17) and Y2 (22-18 to 22-25, 22-29, 22-30, the gate value by value, the UI-SPEC amendments, VALIDATION), because Y did not read the rulings against the plans.

**Verdict: 1 blocker, 6 warnings, 9 info; the blocker and the two plan-text warnings fixed, the rest dispositioned.**

| id | finding | disposition |
|---|---|---|
| RC-Y2-B1 | 17.1 §2.6's approver sheet, coverage line and hint say "High and Critical", but from 22-26 the risks that need an executive approver follow the Admin's appetite: copy that no longer matches its population is a defect (P21-E10). | Fixed: ruling 31; amendment 9; 22-26 Task 3. |
| RC-Y2-W1 | 22-24 rendered reason codes 22-14 never serves. | Fixed: 22-24 and amendment 4 use 22-14's served names (`QUESTIONNAIRE_NOT_SUBMITTED`, `REQUEST_NOT_ELIGIBLE`, `ASSESSMENT_STARTED`, `ASSESSMENT_DRAFT_IN_PROGRESS`); `RISK_TYPE_RETIRED` stays for risk writes only. |
| RC-Y1-W2 | 22-17's verify hard-codes the expected pin hash. | Fixed: a mismatch is `PIN_DISAGREES`, a stop for the pilot with both values. |
| RC-X-W1 | Item 4 and WD-11 moved from 22-07 to the new 22-26. | Ruling 32 (text of ruling 11 amended). |
| RC-Y2-W2 | Ruling 26's grouped selects are built as `SuggestionField` with a `lists` input (`q` needs one character, so a native select cannot list off-list values); single value, query unchanged. | Ruling 33. |
| RC-Y2-W3 | `strapi-api.ts` is a fourth e2e-helper exception. | Ruling 34 (text of ruling 23 amended). |
| RC-Y1-W1, RC-Y2-W4 | Large plans: 22-04 (41 files), 22-26 (39), 22-14 (33), 22-29 (28), 22-18 (26), 22-30 (24), 22-24 (23), 22-22 (21), 22-23 (20); none above four tasks. | Accepted with their scope notes (Phase 20 and 21 practice). |
| RC-X-I1 to I3, RC-Y1-I1, I2, RC-Y2-I1 to I3, RC-Y-I1 | Form 17's position in 22-01; no listener probe in 22-01 (correct); realm pins at 22-04 (ruling 35); hard-coded expected hashes, recomputed in every verify; 22-29's base proof trivially true; the Admin sweep's report keys; 22-17's EXIT lines are targeted runs. | Sound; no change. |

Mechanical probes over all 28 plans: plan-structure valid; `files_modified` equals the union of task `<files>`; every `<automated>` passes `/bin/bash -n`, opens with form 1, probes listeners before any Strapi file, Playwright run or `served-operations:write`, reads the base only by form 5 (22), runs `grading:build` before `tsc -p tests`, and ends with form 4; every long run's `<fails_when>` opens with the recorded `EXIT=0`; no `ProgramData`, `netstat`, "Git Bash" or foreground full Strapi suite outside 22-25; form 6b in every task touching `apps/backend/src`; form 17 before each plan's last commit. About 130 cited identifiers and paths spot-checked at HEAD across the lanes; all exist apart from the Phase 22 products their producer plans declare. 22-09 and 22-10 find their own first commit with `git log --grep='(22-0n)'`, never the base (noted for the executor).

### Rulings 31 to 35 (worker, 2026-12-06, flagged for the pilot at 22-01's G-6 checkpoint)

31. **Approver copy follows the appetite** (RC-Y2-B1): amendment 9 rewords 17.1 §2.6 and §4's approver strings to the risks that need an executive approver (for example `{c} of {t} risks that need an executive approver have one`); rating-based figures (the dashboard's `High and Critical residual Risks`) and 17.1's authority lines are unchanged. Refused: keeping the words, which are right only under the default appetite.
32. **Ruling 11 amended:** follow-up item 4 and WD-11 are built in **22-26** (wave 7, after 22-07); the approver-needed fact is served on the analyst's detail (`AnalystAssessmentDetail.executiveApproverRatings`), where the clearing line renders.
33. **Ruling 26 amended:** the analysts' list filters are `SuggestionField` with a `lists` input (active, retired, then recorded values not on the list), single value, the query contract unchanged.
34. **Ruling 23 amended:** four e2e-helper exceptions: `persona-sign-in.ts`, `strapi-api.ts`, `requests.ts`, `response-journey.ts`.
35. **Ruling 22 amended:** the realm pins and the Admin persona's backend land in 22-04, not 22-17 (the revision).

### Verdict

**PASSED, iteration 2**, after the revision and the re-check's fixes, with rulings 1 to 35 flagged for the pilot's confirmation. The pilot's G-6 checkpoint at 22-01 approves the four records, the eighteen amendments and the 22-UI-SPEC pilot amendments 1 to 9 before any schema, contract or web work.

Lane and re-check reports: the worker's scratch (`$S/worker22/lane-{A..F}.md`, `recheck-{X,Y,Y1,Y2}.md`).

### The base

Recorded by the worker on 2026-12-06, under the pilot's delegation (ruling 1), after iteration 2's revision and the re-check's fixes were committed (`de1b9bdc`). The base holds the frozen `22-gate-static.sh` and the empty `22-playwright-allow-list.json`, descends from `29dfdcfb`, holds `21-VERIFICATION.md`, and comes before any 22 plan's commit. The gate's copy is the base's until a pin amendment moves `PHASE_22_GATE` (each such line is updated in place, so it stays the only matching line).

PHASE_22_BASE=de1b9bdc29aa0891a60505c26d75258047ac9b45

PHASE_22_GATE=fc5bbafd48a97bf9c8977ed3927efd84c2426919
- 22-04 (rulings 23, 25): response-journey.ts and strapi-api.ts pinned at be8aaeabf8b6f372fcb7e023fb940cd206557fa80c5cff1d6d6fbf27b078b59e, 49710d29d6bc5c130a8d5316a0ab82285096ddc59a0323be4f92c633fef8abd6; the previous PHASE_22_GATE was de1b9bdc29aa0891a60505c26d75258047ac9b45.

PHASE_22_P22E1_GATE=1bad3b51d218cad62fdc36059d1da76a3c326979
- 22-04 (P22-E1 items 1 and 4): the protected-paths and showcase groups amended in 1bad3b51d218cad62fdc36059d1da76a3c326979; personas.json, lib.test.mjs and 02-assessment.spec.ts pinned at b3ed7526496ee8e6da6ea2da6473c55c46cf554f1969ca705d3f5de667052641, ad08cee6a0a8acde9ba8e459ac8bdca9b87795042d30c2e0c9ecb3c24f7193af, 696c56835ee9127049dbe081bd2d4010253a9d9cf85af619f71aafb6eccd6e93.

**Baselines at the base** (form 9, ruling 1). `git diff d841b1ffa de1b9bdc -- apps packages scripts docs/references docs/design pnpm-lock.yaml package.json pnpm-workspace.yaml` is empty; the only change outside `.planning/` is the text of `docs/contract-gaps/phase-21-stage-history.md` (P21-E11's MD-01 rewording), which no test or build reads. So the base's figures are Phase 21's final gate at `d841b1ffa` (2026-12-05, dev mode):
- `api:check`, typecheck, the style check and lint: passed (0 style violations over 1,022 files).
- Web: 374 files, 10,540 tests passed.
- Strapi, in full: 7,865 tests; 7,802 passed, 0 failed, 63 skipped.
- Playwright, both projects: 381 expected, 0 unexpected, 0 flaky, 40 skipped.
- Routes: `/app` 239,972; `/app/reports` 267,224; the report routes 276,203; `/app/risks` 285,981; every form 14 route within its limit.
- lms's transport counts: settings 133, non-SCIM served 197. Contract: `USER_BEARER_OPERATION_COUNT` 129, both digests unchanged, human-only `74 + insightOperations.size`.
- Clean tree.

## The pilot's rulings during execution

### P22-E1: 22-01 Task 3 (G-6), changes requested before approval (2026-12-06)

The pilot reviewed the four Phase 22 records, the eighteen amendments, the five pointers, the 22-UI-SPEC pilot amendments 1 to 9 and rulings 1 to 35, against the JDL, `specification.json`, both catalogue copies, AGENTS.md, CONTEXT.md, `.planning/PROJECT.md` ("The shared backend"), 22-CONTEXT, NEXT-WAVE-DECISIONS (G-3, G-20) and the P21 rulings. An independent read-only review supported the review. It ran iam's `journey-seed.test.mjs`, which already fails at HEAD: it pins `37f2b72f…`, the realm computes `69e5b806…`, and the cause is lms's `2cc21984b` and `45ebba53b`.

**Answer: changes requested.** No approval line is written yet. The executor makes the changes below, through a planner revision where a plan changes, and commits them by path. The pilot then re-reads the changed sections and writes every approval line in the pilot's own commit.

1. **Demo's showcase must not break (PROJECT.md, "The shared backend").**
   - The problem: from 22-04, `apps/csrm/e2e/showcase/02-assessment.spec.ts:57-66`, where Bob creates an Information Asset, gets 403. `docker/showcase/personas.json` has no Admin, and no plan touches either file.
   - Put the fix in 22-04, in the same plan and before the refusal lands, as 17.1-18 did with this spec:
     - add a demo Admin persona (`roles: ["Admin"]`, an id in the demo range that `fixed-keycloak-ids.unit.test.ts` accepts);
     - switch the reference-data step to it;
     - prove both in 22-04's verify.
   - Record 1's "the pilot carries it to demo" is replaced by this plan work.
2. **The change log never hides a row (22-02 decision 16 is reversed).**
   - A departed Admin's changes must stay readable and exportable, and the list's total must equal the rows shown (D-26).
   - Record 2 and 22-03's schema add `actorLabel` to `csrm_configuration_changes`: a string snapshot written with the row, as `subjectLabel` is. The person is projected with a nullable `documentId`, shown as the label marked as a deleted user.
   - `parseChangeRow` never drops a csrm row whose actor link is gone.
   - A row that fails the closed vocabulary is counted and surfaced, never dropped silently.
   - Fix it test-first in 22-02's module (a follow-up commit, recorded as a deviation), before 22-03 freezes the schema.
3. **Users who hold only lms roles are never listed, counted or exported in CSRM's role holders.** Record 1:64 is reworded to match 22-12-PLAN:45. The reason is privacy: lms holds children's records under consent rules. Ruling 19 is confirmed on that basis.
4. **Other workstreams are told, and lms's drift is not silently absorbed.**
   - 22-04 re-pins iam's realm digest only after it shows that the realm's diff since `d7bd49f76` is exactly lms's `2cc21984b` and `45ebba53b` plus `avery.quinn`. The diff is recorded in the SUMMARY.
   - Add a task, in 22-04 or the plan that first changes each file, that writes a dated "Shared platform notice" at the top of `.planning/workstreams/{iam,lms,demo}/STATE.md`, in the form Phase 17 used. It names:
     - the six changed other-workstream files;
     - the Administration writes moving to the Admin;
     - `field_suggestions_api` losing `role.requestor`;
     - the agent's withdrawn grants (lms's `lms-requestor-migration.md:15` is narrowed);
     - the role-change middleware running inside iam's provisioning transaction;
     - 22-11's C-W3 guard;
     - the demo Admin persona.
   - iam's milestone is closed, so this is a reviewed exception with a notice. That is the established practice.
5. **Record 1's backward-compatibility statement** must name the three narrowings (the 24 reference writes, `field_suggestions_api`'s Requestor grant, the agent's grants) and disclose the two iam and lms effects in item 4. It must not say "every change is additive". The phase-06 amendment's reach names demo's showcase step.
6. **Record 4 (manual start)** states:
   - the `manual-start` entry in `STAGE_CAUSE_ACTS`: the file, the act, and the from and to stages, consistent with `assessment-drafted` (`questionnaire` or `drafting` to `drafting`);
   - the `requestStatus` the manual questionnaire start writes. No surface may label a questionnaire nobody generated as "Questionnaire generated" (INT-06; AI output is advisory and must not be implied). Use the truthful existing label. If none exists within the closed vocabulary, stop and propose.
7. **Reference data edited in the Strapi admin panel is logged.** Every configuration change must show who made it, when, and the old and new values (SC3). Extend the same Content Manager middleware that records role edits to the four reference types (Risk Types, Controls, Systems, Assets), in the plan that builds that middleware. R-08-48 narrows to what remains.
8. **Ruling 9 is amended:**
   - **MD-04** (query fan-out, about 30 concurrent queries per view) is deferred to R-08-37's PostgreSQL-readiness owner, not declined. The route-byte budgets do not address it.
   - **LW-06** is built in 22-23 as an additive `notRecorded` key. It is a latent D-26 defect, and 22-23 already edits the Phase 21 report pages.
   - **LW-08:** the recorder-side guard (request required, no duplicate latest sequence) is code-only and goes in 22-14, which edits the recorder. Only the database index is deferred to R-08-37.
9. **Ruling 8** says outright that it reverses Phase 10's seed repairs (10-23's seed-owned-value rule, WR-101, D-46 fix 3): an Admin's edit now wins over a seed repair.
10. **Confirmed:**
    - rulings 1 to 7, 10 to 18, 20, 21 and 23 to 35, with ruling 19 per item 3 and rulings 22 and 35 per item 4;
    - 22-UI-SPEC pilot amendments 1 to 9;
    - 22-01 executor decisions 1 to 12;
    - 22-02 executor decisions 1 to 15 and 17 to 19 (decision 8, re-checking the business unit against a changed division, is confirmed as D-19's strict reading).
11. **Knowingly accepted, under decisions 8 and 17 and G-3, and carried to the final report's open questions:**
    - the appetite has no floor, so Critical can be set to the risk owner alone;
    - peer approval can be set to `off`;
    - the Admin's AI ceiling overrides the operator's deployment variable;
    - the Admin may also be a risk owner or executive approver.

    Together these let the person who sets the authority accept risks under it. The compensating controls are the change log, the round's criteria snapshot and the access review. The operator should decide whether a segregation-of-duties rule is wanted.

When items 1 to 9 are in the records and plans, the executor stops again at 22-01 Task 3 and reports the changed sections. The pilot then approves.

### P22-E2: 22-01 Task 3 (G-6) approved (2026-12-06)

**Answer: approved.**

The pilot re-read the sections that P22-E1 changed:
- `f79a8d906`: records 1 to 4, the phase-06 and phase-21-stage-history amendments, the residual register and STATE;
- `97b597022`: the planner revision and 22-UI-SPEC amendments 10 and 11;
- the 22-02 deviation (`d91706c8e`, `ba581b75b`, `55d63358c`).

Items 1 to 9 are met:
- demo's Admin persona and showcase step are in 22-04;
- `actorLabel`, the nullable person and the unreadable rows are counted, so the total equals the rows shown;
- lms-only users are never listed, counted or exported;
- the realm re-pin waits for the drift proof (`REALM_DRIFT_UNEXPLAINED` otherwise), and the shared platform notices go to iam, lms and demo;
- the three narrowings are disclosed;
- record 4 states the stage cause and the request status;
- the admin-panel reference recorder is in 22-11, with no double logging;
- ruling 9 is amended;
- ruling 8 discloses its reversal.

Each approval line is written in this commit:
- the four Phase 22 records;
- the eighteen `Phase 22 amendment (2026-12-06)` sections;
- the 22-UI-SPEC pilot amendments, 1 to 11.

1. **Item 6 is option (a).** The additive step `questionnaire-started` / "Questionnaire started" and a recent-activity kind of the same name, carried through `PHASE22_CONTRACT_DELTA` with before-images. The label is truthful for a questionnaire nobody generated (INT-06), and the approved copy for generated questionnaires stays unchanged. Option (b) would rewrite approved copy for every request.
2. **Correction to P22-E1 item 10:** the confirmed 22-02 decisions are 1 to 17 as numbered in 22-02-SUMMARY, except 16, which is reversed. The extra exports (deviations) and continuing past the tracer are confirmed too.
3. **Confirmed:**
   - 22-02's follow-up decisions F1 to F4;
   - the plan decisions P22-E1 introduced: Dana Ortiz `…5e22`, the gate amendment with OWNPIN, the admin-panel-only reference recorder, the "Name not available" fallback, and LW-08's required link deferred with the index;
   - the R-08-37 wording.
4. **LW-06 must not hide a mismatch.** It may log a queue-ageing mismatch instead of throwing only if the `notRecorded` figure makes the gap visible on the page, so that the figure equals its list (D-26). 22-23's verify proves it.
5. **The showcase proof is static here.** The demo workstream's notice asks demo to re-run the showcase. The final report carries this.

22-01 Task 4 may run, and then `/gsd-execute-phase 22 --ws csrm` continues from 22-03.

### P22-E3: mid-22-12 review and pacing (2026-12-06)

- **Worker ruling P22-W1 is confirmed.** An export `responses` pointer already inside 22-04's whole-operation image is covered (`p.startsWith(q+"/")`), which is the same covering rule 22-23 uses. Only the other twelve pointers get images, and the contract digest is unmoved.
- **22-05 decision 18 and 22-10 decision 8** (no physical unique index on the setting `key` or the list writes; an in-process queue plus row locks): accepted for SQLite development. They go to the code review, and to R-08-37's PostgreSQL-readiness owner as a dated residual sentence, unless the review finds a cheap additive guard.
- **The verifier's carried findings** for 22-07 and 22-26 (fixed High and Critical assumptions in `residualReviewLines`, the stale comments, the date state against `reviewer-missing`, and the unread `treatmentExpected`) go to the GSD verifier as must-check items. A fixed-rating rule after the appetite became the Admin's is a defect, and it is fixed test-first in verification.
- **`apps/backend/.env.example`:** this session's permissions deny reading it. Neither the worker nor the pilot edits it. The two settings (`CSRM_AI_DATA_CLASSIFICATION_CEILING=` and `CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS=`, both empty, with the default stated) go to the operator in the report.
- **Pacing.** Weekly usage is at 86%, and plans cost about 2.9% each in this phase. The worker finishes 22-12, then 22-13 and 22-14, and stops with a STATE handoff. The pilot then decides whether another plan fits below 99%.
- **The executor decisions pending** for 22-03 to 22-12 are reviewed at the phase's close, as Phase 21's were.
