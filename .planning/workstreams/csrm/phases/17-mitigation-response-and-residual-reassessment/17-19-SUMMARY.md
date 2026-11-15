---
phase: 17-mitigation-response-and-residual-reassessment
plan: 19
subsystem: e2e-journeys-and-phase-gate
tags: [playwright, journey, post-demo, response-stage, refusals, api-proofs, gate, coverage]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-02's Riley Chen persona and signInAsPersona; 17-04's people search; 17-05's nomination; 17-06's actor rules; 17-09's rounds; 17-13's decisions; 17-14's residual reassessment; 17-15 to 17-18's editor, participant page, response form, decisions, reassessment and My risk assessments surfaces"
provides:
  - "apps/csrm/e2e/risk-owner-journey.spec.ts: the post-demo journey's first slice (JourneyContext with viewport, JOURNEY_SLICE_BUDGETS_MS, sliceRaiseAndAssess, sliceNominateAndRelease, sliceRespond, sliceDecideAndReassess), run as `the risk owner journey at 1440 @journey` and `… at 375 @journey` in the desktop project"
  - "apps/csrm/e2e/response-stage.spec.ts: SC1's refusals and the people search, the editing pause and round 2's carry-forward, and the release tail and notifications at 1440 and 375"
  - "apps/csrm/e2e/helpers/journey-guards.ts (expectNotFoundForMaya, expectApiRefusals), helpers/strapi-api.ts (strapiRequest), helpers/response-journey.ts (the shared browser steps); harness-urls.ts exports strapiOrigin"
  - "COVERAGE.md and Phase 17's full gate record"
affects: [17.1, 17.2, 20]

actuals:
  tokens: 24160  # chars/4 over the realised diff 45e45374..HEAD in apps/csrm/e2e, apps/backend/tests and COVERAGE.md (96,640 bytes of added lines, 14 files)
  tasks: 3
  commits: 9  # two test commits, the coverage declaration and six deviation fixes; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A journey as a list of awaited slice functions over one JourneyContext that carries its viewport; each width is its own desktop test with every actor in its own browser context"
    - "Negatives re-proved at every stage change, in the UI (the in-shell not-found page, empty lists, panel and quick find) and in the API (record-scope 404 and the participant 403 reasons), as the named persona with only the development identity header"

key-files:
  created:
    - apps/csrm/e2e/risk-owner-journey.spec.ts
    - apps/csrm/e2e/response-stage.spec.ts
    - apps/csrm/e2e/helpers/journey-guards.ts
    - apps/csrm/e2e/helpers/strapi-api.ts
    - apps/csrm/e2e/helpers/response-journey.ts
    - .planning/workstreams/csrm/phases/17-mitigation-response-and-residual-reassessment/COVERAGE.md
  modified:
    - apps/csrm/e2e/harness-urls.ts
    - apps/backend/tests/export-pipeline.unit.test.ts
    - apps/csrm/e2e/assessment-navigation-lifecycle.spec.ts
    - apps/csrm/e2e/assessment-release-workflow.spec.ts
    - apps/csrm/e2e/request-notes.spec.ts
    - apps/csrm/e2e/navigation-and-home.spec.ts
    - apps/csrm/e2e/design-contract.spec.ts
    - apps/csrm/e2e/risk-curation.spec.ts

key-decisions:
  - "The response stage's shared browser steps live in a helper module, helpers/response-journey.ts, because one Playwright spec cannot import another; the four slices stay exported from the journey spec"
  - "The journey's request names a per-run internet-facing Information System (raiseRequestNamingSystem), because the deterministic draft proposes the Internet Exposure risk only for one and createSubmittedRequest picks the first system its search finds"
  - "The release tail completes each risk for v1 release with Accept and a target date and leaves its owner alone, so Riley stays a participant (completeRiskForRelease would make Jane every risk's owner)"
  - "The full gate exposed stale or racy specs from earlier plans (17-17's participant page, 17-18's export fixture and sidebar count, a pointer race and a toast race); each was fixed test-only and the gate rerun unchanged, passing on its fourth run"

requirements-completed: []

duration: 320min
completed: 2026-11-07
---

# Phase 17 Plan 19: The post-demo journey's first slice, the response-stage spec and the phase gate Summary

**The post-demo journey's first slice now runs in the browser at 1440 and 375:**
- Jane raises a Project request; Bob assesses it, nominates Riley Chen on two risks and releases it for response.
- Riley and Jane respond. Bob decides the responses and has the AI reassess residual risk.
- Maya, Riley before the gate, and Bob are refused at every stage in the UI and the API.

**A second spec proves the rest of SC1 to SC5:**
- the readiness refusals and the not-eligible analyst;
- the two-letter search;
- the editing pause and round 2's carry-forward;
- the release tail and the two notifications at both widths.

**Phase 17's full gate passed on the production build** after seven test-only fixes over three fix rounds. One is to this plan's journey; six are to stale or racy specs from earlier plans that the full run exposed.

## Performance

- **Duration:** about 320 minutes (04:00Z to 09:20Z, 2026-11-07). The four gate runs took about 4.5 hours of it
- **Tasks:** 3 of 3
- **Files:** 14 (6 created, 8 modified)

## What exists now

### `risk-owner-journey.spec.ts`
- **Structure:** one describe, `Post-demo risk-owner journey @journey`. One journey function runs as two desktop tests, `the risk owner journey at 1440 @journey` and `the risk owner journey at 375 @journey`, generated from `[{ width: 1440, height: 900 }, { width: 375, height: 812 }]`.
- **Actors:** each person has their own browser context at the test's viewport, signed in once. Jane, Bob and Maya use `signInAs`; Riley uses 17-02's `signInAsPersona(page, 'Payroll Manager')`.
- **Context and budget:** `JourneyContext` carries `viewport`, the four actors, the records and `api`. Each test's timeout is `JOURNEY_SLICE_BUDGETS_MS = [600_000]` summed.
- **Slices** (each a sequence of `PD17-NN` steps):
  - `sliceRaiseAndAssess` (PD17-01 to 04);
  - `sliceNominateAndRelease` (05 to 07);
  - `sliceRespond` (08 to 11);
  - `sliceDecideAndReassess` (12 to 16).
- **Continuation point:** after the slices, a comment marks where Phase 17.1 appends from `submitFinalAssessment`, Phase 17.2 inserts its contest, and Phase 20 appends treatment tracking.
- **Width:** no slice reads its width from the project.
- **The steps:**
  - Bob records an internet-facing system, and Jane raises a `Project` request that names it. Bob picks it up, generates and releases the questionnaire. Jane answers. Bob drafts and confirms every AI value.
  - Bob dismisses the AI suggestions on the two owner risks. He sets the Internet Exposure risk (ownerTreat) to `Unlikely` × `Minor` (Low) and asserts the Third-Party Dependency risk (ownerAccept) at `Possible` × `Moderate` (Moderate), Accept, with no planned control.
  - Bob uses `Set one owner for every risk` with Jane (the Undo toast; axe on the nomination sheet). He then uses `Set owners by risk` with Riley on the two risks, both found by typing two letters.
  - The card reads `Ready to release for response`. `Release {number} for response?` names `Jane Doe · Requestor` and `Riley Chen · Risk owner of 2 risks`, and a message is added. The panel then reads `Round 1 is open for responses`.
  - Riley opens the assessment from `A Security Analyst asked for your response as a risk owner: …` and again from My risk assessments (`Risk owner · 2 risks`, `Released for response`, `Respond to round 1`). The page shows `Your part: Risk owner` and the risk owner's stage notice. `Your risk` and `Your response` appear on Riley's two risks only, and there is none on Jane's (axe).
  - Riley comments on ownerAccept and submits.
  - Jane adds two controls on ownerTreat: an Existing reconciliation control with evidence, owner Jane, and a Planned file-signing control with a due date, owner Riley. Each owner is found by two letters. At 375 she uses the `Respond on {risk number}` sheet (axe). She submits (axe).
  - Bob opens `Riley Chen submitted a response to round 1: …` and closes round 1. He uses `Add to {risk number}` on the file-signing control with the library control `8.24 · Use of cryptography`, and `Reject` with a reason on the reconciliation control (`Reject proposal`). The added control shows `From Jane Doe’s response, round 1`.
  - Bob uses `Reassess residual risk: {risk number}`, then `Reassess`. `Residual reassessment` lists the cited control under `Sources` and `Counts these planned controls as in place: …`. Each unit is confirmed with its own `Confirm`. The risk ends at `Rare` × `Minor`, still Low.
  - Jane's page reads the With the Security Analyst notice (axe).
- **The negatives** (`expectNotFoundForMaya` and `expectApiRefusals`) run after every stage change: not shared (PD17-04), released for response (PD17-07), and with the Security Analyst (PD17-13 and PD17-16).
  - **Maya in the UI:** the in-shell not-found page on the assessment and on its report. Nothing in My risk assessments, on Home, in her notification panel or in quick find.
  - **Maya in the API:** 404 on the assessment, its risks, a risk's control implementations, the rounds and her own `my_response`.
  - **Riley:** 404 on the assessment and `my_response` before the gate, 200 after it. While the round is open, a save naming Jane's risk is 403 `RESPONSE_NOT_PERMITTED` and writes nothing (savedAt unchanged).
  - **Bob:** 403 `NOT_A_PARTICIPANT` on `my_response` at every stage, and no `Your response` panel or area.

### `response-stage.spec.ts`
- **SC1** (desktop):
  - With no owner, every risk reads `Missing: Eligible risk owner`, `Release for response` is not offered, and `POST …/response_rounds` is 409 `RELEASE_FOR_RESPONSE_NOT_READY`. That still holds with one risk left unowned.
  - In the picker, one letter reads `Type at least 2 letters of a name.` `Bo` lists `Bob Doe` with `aria-disabled` and `Assigned Security Analyst - can’t own a risk`; choosing him (Enter) does nothing (axe).
  - `PUT …/risk_owners` naming Bob is 409 `OWNER_IS_ASSIGNED_ANALYST`.
  - The search API: `?search=a` is 400. `?search=Ri` is 200 with at most 20 rows, each exactly `documentId` and `displayName`, including Riley Chen.
  - An owner on the last risk makes the assessment ready.
- **The pause and round 2** (desktop):
  - While round 1 is open, the editor reads `Editing is paused while round 1 is open. Close the round to edit, decide responses or ask the AI.`, with no `Save risk` and no `Release assessment`. `PATCH /v1/risks/{id}` is 409 `RESPONSE_ROUND_OPEN`.
  - Jane autosaves a comment and does not submit. Bob closes round 1 through `Close round 1?`. The card reads `Round 1 closed {date}. Releasing again opens round 2.`, and he releases round 2.
  - Jane reads `Your unsubmitted response from round 1 is carried into this round.`, with her comment kept.
- **The release tail and notifications at 1440 @journey and at 375 @journey:**
  - Before release: Riley's page has no `Print report` or `Export`. The report reads `This report isn’t available yet` · `You can print it once the risk assessment is released.` · `Back to the risk assessment` (axe). The export is 409 `ASSESSMENT_NOT_RELEASED`.
  - Riley's `A Security Analyst asked for your response as a risk owner: …` shows unread on the Notifications page and is marked read. Riley proposes an Existing control and submits.
  - Bob's `Riley Chen submitted a response to round 1: …` is marked read. Bob closes the round, rejects the proposal, completes every risk (Accept, target date, owners kept) and releases v1.
  - After release: Riley reads `This is the released risk assessment.` with `Print report` and `Export {number}` (axe), and the export is 200. Maya's export is 404, and her API and UI refusals hold at the released stage.

### Helpers and COVERAGE.md
- `helpers/strapi-api.ts`: `strapiRequest(request, { identity, method, path, body? })` against `${strapiOrigin}/api{path}`, with only `x-csrm-dev-identity`. `git grep strapi-api -- apps/csrm/src` prints nothing.
- `helpers/journey-guards.ts`: `expectNotFoundForMaya` and `expectApiRefusals`.
- `helpers/response-journey.ts`: the shared browser steps (deviation 1).
- `harness-urls.ts`: exports `strapiOrigin`.
- `COVERAGE.md`: `No external API integration: Phase 17 adds CSRM's own Strapi operations and uses the existing AI provider through Phase 12's adapter; it integrates no new external API or service.`

## For Phase 17.1

- **Names its check must follow:**
  - `JourneyContext.viewport`;
  - the two desktop width tests `the risk owner journey at 1440 @journey` and `the risk owner journey at 375 @journey`, with no config change;
  - Riley through `signInAsPersona(page, 'Payroll Manager')`;
  - `JOURNEY_SLICE_BUDGETS_MS` (append a budget);
  - the `submitFinalAssessment` comment after `sliceDecideAndReassess`.
- **Recorded risk ratings at the end of the slice:**
  - `ownerAccept` (Third-Party Dependency; Accept, no planned control) is `Possible` × `Moderate`, Moderate.
  - `ownerTreat` (Internet Exposure; Treat; the planned control `8.24 · Use of cryptography` added from Jane's response) was `Unlikely` × `Minor` before nomination and is `Rare` × `Minor`, Low, after the confirmed reassessment.
  - `requestorOnly` holds Jane's other risks at the draft's ratings, read from the form.
  - `roundNumber` is 1. `plannedControlLabel` is the library option's label.
- **The open round:** the slice leaves round 1 closed, every proposal decided, and the assessment with the Security Analyst, unreleased.

## Task Commits

1. **Task 1 (tracer):** `370b1497` test(17-19): add the post-demo risk-owner journey's first slice
2. **Task 2:** `4df9efd1` test(17-19): prove the response stage's refusals, rounds, pause, release tail and notifications
3. **Task 3:** `0705acbb` docs(17-19): record Phase 17's API coverage declaration
4. **Deviation (gate run 1):** `3ce77a2f` fix(17-19): bring the export pipeline's My view fixture to 17-18's visible Stage and Your part (deviation, Rule 1)
5. **Deviations (gate run 2):**
   - `140762d6` fix(17-19): wait for the stored residual values after a reload in the journey (deviation, Rule 1)
   - `679441a9` fix(17-19): follow 17-17's participant page in the lifecycle, release and notes journeys (deviation, Rule 1)
   - `9182f1de` fix(17-19): let the Requestor's sidebar count awaited responses in the navigation journeys (deviation, Rule 1)
   - `d4737ef9` fix(17-19): park the pointer before the design contract reads a RecordLink (deviation, Rule 1)
6. **Deviation (gate run 3):** `508d2bfb` fix(17-19): name each Reject remaining toast in the curation journey (deviation, Rule 1)

The plan is not test-first: its tasks add specs only, so there is no RED/GREEN pair.

## Verification

| Check | Result | Log (`$S` = the scratchpad) |
| --- | --- | --- |
| Task 1 verify (after its commit; worker-accepted root-anchor first line) | **EXIT 0**: `2 passed (1.8m)`, both titles, no skipped, flaky or did-not-run line, clean-tree filter passed | `17-19-T1.log` |
| Task 1 tracer gate | The verify passed end to end before Task 2 (autonomous plan; `auto_advance` and `_auto_chain_active` false; 17-12 to 17-18's precedent) | same |
| Task 2 verify (after its commit) | **EXIT 0**: 4 passed (1.9m), both release-tail titles, no skipped, flaky or did-not-run line, clean-tree filter passed | `17-19-T2.log` |
| Task 1 and 2 iteration runs before the commits | 7 runs, failing on this plan's own first-draft selectors, all fixed before the commits; one run never started because a scripted edit had corrupted the spec (deviation 7) | `17-19-T1-try1.log` to `17-19-try7.log` |
| Task 3 verify `cmp` | The written block is byte-identical to `$S/17-19-gate-wrapper.sh` (`cmp` silent, before each of the four runs) | — |
| Gate run 1 (`0705acbb`) | EXIT 1 in the Strapi suite: 3,910 tests, 3,869 passed, **5 failed** (export-pipeline: "no extractor for stage"), 36 skipped, 2,065.3 s; Playwright not reached | `17-19-gate-run1.log` |
| Fix check after `3ce77a2f` | `export-pipeline.unit`, `exports.integration` and `export-vocabulary.unit`: 93 passed, 0 failed (18.5 s) | `17-19-fix-exports.log` |
| Gate run 2 (`3ce77a2f`) | EXIT 1 in Playwright: 286 passed, **10 failed**, 40 skipped (37.7 m), flaky 0; Strapi 3,874 passed, 0 failed, 36 skipped of 3,910 (2,064.1 s) | `17-19-gate-run2.log` |
| Fix check after the four fixes | The seven touched specs in both projects: 61 passed, 1 failed (a second stale `Released risk assessment` read in the same release spec), then that spec 1 passed (57.7 s) | `17-19-fixcheck.log`, `17-19-fixcheck2.log` |
| Gate run 3 (`d4737ef9`) | EXIT 1 in Playwright: 295 passed, **1 failed** (`risk-curation.spec.ts`'s journey, a toast race, deviation 8), 40 skipped (33.2 m), flaky 0; Strapi 3,874 passed, 0 failed, 36 skipped of 3,910 (2,062.7 s); web 264 files, 7,208 passed | `17-19-gate-run3.log` |
| Fix check after `508d2bfb` | `risk-curation.spec.ts` in both projects: 8 passed, 0 failed (3.1m) | `17-19-fixcheck3.log` |
| **Gate run 4 (`508d2bfb`)** | **EXIT 0**: every check in the record below | `17-19-gate.log` |

### The gate record (run 4, `508d2bfb`)

| Check | Result |
| --- | --- |
| Node and pnpm | v24.22.2 and 11.24.0 |
| Listener probe | Ports 1337 and 3000 free (no `LISTENING` line) |
| `PHASE_17_BASE` | `8a284be969f8505790bb71857417561aab00dfcd`, read anchored from `17-01-SUMMARY.md`; a commit and an ancestor of HEAD |
| `17-gate-static.sh` integrity | Present at the base (`git cat-file -e`), unchanged in every commit since (`git diff --quiet`), and its working-tree text with carriage returns removed equal to the base's |
| The static script, run with `bash -c` | Passed, printing nothing. Every check below held, and the log holds none of `KEYCLOAK_EXCEPTION_SCOPE`, `CONFORMANCE_EXCEPTION_SCOPE`, `IAM_OWNER_TEST_SCOPE`, `LMS_COUNT_SCOPE`, `LMS_PEOPLE_COUNT_SCOPE` or `LISTENING` |
| Records and amendments | Both records and the seven amendments carry the pilot's approval and their Affected Workstreams, with no awaiting line left; no `phase-17-notifications.md` |
| Glossary, direction and coverage | The two glossary entries, the six direction labels, and `COVERAGE.md`'s declaration |
| Content-type freeze | Exactly the four approved schema files |
| Catalogue | Both copies identical (`cmp`) |
| Keycloak paths and the exception's scope | Exactly the persona's two files. The realm adds one user, Riley, directly after Bob, equal to Jane but for Riley's own fields and the password `riley`, in an additions-only diff. The fixture subjects add Riley's one entry and the comment reads `Jane, Bob and Riley for CSRM` |
| Flags, development identity, middleware | No Keycloak flag changed in an `.env*.example`. `development-identity-enabled.ts`, `development-runtime.ts`, `csrm-development-identity.ts` and `config/middlewares.ts` are unchanged since the base |
| Dependencies and budgets | No manifest, lockfile or workspace file changed; `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` unchanged |
| Pins | The iam- and lms-owned digest pins and the bearer count 129 unchanged |
| lms's fixed visual inputs | Only `design-system-conformance.spec.ts` changed, exactly 17-10's two UI-D14 replacements |
| iam- and lms-owned tests | Exactly the three allowed files. iam's changed only inside its owner test, which holds its five tokens. lms's transport counts went from 114 to 121 and from 132 to 141 (each at or above the base), with no line added or removed. lms's realm count went from 7 to 8, its only change |
| Protected paths and CSS | iam's, lms's and the demo's records, evidence, tooling and planning (`docker/showcase` included) unchanged; no CSS file added; `src` never names the Strapi helper |
| `api:check` | Exit 0 (`schema.d.ts` unchanged; `update-index` refreshed) |
| typecheck and lint | Exit 0. The style check scanned 512 files with 0 violations |
| Web suite | 264 files, **7,208 passed**, 0 failed (32.95 s). The plan's baseline was 6,777 at `a3695eb9`; 17-18 ended at 7,208 |
| Strapi suite | **3,910 tests: 3,874 passed, 0 failed, 36 skipped**, 2,074.8 s. The baseline was 3,677 passed and 36 skipped of 3,713; 17-16's rerun was 3,874 passed and 36 skipped of 3,910 |
| Playwright, full run (both projects) | **297 passed, 0 failed, 0 flaky, 40 skipped**, 33.1 m. The baseline was 291 passed and 40 skipped of 331; this plan adds 6 desktop tests (2 journey, 4 response-stage) |
| Per-width checks | Jane, Riley, Maya and Bob at 1440 and 375 in both journey tests and both release-tail tests: every negative and axe scan above |
| `ROUTE_BYTES` (desktop, measured since `T0`) | `/app/risks/{documentId}` as the Security Analyst: **265,566** (limit 295,000). `/app/requests/{documentId}` as the Requestor: **291,650** (295,000; headroom 3,350). `/app` as the Requestor: **232,561** (300,000). `/app/review/assessments/{documentId}` as the Security Analyst: **431,506** (460,000). None reads `HEADROOM_FAIL`. At 17-18 they were 265,567, 291,649, 232,561 and 431,524 |
| Clean tree | The canonical filter passed; the only other line was the tolerated generated-types rewrite, restored afterwards |
| **Exit** | **EXIT=0** (run 4 started 08:08:42Z and ended 09:17Z) |

## Deviations from Plan

1. **[Rule 3] A file beyond the plan's list: `apps/csrm/e2e/helpers/response-journey.ts`.** Playwright does not allow one spec to import another, and Task 2 reuses Task 1's arrangement steps. So the shared browser steps live here:
   - actors and sign-in contexts;
   - raising, pick-up, the questionnaire, the draft and Confirm remaining;
   - the risk form's residual and release fields;
   - nomination, release for response and close round;
   - the participant response area, proposed controls and submission;
   - notifications.

   The four slices stay exported from the journey spec, as Phase 17.1 cites them. Commit `370b1497`.
2. **[Rule 1] The export pipeline's My view fixture (`3ce77a2f`).** Gate run 1 failed 5 of `export-pipeline.unit.test.ts`'s tests with `CSRM export view my-risk-assessments has no extractor for stage.`.
   - **Cause:** 17-18's `5be58f38` made the vocabulary's `stage` and `yourPart` visible after `Request title`, as its plan asked, but the test's fake My view had no extractor for them. 17-18 ran only the export files it changed, not this one.
   - **Fix:** the fake rows and extractors now carry both. The instant test reads `Released` at column 6 and the CSV row `"ASM-001","Payroll upgrade","Released","Requestor","High",2026-10-01`. Test-only.
3. **[Rule 1] This plan's own journey race (`140762d6`).** In gate run 2 the journey read the treat risk's residual likelihood once, straight after a reload, and found `""` at both widths; it passed alone. `expectResidual` now awaits each field (PD17-03 and PD17-15).
4. **[Rule 1] 17-17's participant page in three specs (`679441a9`).** 17-UI-SPEC §6.1 and §17 retitled the participant page's record `Risk assessment {number}` and replaced `Originating assessment request` with `Request summary`, whose `Request` is a RecordLink to the request page, after the lifecycle. Three specs still read the old page and failed in gate run 2:
   - `assessment-navigation-lifecycle.spec.ts` (both projects): the Requestor's page now proves the Request summary link, its title and the order lifecycle, then request summary, then assessment. The analyst page's originating-request section and order are unchanged. Maya's not-found also proves no Request summary.
   - `assessment-release-workflow.spec.ts` (two reads): the article is `/^Risk assessment ASM-/`.
   - `request-notes.spec.ts` (both projects): Jane opens the request from Request summary's `RAR-E2E-NAV-OWNER-001`.

   None of these is an lms fixed input.
5. **[Rule 1] The Requestor's awaited-response count in `navigation-and-home.spec.ts` (`9182f1de`).** 17-UI-SPEC §14.2 (17-18) counts awaited responses on `My risk assessments`. Once `response-stage.spec.ts` leaves round 2 awaiting Jane, the mobile project's two UX07 checks failed:
   - one read the label exactly;
   - the other counted only `/app/requests` and `/app/questionnaires` as her own work.

   They now read `navigationText('My risk assessments')` (both occurrences, the desktop one included) and count `/app/assessments` as her own work.
6. **[Rule 1] A pointer race in `design-contract.spec.ts` (`d4737ef9`).** At 375 the alerts list's first RecordLink read the hover underline (`rgb(20, 20, 19)` against the reference's `rgb(107, 105, 98)`; `.record-link:hover` sets it). The pointer, left where sign-in's click put it, rested over the phone card's link. `visibleRecordLink` now parks the pointer first, as 17-10's `ad18bb07` did. The spec is not an lms fixed input.
7. **[Tooling, no commit affected] A scripted edit during Task 1's iteration** used `String.replace` with a replacement holding `` $` ``, which pasted the file's prefix into the journey spec. Next's build type check refused it ("Failed to type check" in the web server's start) in two iteration runs. I repaired it before the Task 1 commit; later scripted edits use `split`/`join`.
8. **[Rule 1] A toast race in `risk-curation.spec.ts` (`508d2bfb`).** Gate run 3 failed the curation journey once; it had passed in run 2. Both bulk rejections were judged by the bare text `rejected.`. The rewrite's `N changes rejected.` Undo toast was still up when the suggestion request's `N proposals rejected.` was recorded, so the read matched two toasts (a strict-mode violation; the trace shows both kept). Each is now judged by its own toast, named from its button. The spec passed in both projects alone. It is not an lms fixed input.
9. **[Tooling] Generated Strapi types.** Every Playwright boot rewrote `apps/backend/types/generated/contentTypes.d.ts` with +198 −0. I checked it once with `git diff`: additions only, for Phase 17's types (`csrm-assessment-round`, `csrm-round-response`, `csrm-response-item`, their relations on the assessment, risk, control implementation and user) and the gate pair `sharedWithParticipantsAt`/`By`. Each time I restored it with `git checkout --` and never staged it.

## The pilot's ruling during this plan

- **The stop rule** (`9c40baac`, recorded in `17-PILOT-RULINGS.md` while run 3 ran): "the same gate fails after three genuine fix attempts" is for one failure that persists through three genuine fixes. Runs 1 to 3 failed on different failures, each diagnosed and fixed, with the count falling from 10 to 1. So the toast race was fixed test-only and the gate run a fourth time, which passed.

## Executor decisions (pending the pilot's confirmation)

1. **The shared steps module** (deviation 1), in place of exporting arrangement steps from the journey spec.
2. **The journey's request names a system.** It names a per-run internet-facing Information System that Bob records (`raiseRequestNamingSystem`, with `createCompleteDraftRequest`'s fields and `assessmentType: 'Project'` passed from the spec), in place of `createSubmittedRequest`.
   - **Why:** the deterministic draft proposes the Internet Exposure risk only for an internet-facing system or a hosting answer, no seeded system is internet-facing, and `createSubmittedRequest` takes the first system its search finds.
   - `response-stage.spec.ts` uses `createSubmittedRequest` as the plan says.
3. **The release tail keeps the owners.** It completes risks for v1 release with Accept and a target date and leaves owners alone. `completeRiskForRelease` would make Jane every risk's owner, so Riley would stop being a participant before the release.
4. **Riley's `RESPONSE_NOT_PERMITTED` proof runs once, right after release for response and before Riley submits.** A submitted response is refused `RESPONSE_ALREADY_SUBMITTED` first. It reads `savedAt` first, and proves the refused save left it unchanged. Riley's 200 on the assessment after the gate is the positive control that makes each 404 a scope refusal.
5. **The service identity.** The E2E database seeds no registered source service, so the browser spec proves the search's projection: at most 20 rows, each exactly `documentId` and `displayName`. The service identity's exclusion stays proven where it can be seeded: `people-search.integration.test.ts` and iam's `iam-human-selectors.integration.test.ts`.
6. **Bob's notification is read in its named form,** `Riley Chen submitted a response to round 1: {number} · {title}` (§12's named row). Read state: the journey opens items from the header panel, which reads them. The release tail marks them read on the Notifications page and checks `data-unread` and `Mark as unread` at both widths.
7. **Maya's My risk assessments is read by its rows:** no link to the assessment, and `No risk assessments match these filters`. The search chip repeats the term, so a whole-page text check cannot be used.
8. **The not-eligible analyst is chosen by keyboard** (ArrowDown to his option, Enter). Playwright refuses to click an `aria-disabled` option, and the keyboard path proves "choosing does nothing".
9. **Visible copies.** DataTable renders its table and its phone cards, and the residual comparison renders its table and cards. Facts are read from the visible copy, and the reassessment's Sources and counts line are matched by the control title (`Use of cryptography`), not the full label.
10. **Test grouping.** `response-stage.spec.ts` groups SC1's refusals with the search in one test, and the pause with round 2 in another, each on its own records. The other tests carry no `@journey`.
11. **Fixing the other plans' specs (deviations 2, 4, 5, 6 and 8).** They are test-only alignments with the approved 17-UI-SPEC (§6.1, §14.2, §17), or a pointer race, in specs that are not lms-frozen; none is a product failure. The gate was rerun unchanged after each fix round: four runs, three fix rounds.

## Open items (the brief)

- **The assignment-offer gap:** untouched. No file of this plan names that code.
- **Assessment-level AI values:** this plan adds no AI path. The journey only confirms a Risk-level residual reassessment.
- **Two contract texts:** untouched.

## For the pilot to pass to lms

- `apps/csrm/app/globals.css`: unchanged. `docs/references/served-operations.json`: unchanged.
- No lms fixed input changed. `playwright.config.ts` and `e2e/helpers/navigation.ts` are untouched, and the gate's fixed-input check proves it.
- lms's count pins are unchanged by this plan (the gate's values: 121 and 141; realm users 8).

## Identifiers and lines that differ from the plan's citations

- `harness-urls.ts`'s `strapiOrigin` was at :31, as cited. It is now exported at :32, below its doc line.
- `requests.ts`'s helpers are at :39, :49 and :103, and `assessment-release.ts`'s `completeRiskForRelease` is at :36, all as cited. This plan does not use `completeRiskForRelease` (decision 3).
- `risk-curation.spec.ts`'s `strapiAs` starts at :61; its comment is at :60, as cited.
- The editor's risk cards carry `data-risk-card`, and their number is the card title. The History pill is in a menu below 768px, so the number is not read from it.
- The participant page's record article is `Risk assessment {number}` (17-17).

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-17-53:** every negative in the UI and the API at both widths.
- **T-17-54:** run-unique records, and the clean tree after each run.
- **T-17-55:** only `x-csrm-dev-identity`, the helper under `e2e/`, and `src` never naming it.

## Self-Check: PASSED

- **Files:** the six created files exist (`risk-owner-journey.spec.ts`, `response-stage.spec.ts`, `helpers/journey-guards.ts`, `helpers/strapi-api.ts`, `helpers/response-journey.ts`, `COVERAGE.md`).
- **Commits:** the nine commits `370b1497`, `4df9efd1`, `0705acbb`, `3ce77a2f`, `140762d6`, `679441a9`, `9182f1de`, `d4737ef9` and `508d2bfb` are in `git log`.
- **Gate:** run 4's log ends `EXIT=0`.
