---
phase: 17-mitigation-response-and-residual-reassessment
reviewed: 2026-11-07
depth: deep
diff_base: 8a284be9
diff_ranges: 8a284be9..0718a9e0 (one segment, 17-01 to 17-19 and the pilot's batch C rulings); PHASE_17_BASE from 17-01-SUMMARY.md
files_reviewed: 293
findings:
  critical: 0
  warning: 41
  info: 53
  total: 94
status: issues_found
---

# Phase 17 code review

Seven independent, read-only `gsd-code-reviewer` lanes reviewed Phase 17's own change at `0718a9e0`, at deep depth, in its one segment `8a284be9..0718a9e0` (`PHASE_17_BASE` to the pilot's batch C rulings). Phase 19.1's review is the precedent: the lanes, the IDs, the severities and the "Checked and sound" sections follow it. Phase 17 changed 293 files outside `.planning/` (about 36,000 lines added), three times Phase 19.1's 98, so the lanes are seven, not four.

- **BA** (45 files): backend access: the participant rule and its SQL twin, the participant read and its mask, My risk assessments, owner nomination, G-11's assignment and notes rules, the lifecycle's response step, the people search, exports, the two notification kinds, the policy, Riley and the seeds, and the participant-read record with five Phase 17 amendments.
- **BR** (30 files): backend response stage and the contract: the four content types, release for response and close round, the participant's own response, the response decisions, residual reassessment and the risk proposal workflow, the AI run record, risk history, conflict reasons, the specification delta, served operations, both catalogue copies, and the response-rounds record with two Phase 17 amendments.
- **WD** (43 files): web data layer: the typed services, closed parsers and Server Action schemas, the Server Actions, the pure response and decision domains, the refusal copy and conflict-reason mapping, autosave, the released report data, the development session, and the parity and boundary guards.
- **UR** (31 files): web UI for the response stage and the editor: the Participants section, the nomination sheet and person picker, the release-for-response card, the round panel, the responses and decision form, the residual reassessment form and the AI proposals section, and the participant's response form, items and dialogs.
- **UL** (68 files): web UI for the list, landing and shell surfaces and their data modules: My risk assessments and the participant page, Home, badges, the request stepper, quick find, the register filters, notification items, exports, navigation and counts, the app routes, the role switcher and sign-in, the approved copy, the design direction and the glossary.
- **TS** (37 files): Strapi tests for the response stage, the contract, AI and seeds, with the before-image fixture's faithfulness and the iam and lms test scope.
- **TE** (39 files): the Strapi suites that prove who may read and act, the authorization matrix, and every Phase 17 change under apps/csrm/e2e, with the success criteria map.

Every lane read AGENTS.md, the two approved Phase 17 records with their execution amendments and the seven Phase 17 amendments of earlier records, `17-CONTEXT.md` and `17-UI-SPEC.md` by grep, the plans' threat registers, `17-PILOT-RULINGS.md` and the plan check's rulings 1 to 21. The shared brief listed the eleven items the pilot had already routed to the post-execution pass (the assignment-offer gap, assessment-level AI values, the two contract texts, `TERM_MISSING`, `MyResponse`'s names, the My export's rating before release, the residual-run descriptions, the SUMMARY nits, 17-14 Task 3's commits, the generated Strapi types and the operator items), so no lane re-reports them; where a finding touches one, its lane says so.

Lane bodies are preserved verbatim below, and each finding's severity is its reviewer's own. Nothing is fixed here: the disposition is `17-REVIEW-DISPOSITION.md`. The reviewed-file count is the sum of the lanes. No file is in two lanes, but the lanes read each other's files for context, so some findings name a file another lane owns (see "Overlaps between lanes").

**Scope.** In scope is every file the segment changes outside `.planning/`. Three iam- and lms-owned tests (`iam-human-selectors.integration.test.ts`, `lms-domain-development-people.integration.test.ts`, `lms-transport-identity.unit.test.ts`) carry only the pilot's disclosed edits (decisions 14, 15 and 18), which the gate checks to their scope; lane TS confirmed nothing else changed in them. The two Keycloak-path files carry only ruling 2's exception, which the gate checks; lane BA reviewed them for drift only.

| Lane | Files | Critical | Warning | Info | Total |
|------|-------|----------|---------|------|-------|
| Backend access (BA) | 45 | 0 | 3 | 4 | 7 |
| Backend response stage (BR) | 30 | 0 | 1 | 9 | 10 |
| Web data layer (WD) | 43 | 0 | 5 | 6 | 11 |
| Web UI response stage (UR) | 31 | 0 | 18 | 7 | 25 |
| Web UI list, landing and shell (UL) | 68 | 0 | 9 | 7 | 16 |
| Strapi tests (TS) | 37 | 0 | 3 | 9 | 12 |
| Security-negative tests and e2e (TE) | 39 | 0 | 2 | 11 | 13 |
| **Total** | **293** | **0** | **41** | **53** | **94** |

## Findings index

The titles are the lanes' own. The file is each finding's first cited location; the full evidence and fix are in the lane bodies below.

| ID | Severity | File | Finding |
|----|----------|------|---------|
| BA-01 | Warning | `apps/backend/src/api/csrm-risk/services/risk-curation.ts:215` | Reinstating a Risk can make the request's assigned analyst its current owner, breaking the D-20/G-11 rule that the assigned analyst and the risk owners are always different people |
| BA-02 | Warning | `apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts:363` | My risk assessments' `highestResidualRating` shows participants the AI-proposed residual rating of a Risk that the Risks read masks as `beingPrepared` |
| BA-03 | Warning | `apps/backend/src/csrm/people/eligible-person.ts:67` | The people search treats `%` and `_` as wildcards, so `search=%%` or `__` lists the first 20 eligible people and gets around the two-character minimum |
| BA-04 | Info | `apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts:48` | `namedOwnerDocumentIds` is optional and missing means empty (fails open); `assertAssignedAnalyst` never passes it |
| BA-05 | Info | `docs/references/specification.json` (`MyRequestStatusSummary`, `MyRequestItem`) | Contract text is out of date: "its three counts" (now four), and "an unreleased assessment's identity is never disclosed" (the lifecycle `href` now names it) |
| BA-06 | Info | `apps/backend/src/csrm/exports/export-views.ts:811` | A comment says the stage and part columns are hidden; the vocabulary makes them visible |
| BA-07 | Info | `apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts:410` | Dead ternary: `viewer.kind` is always `"participant"` here |
| BR-01 | Warning | `apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts:348` | A residual unit can be confirmed after its inputs change: staleness checks only the residual fields, so a residual score above the current inherent score, or a rationale citing a removed control, can be confirmed |
| BR-02 | Info | `apps/backend/src/api/csrm-assessment/services/round-responses.ts:357` | The save and submit compare-and-set does not include the round, so a stale tab from round n with `expectedSavedAt: null` saves or submits into round n+1 |
| BR-03 | Info | `apps/backend/src/api/csrm-assessment/services/response-drafts.ts:303` | `carryForwardDraft` carries empty Risk entries, so `carriedFromRound` is recorded for a seed that carries nothing, against its own docstring |
| BR-04 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:168` | The analyst's accept values skip the participant's rules: evidence is not trimmed (a whitespace-only difference counts as `changed` and needs a reason), a Planned control can have no due date or a past one, and `decidedValues.dueDate` is kept when the status becomes Existing |
| BR-05 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:516` | Undoing an accepted owner can be refused with `OWNER_IS_ASSIGNED_ANALYST` or `OWNER_NOT_ELIGIBLE`; the specification's restore sentence lists only `RESPONSE_DECISION_UNDO_UNAVAILABLE`, and the web shows a "Choose someone else" sentence for an Undo |
| BR-06 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:380` | An accepted control whose implementation is later deleted by hand stays `accepted` with no implementation; it cannot be undone or accepted again |
| BR-07 | Info | `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-workflow.ts:523` | A newer reassessment supersedes only the Risks it produced units for; a target Risk with a "no change" result keeps an older run's open units |
| BR-08 | Info | `apps/backend/src/csrm/ai/assessment-context-loader.ts:497` | The residual context's 1,000-item bound counts response items that are never sent |
| BR-09 | Info | `docs/references/idambox-csrm-role-function-api-catalogue.json` (design note 15, `function.risk_ai_proposals.residual_reassessment_api.api.01`); `docs/contract-gaps/phase-17-response-rounds.md:157,225` | Small drift in descriptions: the catalogue says "one named risk or every eligible risk" (1 to 50 are served); the record's rounds read lists per-participant statuses that are not served; the record's enqueue order leaves out `OWN_REQUEST` and the run cap |
| BR-10 | Info | `apps/backend/src/api/csrm-assessment/services/round-responses.ts:83` | Duplicated constants and helpers across the three response-stage modules (`RESPONSE_STATUSES`, `ROUNDS_READ_LIMIT`, `relationId`, `instant`, `personOf`) |
| WD-01 | Warning | `apps/csrm/src/features/assessments/released-assessment-report.ts:122` | The participant loader parses the risk list only as `ParticipantRiskListItem`, but Strapi serves analysts `AssessmentRiskListItem`, so an analyst on `/app/assessments/{id}` (which the My list links every row to) gets the error state once released and the not-found page before. |
| WD-02 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:151` | A save refused for an owner (`OWNER_NOT_ELIGIBLE`, and `OWNER_IS_ASSIGNED_ANALYST`, which U3 doesn't map) stops autosave for good. The fix the copy asks for ("Choose someone else") is never saved, and the participant picker doesn't stop anyone choosing the assigned analyst. |
| WD-03 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:189` | `today` is frozen when the page mounts. After UTC midnight (10 to 11 am in Australia) a server `dueDate` issue on an entered date reads `Enter the date the control will be in place.`, and the blur check runs against yesterday. |
| WD-04 | Warning | `apps/csrm/src/features/responses/response-domain.ts:641` | `wireDraft` ignores the draft's 500-item and 262,144-byte limits, which the form's `maxLength` attributes can't enforce. Going over them answers 400, which stops autosave with no reason given, so "a save never fails for what the form holds" (17-17 decision 2) is not true. |
| WD-05 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:141` | A save the server committed whose answer was lost (timeout) is retried with the old `savedAt` and refused as `RESPONSE_CHANGED`, which says "another tab". `Refresh page` then resets the draft, losing the edits made since (sequence proven from the code; needs a transport failure after commit). |
| WD-06 | Info | `apps/csrm/src/features/responses/use-response-autosave.ts:200` | Server-found issues stay in the error summary after the participant fixes them, until they ask to submit again. |
| WD-07 | Info | `apps/csrm/src/features/assessments/assessment-schema.ts:624` | `ParticipantAssessmentDetail.parts` doesn't check for repeats (the contract says `uniqueItems`), unlike every other `parts` parser this phase. |
| WD-08 | Info | `apps/csrm/src/features/responses/response-actions.ts:228` | Every reason over 500 characters reads `Give a reason for rejecting this proposal.`, including `Reject as already recorded`, whose reason can pass 500 because `controlLabel` may be up to 520. |
| WD-09 | Info | `apps/csrm/src/features/risk-curation/risk-curation-refusal-copy.ts:116` | `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE` on a whole-assessment run (no `riskIds`) reads `This risk needs …`, naming a single risk. |
| WD-10 | Info | `apps/csrm/src/features/responses/responses-service.ts:166` | Nothing tests the service layer: `servedIssues`' path to `error.details.issues` and the service's own input checks. The action tests mock the service, and the route test mocks the risks as `[]`, which is why WD-01 passes. |
| WD-11 | Info | `apps/csrm/src/features/responses/responses-schema.ts:15` | The `ResponseRound` parser exists twice, the English-list helper three times and `formatCount` three times. Two `superRefine` calls cast `context as unknown as …`. |
| UR-01 | Warning | `apps/csrm/src/features/responses/response-form.tsx:209` | The proposed-owner picker offers the assigned analyst. Strapi refuses the whole draft with 409, so every later autosave is blocked and the message is generic. |
| UR-02 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:173` | Undo from the decision note on `Make {name} risk owner` names the new owner as the one restored. |
| UR-03 | Warning | `apps/csrm/src/features/responses/round-panel.tsx:383` | Below 768px the error summary's links do nothing, because the fields sit inside the closed phone sheet. |
| UR-04 | Warning | `apps/csrm/src/features/responses/participants-section.tsx:209` | The nomination sheet's focus trap undoes the move to the Participants heading, so focus ends on `body`. Close and Escape also lose focus. |
| UR-05 | Warning | `apps/csrm/src/features/responses/response-dialog.tsx:45` | The release, close-round and submit confirmations have no Radix trigger, so dismissing them drops focus to `body`. |
| UR-06 | Warning | `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:580` | Starting the whole-assessment reassessment loses focus, and its job has no FE4-03 or FE4-08 focus handling. |
| UR-07 | Warning | `apps/csrm/src/features/responses/response-form.tsx:205` | A proposed-owner reason with no person passes the completeness check and is dropped from every save without telling the user. |
| UR-08 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:338` | When an Undo of `Reject remaining` is refused, the toast is titled `Proposals not rejected` while the proposals stay rejected. |
| UR-09 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:166` | A network failure on Undo removes Undo for good, beside "Try again." with nothing to press. The toast's Undo also stays live after the note's Undo has run. |
| UR-10 | Warning | `apps/csrm/src/features/responses/response-items.tsx:125` | Rollback deletes the applied decision instead of restoring the previous one, so a refused re-decision can show a state the server does not hold. |
| UR-11 | Warning | `apps/csrm/src/features/responses/nomination-sheet.tsx:71` | A kept choice's mode always overrides the mode of the button that opened the sheet. |
| UR-12 | Warning | `apps/csrm/src/features/responses/analyst-responses.test.tsx:169` | Two negative assertions query a next/dynamic control synchronously, so they cannot fail. |
| UR-13 | Warning | `apps/csrm/src/features/responses/participants-section.tsx:78` | The participants table has no row headers on names, which the accessibility contract (1.3.1) requires. |
| UR-14 | Warning | `apps/csrm/src/features/responses/nomination-sheet.tsx:101` | The nomination sheet's and the release message's field errors are neither announced nor focused. |
| UR-15 | Warning | `apps/csrm/src/features/responses/response-form.tsx:412` | The read-only response puts a `<p>` directly inside `<dl>`, which axe reports as a serious `definition-list` violation. |
| UR-16 | Warning | `apps/csrm/src/features/responses/response-form.tsx:145` | `Control removed from your response.` with Undo uses Sonner's `toast.success`, which does not pause, instead of the paused X-14 `successToast`. |
| UR-17 | Warning | `apps/csrm/src/features/responses/release-for-response-card.tsx:190` | `Release for response`, and the picker's options and input, are below the touch-target height at 375. |
| UR-18 | Warning | `apps/csrm/src/features/assessments/assessment-editor.tsx:597` | For an analyst who is the Requestor, earlier rounds read `Not submitted`, because the editor derives the viewer from a risk they own. |
| UR-19 | Info | `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:575` | `{e} risks` is never made singular (`1 risks`), and the job line can fall back to `0 risks`. |
| UR-20 | Info | `apps/csrm/src/features/assessments/assessment-editor.tsx:578` | A failed rounds read adds another permanent toast on every refresh, and its copy describes a different read. |
| UR-21 | Info | `apps/csrm/src/features/assessments/assessment-editor.tsx:1291` | Adding or removing `ResponseDraftScope` around `content` remounts the whole editor tree. |
| UR-22 | Info | `apps/csrm/src/features/responses/decision-form.tsx:566` | A native `<select>` is used where the spec names a Select, and the layout and list helpers are duplicated. |
| UR-23 | Info | `apps/csrm/src/features/risk-curation/residual-reassessment-form.tsx:169` | The spinner has no `motion-reduce:animate-none`, unlike every sibling spinner. |
| UR-24 | Info | `apps/csrm/src/features/responses/response-form.tsx:416` | The read-only draft shows the due date as a raw ISO string. |
| UR-25 | Info | `apps/csrm/src/features/responses/decision-form.tsx:331` | An open `Reject remaining` row can read `Reject 1 proposals` or send an empty batch. |
| UL-01 | Warning | `apps/csrm/src/features/home/requestor-home-presentation.ts:129` | Home's Released assessments footer and rating chips open the widened My list, whose totals no longer equal theirs (X-10). |
| UL-02 | Warning | `apps/csrm/src/features/home/requestor-home.tsx:156` | A Requestor's awaited response appears twice in Needs your action, and the truncation note counts it twice. |
| UL-03 | Warning | `apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx:31` | The document title reads `Released Risk Assessment` at every stage, against UI-D6. |
| UL-04 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:250` | Before release the participant surfaces still name things "released": the risk icon `Released risk`, the empty line, the table name, the refusal and unavailable copy. |
| UL-05 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:196` | The participant page's error state has no `Try again` (§15). A failed response or rounds read now reaches it. |
| UL-06 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:350` | The participant route's skeleton is not §15's: no notice line, panel card or risk cards. |
| UL-07 | Warning | `apps/csrm/app/(app)/app/review/assessments/[documentId]/page.tsx:182` | An analyst-participant whose own-response read fails silently loses their round panel and response area, with no error. |
| UL-08 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:109` | The new Part, Stage and Response selects are 36px tall below 768px, under the 44px touch target. |
| UL-09 | Warning | `apps/csrm/src/features/reports/figure-link-audit.test.ts:273` | The figure-link audit walks a Needs your action footer the Home no longer renders, so it cannot fail on the real footer or the new awaited link. |
| UL-10 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:489` | The participant lifecycle reads `Current lifecycle state: In review` beside the stage badge, and its comment wrongly cites §14.5. |
| UL-11 | Info | `apps/csrm/src/features/assessments/assessment-schema.ts:284` | The client list receives `overallRating` before release while rendering `Not released`, contrary to the page's "only what it renders" comment. |
| UL-12 | Info | `apps/csrm/app/(app)/app/assessments/[documentId]/report/page.tsx:35` | The report route's state before release has no h1. |
| UL-13 | Info | `apps/csrm/app/(app)/app/assessments/error.tsx:11` | The list's error boundary reads `We couldn’t load this page`, not §15's `We couldn’t load risk assessments`. |
| UL-14 | Info | `apps/csrm/src/features/assessments/released-assessment.test.tsx:622` | Two new tests drive a participant with no `participation`, a shape the parse never produces, so they test the generic branch. |
| UL-15 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:411` | `participantsOf` removes duplicate participants by display name, so two people with the same name show as one. |
| UL-16 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:101` | A released row with no release date reads `Not released` on desktop and `Released Not recorded` on the phone card. |
| TS-01 | Warning | `apps/backend/tests/exports.integration.test.ts:2556` | The My export's `filters[stage]=released` check passes when the filter returns nothing, and its released row comes only from the previous test changing the shared participant fixture |
| TS-02 | Warning | `apps/backend/tests/response-schema.integration.test.ts:120,122,283` | Database-wide absolute row counts work only because of test order: "legacy" must run before the gated test, and "one row per link table" before any other round is written |
| TS-03 | Warning | `apps/backend/tests/request-notes.integration.test.ts:343-353` | The "participant-shaped caller" is the harness risk owner, who takes no part in this request, so no test shows a real named risk owner refused on request routes (D-26, T-17-27) |
| TS-04 | Info | `apps/backend/tests/response-rounds.integration.test.ts:417-420` | The `responsesDecided` readiness is proven on an item the product never writes (`kind: "control"`, `position: 0`, a proposal with no `schemaVersion` or `key`) |
| TS-05 | Info | `apps/backend/tests/helpers/strapi-http-harness.ts:1828` | `seedParticipantFixtures` stores Jane's `partsAtOpening` as `["requestor"]` even though she owns P1, which the open operation never writes |
| TS-06 | Info | `apps/backend/tests/responses.integration.test.ts:340-385` | SC5 says "at every stage", but the mounted 404 for non-participants on the rounds read and `my_response` is only exercised while a round is open (and for a former owner) |
| TS-07 | Info | `apps/backend/tests/responses.integration.test.ts:172-175` | No concurrency test for T-17-32 (two saves with the same `expectedSavedAt`, a double submit) or for two concurrent opens |
| TS-08 | Info | `apps/backend/tests/response-rounds.integration.test.ts:378-387` | The 20-round limit is only pinned from above: rounds 3 to 20 are written directly, so a refusal that comes too early (round 20 or sooner) would still pass |
| TS-09 | Info | `apps/backend/tests/ai-provider-residual.unit.test.ts:153` | Two of the "no person reaches the provider" entries ("Private Requestor", "Private Owner") are never seeded, so those checks cannot fail |
| TS-10 | Info | `apps/backend/tests/contract-catalogue.integration.test.ts:3602` | Phase 17's widening of `NotificationKind` and `Notification` is removed with Phase 19.1's delta, and no test pins the published enum against `NOTIFICATION_KINDS` |
| TS-11 | Info | `apps/backend/tests/contract-catalogue.integration.test.ts:3248-3250` | The catalogue before-image check looks up an index in the unfiltered array and reads it from the filtered one: a fragile check that would fail when nothing is wrong |
| TS-12 | Info | `apps/backend/tests/responses.integration.test.ts:176`; `apps/backend/tests/assessment-workflow.unit.test.ts:102` | Two comments claim coverage the assertions next to them do not provide |
| TE-01 | Warning | `apps/csrm/e2e/risk-owner-journey.spec.ts:165-169` | "A nominated owner reads nothing before release for response" is checked before Riley is nominated, so in the UI it proves nothing beyond Maya's case |
| TE-02 | Warning | `apps/backend/tests/fixtures/authorization-matrix.ts:1172,1251,1305`; `apps/backend/tests/request-notes.integration.test.ts:343` | No test sends the request, notes or attachments read as an actual participant who is not the Requestor; the seventh caller is only ever an outsider on those rows |
| TE-03 | Info | `apps/csrm/e2e/response-stage.spec.ts:164-212`; `apps/csrm/e2e/helpers/journey-guards.ts:143` | Round 2, Riley after submitting, and a participant's save after closure are never guarded in a journey |
| TE-04 | Info | `apps/csrm/e2e/helpers/response-journey.ts:432-436`; `journey-guards.ts:72-80` | The notification control is clicked straight after `goto('/app')` without the hydration retry the same file uses for Ctrl+K (a likely flake, not observed) |
| TE-05 | Info | `apps/csrm/e2e/helpers/response-journey.ts:253-262` | After the first dismissal, `dismissSuggestions`'s "the dismissal is recorded" check passes on an earlier toast |
| TE-06 | Info | `apps/csrm/e2e/risk-owner-journey.spec.ts:158-160` | `residualOf` reads values once after a reload, the race the helper's own comment warns about; it can store `''` for 17.1's slices |
| TE-07 | Info | `apps/csrm/e2e/helpers/response-journey.ts:44-47` | `toastWith` claims to return "the latest kept toast" but matches every one; a request-collaboration helper with the same name behaves differently |
| TE-08 | Info | `apps/csrm/e2e/helpers/*.ts`, specs | Duplicated helpers will drift apart: `notificationControl` ×3, `escapeRegExp` ×5, persona emails and the direct-Strapi caller ×2, the Strapi health check ×3 |
| TE-09 | Info | `apps/backend/tests/fixtures/authorization-matrix.ts:2024-2045` | The matrix's my_response PUT and submit rows check only the status; their 409s pass for either of two reasons and depend on row order |
| TE-10 | Info | `apps/backend/tests/released-read-ownership-scan.unit.test.ts:33` | The SQL predicate matches only the literal link-table name, so a file naming the link through the exported `PARTICIPATION_SQL_NAMES.requestorLink` passes the scan |
| TE-11 | Info | `apps/csrm/e2e/helpers/journey-guards.ts:127-130`; `apps/backend/tests/participant-read.integration.test.ts:179-180` | "The missing record's 404" is checked on status only; neither test compares the body with a truly missing id |
| TE-12 | Info | `apps/csrm/e2e/response-stage.spec.ts:164-212` | Round 2 stays open with Jane's response awaited for the rest of the run, so later specs (the whole mobile project) see a response Jane still owes |
| TE-13 | Info | `apps/backend/tests/assessment-participation.integration.test.ts:216-225` | A test titled "binds the viewer (C-I2)" never checks that the viewer is bound |

## Overlaps between lanes

No finding is reported twice. These findings share a root or a file with another lane, or touch a routed item:

- **UR-01 and WD-02 share a root.** The participant's `Proposed risk owner` picker gets no not-eligible marker, so it offers the request's assigned analyst; Strapi refuses the save with `OWNER_IS_ASSIGNED_ANALYST`, which `myResponseRefusal` does not map, and the refusal latches autosave.
  - UR-01 reaches it from the form (§11's marker in every owner field).
  - WD-02 reaches it from the hook: any field refusal (`OWNER_NOT_ELIGIBLE` too) blocks every later save.
  - The marker needs the assigned analyst's id, which the participant detail does not serve (`assignedAnalystName` only).
- **WD-04 rides on WD-02's latch.** A draft over the 500-item or 262,144-byte bound answers 400, which latches autosave the same way.
- **TS-03 and TE-02 find the same gap from two files.** No test calls a request route (detail, notes, attachments) as a real named risk owner of a shared assessment: `request-notes.integration.test.ts`'s "participant-shaped caller" and the matrix's `riskOwner` rows use a caller who owns nothing on that request.
- **UL-01 and UL-09.** The figure-link audit pins the released footer's stale `/app/assessments` href (UL-01), and it walks a Needs your action footer the Home no longer renders (UL-09).
- **UL-03 names two e2e files from lane TE.** `production-hardening.spec.ts` and `accessibility.spec.ts` pin the stale `Released Risk Assessment` title.
- **BR-05 has a web half.** `response-refusal-copy.ts` maps an Undo refused with `OWNER_IS_ASSIGNED_ANALYST` or `OWNER_NOT_ELIGIBLE` to U1's "Choose someone else"; WD did not report it separately.
- **UR-02 and UR-18 need facts the contract does not serve.** UR-02 needs the owner an accepted owner proposal replaced (the server keeps `decidedValues.previousOwnerId`); UR-18 needs the viewer's own `documentId` (the page passes `''`).
- **TE-03 and TE-12 both concern the pause test's round 2.** TE-03 asks for guards once it opens; TE-12 asks that it be closed before the run continues.
- **Routed items touched.** BA-02 (the My list's `highestResidualRating` over masked Risks) sits beside routed item 2 (assessment-level AI values); UL-11 (the client list's rating before release) beside routed item 6 (the My export's rating before release); BR-09 beside routed item 7 (descriptions); WD-02 and UR-01 beside routed item 5 (`MyResponse`'s names).

## Backend access lane (BA)

# Phase 17 code review, lane BA: Backend access

Scope: the 45 files of lane BA (the participation rule and its SQL twin, the record-read check split, the participant detail, Risks and control-implementation reads with the `beingPrepared` mask, My risk assessments and its rating summary and export, owner nomination, the G-11 changes to assignment and notes, the request lifecycle's response step and `participants` holder, the hardened people search and its `people.search` line, the two notification kinds and their readability, the policy's new sets, Riley and the seeds, and the participant-read record with the Phase 04, 13 (two), 19 and 19.1 amendments). I read each file's Phase 17 diff and traced the calls it relies on outside the lane: `response-rounds.ts` (open and close), `round-responses.ts` (`readableParticipant`, `listResponseRounds`), `risk-proposal-workflow.ts` and `risk-proposal-decisions.ts` (the guard's loaders, and how an accepted "Suggest more risks" Risk is stored), `ai-provenance.ts`, the catalogue's Requestor grants, Strapi's `$containsi` (`@strapi/database/dist/query/helpers/where.js:290`), the oracle test `tests/assessment-participation.integration.test.ts`, and the specification components the lane serves (`ParticipantAssessmentDetail`, `ParticipantRiskListItem`, `MyRiskAssessmentSummary`, `RiskOwnerNomination*`, `MyRequestHolderCounts`, `/v1/users`).

## Findings index

| ID | Severity | File | Finding |
|---|---|---|---|
| BA-01 | Warning | `apps/backend/src/api/csrm-risk/services/risk-curation.ts:215` | Reinstating a Risk can make the request's assigned analyst its current owner, breaking the D-20/G-11 rule that the assigned analyst and the risk owners are always different people |
| BA-02 | Warning | `apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts:363` | My risk assessments' `highestResidualRating` shows participants the AI-proposed residual rating of a Risk that the Risks read masks as `beingPrepared` |
| BA-03 | Warning | `apps/backend/src/csrm/people/eligible-person.ts:67` | The people search treats `%` and `_` as wildcards, so `search=%%` or `__` lists the first 20 eligible people and gets around the two-character minimum |
| BA-04 | Info | `apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts:48` | `namedOwnerDocumentIds` is optional and missing means empty (fails open); `assertAssignedAnalyst` never passes it |
| BA-05 | Info | `docs/references/specification.json` (`MyRequestStatusSummary`, `MyRequestItem`) | Contract text is out of date: "its three counts" (now four), and "an unreleased assessment's identity is never disclosed" (the lifecycle `href` now names it) |
| BA-06 | Info | `apps/backend/src/csrm/exports/export-views.ts:811` | A comment says the stage and part columns are hidden; the vocabulary makes them visible |
| BA-07 | Info | `apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts:410` | Dead ternary: `viewer.kind` is always `"participant"` here |

## Warnings

### BA-01 (Warning): Reinstating a Risk can make the request's assigned analyst its current owner

**File:** `apps/backend/src/api/csrm-risk/services/risk-curation.ts:215-249`, with `apps/backend/src/api/csrm-assessment-request/services/request-assignment.ts:228-246` and `:297-311`

**Issue:** D-20 and the Phase 13 amendment ("the assigned analyst and the risk owners stay distinct people"; "every owner change … takes the request lock") are enforced only where an owner is written: in nomination, the Risk create and update, and accepted proposals. The assignment check counts owners of non-withdrawn Risks only (`requestAssessmentOwnership`, `isActiveRisk`). `reinstateRisks` clears the withdrawal facts. It takes no request lock and does not compare the reinstated Risk's kept `riskOwner` with the current assignee. The following sequence passes every check:
1. Bob (assigned) names Sam, a human Security Analyst, as owner of R1. Sam owns no other Risk.
2. Bob withdraws R1. Its `riskOwner` stays Sam (`withdrawRisks` keeps the fields).
3. Bob reassigns the request to Sam. Sam is no longer in `namedOwnerDocumentIds` because R1 is withdrawn, so `isEligibleAssignee` is true and the request is assigned to Sam.
4. Sam or Bob reinstates R1, or undoes the withdrawal (the same path). The guard's `assertActorNotRiskOwner` reads R1 as withdrawn and lets it through.

Sam is now both the assigned analyst and the current owner of an active Risk. He becomes a participant. The editable guard refuses him every round, edit, nomination and release act (`ACTOR_IS_RISK_OWNER`), and so does `changeRequestAssignee`. He still passes `assertAssignedAnalyst` (BA-04), so the analyst detail's round control may be offered to him. The request stays stuck until another analyst reassigns it. Unassignment is refused once the assessment is shared. A reinstatement and a concurrent reassignment can also race, because reinstatement takes no request lock.

**Fix:** Run `reinstateRisks` under `withRequestLock(requestId)` before the assessment serialisation, in the lock order nomination uses. For each applied Risk, refuse the batch with 409 `OWNER_IS_ASSIGNED_ANALYST` when its `riskOwner` is `requestAssignedAnalyst(...)`, and decide whether an owner who is no longer eligible (`isEligiblePerson`) is refused or cleared. First failing test: an integration case that nominates Sam, withdraws, reassigns to Sam and then reinstates, asserting a 409 and an unchanged Risk.

### BA-02 (Warning): My risk assessments' `highestResidualRating` shows participants the AI-proposed rating of a masked Risk

**File:** `apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts:363-385` (`riskSummariesFor`), `:505` and `:515`; the mask is applied only at `apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts:694-695` and `:720`

**Issue:** D-26 and the participant-read record ("The `beingPrepared` mask": "First-line people never see unreviewed AI output") mask, between rounds, a Risk holding an AI-proposed value that no analyst has confirmed. When a "Suggest more risks" proposal is accepted (`risk-proposal-decisions.ts:150-182`), the AI's `residualRating` is written to the new Risk row with `initialRiskAiProvenance`, so every field is `proposed`. The participant Risks read masks that Risk (`isRiskBeingPrepared` → `proposedFieldsOf`). `GET /api/v1/my_risk_assessments` still returns `highestResidualRating`, computed by `riskSummariesFor` over every active Risk's stored `residual_rating`, to the same participant.

Sequence: round 1 closes, and the analyst accepts a suggested Risk whose AI residual rating is `Critical`. Every participant's My list item reads `highestResidualRating: "Critical"`, while the Risks read shows that Risk as `{ riskNumber, beingPrepared: true }` with every other field null. The web's My list does not render the field (17-UI-SPEC §11), but Strapi is the boundary, and the field is in `MyRiskAssessmentSummary` for every caller.

**Fix:** For participant reads, compute the rating aggregate over Risks that are not being prepared. Either exclude Risks with `proposed` provenance or open proposal items in `riskSummariesFor`'s participant variant, or serve `highestResidualRating: null` on My items whose stage is not `released`. Keep `riskCount` consistent with the masked list. First failing test: the participant-read integration test, after accepting a suggested Critical Risk between rounds, asserts that the My item's `highestResidualRating` is not `Critical`.

### BA-03 (Warning): The people search's `%` and `_` are wildcards, which gets around the two-character minimum

**File:** `apps/backend/src/csrm/people/eligible-person.ts:63-72`; `apps/backend/src/api/csrm-assessment/services/assessment-scope.ts:506-516`

**Issue:** D-52 and the record's "The People Search" require a term of 2 to 100 characters, "matching on the display name only". The spec describes `search` as "Two to 100 characters of a display name". `findEligiblePeopleByName` passes the term to `displayName: { $containsi: term }`. Strapi compiles that to `LOWER(col) LIKE LOWER('%' || term || '%')` with no escaping (`@strapi/database/dist/query/helpers/where.js:290-295`). `GET /api/v1/users?search=%25%25` (`%%`) or `?search=__` passes `parsePeopleSearchQuery`, which counts two characters. It then matches every name and returns the first 20 eligible people in alphabetical order. Patterns such as `_a%` let a caller enumerate structurally. The repository already treats this as a defect elsewhere: `literalContains` with `ESCAPE '!'` in `review-queue-repository.ts`, which My risk assessments reuses. The 20-row limit and the `people.search` line still hold, so this is the hardening gate being bypassed, not a disclosure of new fields.

**Fix:** Match the term literally. Run the name filter through knex with `literalContains(term)` and `ESCAPE '!'`, as the My list's `q` does. Alternatively, refuse `%`, `_` and `!` in the parser with 400 and a logged closed reason; a new reason would need its record line. First failing test: a `people-search.integration.test.ts` case where `search=__` returns only people whose display name contains two underscores (none in the fixture).

## Info

### BA-04 (Info): The named-owner set is optional and fails open when missing

**File:** `apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts:46-55` and `:151`

**Issue:** `isEligibleAssignee`'s fifth condition reads `request.namedOwnerDocumentIds?.has(...) !== true`, so a caller that omits the set treats nobody as a named owner. `assertAssignedAnalyst`, the check "re-evaluated at use" (Phase 13 amendment), omits it, so it does not apply G-11. Today the editable guard catches the effect on content acts, but BA-01 shows the state can occur.

**Fix:** Make the set required, so each caller must pass what it read. Have `assertAssignedAnalyst`'s callers (open and close round) pass the owners read from the locked assessment.

### BA-05 (Info): The My requests contract text is out of date after 17-10

**File:** `docs/references/specification.json` (`MyRequestStatusSummary.description`, `MyRequestItem.description`); `apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts:211,245`

**Issue:** `MyRequestStatusSummary` still says "byHolder … its three counts also sum to total", but `MyRequestHolderCounts` now has four (`participants`). `MyRequestItem` says "an unreleased assessment's identity is never disclosed", but while the Requestor holds an open round, `nextAction.href` is `/app/assessments/{assessmentId}#your-response`, before release. That is legitimate, because the Requestor is then a participant who may read it, but the description no longer holds.

**Fix:** Restate both descriptions: four counts; the assessment is named only once its Requestor may read it as a participant.

### BA-06 (Info): A stale comment on the My export's columns

**File:** `apps/backend/src/csrm/exports/export-views.ts:811`

**Issue:** The comment says the stage and the viewer's part are "hidden until 17-18's list shows them". `export-vocabulary.json:151-152` makes both `visible: true`.

**Fix:** Drop the stale clause.

### BA-07 (Info): A dead ternary in the participant detail

**File:** `apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts:410`

**Issue:** `participantViewer` always returns `kind: "participant"`, so the `: null` branch can never be reached.

**Fix:** Call `loadParticipantRoundSummary` directly.

## Checked and sound

- **Pure rule and SQL twin agree.**
  - `participationOf` and `whereViewerMayReadAssessment`/`whereViewerParticipates` give the same parts: the Requestor through the request's requestor link, and owners of `withdrawn_at IS NULL` Risks.
  - Both use the gate pair directly, and the legacy rule (Requestor plus the released half through the assessment's own request).
  - `participationFactsFrom` failing closed on malformed relations matches the SQL's `hasRequest`.
  - The oracle covers the ten cases (former owner, withdrawn-only owner, before the gate, legacy released and unreleased, an analyst named as owner, Maya) and checks the link-table names against Strapi's metadata.
- **SC5 404-equivalence on the lane's reads.**
  - Detail, Risks, control implementations, the released export and the My list all decide through `findReadableAssessment` (participant viewer from `ctx.state.idamboxUser`, never a query value).
  - An unrelated Requestor, a nominated owner before the gate, a former owner and a missing record all get the same 404 and message. A withdrawn Risk's controls also get 404.
  - The request routes keep their 403 for non-Requestors, which is equally refused for a missing record.
  - `NOT_A_PARTICIPANT` goes only to a human analyst (who can read every assessment), so it discloses nothing.
  - No lane read branches on the auth mode. `developmentIdentityEnabled` appears only in the seeds and fixture subjects.
- **The participant projection matches the spec.**
  - `ParticipantAssessmentDetail` and `ParticipantRiskListItem` are closed allowlists that match the spec's keys (`additionalProperties: false`).
  - `approvalDate`, `approvedBy`, `releasedAt` and `releasedByName` are masked until `stage === "released"`.
  - Persons are projected as `{ documentId, displayName }` only.
  - The masked Risk keeps only `documentId`, `riskNumber` and `beingPrepared`. The control-implementations route returns `[]` for a masked Risk. A provenance that cannot be parsed fails closed.
- **Released export.**
  - A participant who can read but whose assessment is unreleased gets 409 `ASSESSMENT_NOT_RELEASED` with one refused line.
  - A non-participant gets 404 before the query is validated, with no event line.
  - The analyst path is unchanged.
- **My risk assessments.**
  - Rows, total, rating summary and export share one `applyCriteria`, and every filter narrows the participant scope.
  - The closed parser refuses unknown keys, operator objects and page/pageSize on the export.
  - The in-memory recheck runs per item. The export hydrate (500) stays within `MAX_MY_RISK_ASSESSMENT_HYDRATION`.
- **Nomination.**
  - The request lock is taken before the assessment serialisation and the editable guard.
  - Every pair is checked before any write. A Risk on another assessment returns 404 for the whole batch.
  - A registered service gets a 400 with the path's own message, checked first. An ineligible person gets 409 `OWNER_NOT_ELIGIBLE`; the assigned analyst gets 409 `OWNER_IS_ASSIGNED_ANALYST`.
  - One `batchId` covers the call. `riskOwner` on Risk create and update takes the request lock (`withOwnerRequestLock`). Control and treatment owners pass `assertEligiblePersonOwner`, and their 400/409 are mapped by each controller.
- **G-11 on the analyst acts.**
  - `assertActorNotRiskOwner` sits in the one guard, which `withMutableAssessmentMutation`, `withAssessmentLock` (round open, AI start and retry) and release all run.
  - Assignment refuses a named owner as actor (`ACTOR_IS_RISK_OWNER`) and as target (`ASSIGNEE_NOT_ELIGIBLE`), under the request lock. Unassignment after the gate is refused.
  - Both note-mark paths refuse a named owner after their existing checks.
- **Lifecycle and holder.**
  - `decideHolder` and `openRoundResponseAwaited` (`requestor`/`others`/`any`) partition the same states.
  - The holder SQL in My requests and the status summary covers the four holders.
  - The queue's "Awaiting the business" and "Requires attention" match `selectReviewQueueBucket`.
  - Every served lifecycle is told its rounds, and `roundFactsOf` throws rather than reading "no round".
- **People search.**
  - The search is limited to 2–100 characters after trimming and accepts only `search` (repeated or structured input gets `UNKNOWN_PARAMETER`).
  - Results are eligible people only (agent holders plus registered services in one `$notIn`, failing closed at the cap), at most 20, as `{ documentId, displayName }`.
  - The service identity is refused in its own sentence. One `people.search` line is written per answered search, with no results in it, and the term is never echoed when over-long.
- **Notifications.**
  - `response-requested` is readable through "readable now" in both participant parts, applying TE-03. `assessment-released` in the `risk-owner` part is readable through both halves.
  - A former owner's rows and their unread count disappear through the one `readableQuery`.
  - Recipients come from `participantsOf`, and a legacy release tells the Requestor only.
  - The wording matches 17-UI-SPEC §12.
- **Riley and the seeds.**
  - Riley's subject is `…e03`. The realm user and README rows match. Seeding is gated by `IDAMBOX_SEED_CSRM` and the development identity.
  - The seeded Risks move from Bob to Jane, so the analyst no longer owns what he assesses. The register seed repairs only the stale Bob value.

## Backend response stage lane (BR)

# Phase 17 code review, lane BR: Backend response stage and the contract

Scope: the lane's 30 files at deep depth, each read whole or through its Phase 17 diff (`git diff 8a284be9..0718a9e0`). For the specification I read only Phase 17's delta: 7 new paths, 39 new schemas and the changed `RiskAiProposalItem`, `RiskProposalJob` and `RiskHistoryEvent`. I traced the call chains into files outside the lane: the guard and lock (`assessment-workflow.ts`: `withAssessmentLock`, `assertEditableSteps`, `isAssessmentEditable`, `assessmentReleasePopulate`), participation (`assessment-participation.ts`), `findReadableAssessment`, `risk-owner-nomination.ts`, `updateRiskWithinMutation` and `resolveRelations` (`risk-workflow.ts`), the control-implementation inner create, remove and snapshot, `field-units.ts` (`isUnitStale`, `normaliseRiskValues`), `normaliseHistoryValue`, the round and response controller handlers, and the web's `responseDecisionRefusal`. I also read record `phase-17-response-rounds.md` lines 100 to 424, the Phase 12 and Phase 16 amendments, D-12, D-18, D-31, D-34, D-36 to D-39 and D-46 to D-51 in `17-CONTEXT.md`, the `T-17-` threat rows of plans 17-09, 17-11, 17-13 and 17-14, and the executor decisions of the 17-09, 17-11, 17-13, 17-14 and 17-16 SUMMARYs. I ran nothing. Both catalogue copies compare byte-identical (`cmp` exit 0).

## Findings index
| ID | Severity | File | Finding |
| --- | --- | --- | --- |
| BR-01 | Warning | `apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts:348` | A residual unit can be confirmed after its inputs change: staleness checks only the residual fields, so a residual score above the current inherent score, or a rationale citing a removed control, can be confirmed |
| BR-02 | Info | `apps/backend/src/api/csrm-assessment/services/round-responses.ts:357` | The save and submit compare-and-set does not include the round, so a stale tab from round n with `expectedSavedAt: null` saves or submits into round n+1 |
| BR-03 | Info | `apps/backend/src/api/csrm-assessment/services/response-drafts.ts:303` | `carryForwardDraft` carries empty Risk entries, so `carriedFromRound` is recorded for a seed that carries nothing, against its own docstring |
| BR-04 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:168` | The analyst's accept values skip the participant's rules: evidence is not trimmed (a whitespace-only difference counts as `changed` and needs a reason), a Planned control can have no due date or a past one, and `decidedValues.dueDate` is kept when the status becomes Existing |
| BR-05 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:516` | Undoing an accepted owner can be refused with `OWNER_IS_ASSIGNED_ANALYST` or `OWNER_NOT_ELIGIBLE`; the specification's restore sentence lists only `RESPONSE_DECISION_UNDO_UNAVAILABLE`, and the web shows a "Choose someone else" sentence for an Undo |
| BR-06 | Info | `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:380` | An accepted control whose implementation is later deleted by hand stays `accepted` with no implementation; it cannot be undone or accepted again |
| BR-07 | Info | `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-workflow.ts:523` | A newer reassessment supersedes only the Risks it produced units for; a target Risk with a "no change" result keeps an older run's open units |
| BR-08 | Info | `apps/backend/src/csrm/ai/assessment-context-loader.ts:497` | The residual context's 1,000-item bound counts response items that are never sent |
| BR-09 | Info | `docs/references/idambox-csrm-role-function-api-catalogue.json` (design note 15, `function.risk_ai_proposals.residual_reassessment_api.api.01`); `docs/contract-gaps/phase-17-response-rounds.md:157,225` | Small drift in descriptions: the catalogue says "one named risk or every eligible risk" (1 to 50 are served); the record's rounds read lists per-participant statuses that are not served; the record's enqueue order leaves out `OWN_REQUEST` and the run cap |
| BR-10 | Info | `apps/backend/src/api/csrm-assessment/services/round-responses.ts:83` | Duplicated constants and helpers across the three response-stage modules (`RESPONSE_STATUSES`, `ROUNDS_READ_LIMIT`, `relationId`, `instant`, `personOf`) |

## Warnings

### BR-01 (Warning): A residual unit can be confirmed after its inputs change: staleness checks only the residual fields, so a residual score above the current inherent score, or a rationale citing a removed control, can be confirmed
**File:** `apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts:348-353,374`; `apps/backend/src/csrm/ai/risk-proposals/field-units.ts:162-164`; `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts:217`; `apps/backend/src/csrm/ai/risk-proposals/risk-proposals-read.ts:344`

**Issue:** The adapter checks D-49's rule ("residual risk is what remains after controls: a score above inherent is never kept") once, against the inherent values the context captured (`:350`, `target.inherent`). It resolves citations once, against the control implementations the Risk held then (`:345`). Each unit's `base` holds only its residual fields (`:348`, `:374`), and `isUnitStale` compares only `unit.fields`. Neither `confirmChange` (`:217`) nor the read's `stale` (`:344`) looks at the inherent rating or the cited controls again. Two sequences show the gap:
1. The run proposes residual Unlikely × Major against an inherent Likely × Major. Between rounds the analyst lowers the inherent rating to Rare × Minor (`PATCH /v1/risks/{id}`, allowed while editable). The rating unit is not stale, so Confirm writes a residual score above the current inherent score. That is the state D-49 says the adapter never keeps.
2. The rationale cites `control-1`, an implementation created by accepting a response item. The analyst then undoes that decision, which removes the implementation (`response-decisions.ts` restore), or deletes the implementation. The rationale unit is not stale, so it is confirmed with `citedControls` naming an implementation that no longer exists. The 17-16 amendment's citation integrity and SC4 ("citing the accepted controls") then no longer hold for the stored rationale.

T-17-40 says "stale units refused". The Phase 12 amendment's "staleness is derived as for risk-rewrite" did not consider residual-specific inputs, so the fix needs a one-line record amendment. That is why this is reported as an implementation gap, not a ruled decision.

**Fix:** For `residual-reassessment` units, treat the unit as stale, both in the read and in `confirmChange`, when either holds:
- `riskScore(proposed residual) > riskScore(current inherent)`;
- a `citedControls[].controlImplementationId` is no longer one of the Risk's implementations.

The simplest form is a residual-only check beside `isUnitStale`, with `AI_PROPOSAL_STALE`. First failing test, in `residual-reassessment.integration.test.ts`: complete a run, lower the inherent rating below the proposal, then confirm `u-residual-rating-aa`. Expect 409 `AI_PROPOSAL_STALE`, and the read showing `stale: true`.

## Info

### BR-02 (Info): The save and submit compare-and-set does not include the round
**File:** `apps/backend/src/api/csrm-assessment/services/round-responses.ts:350-359`; `response-rounds.ts:527-536`

**Issue:** `withOwnResponse` compares only `savedAt` and acts on whichever round is open now. Opening round n+1 creates a fresh response with `savedAt: null`, seeded from the round-n draft. Take a participant who never saved in round n (for example, one whose draft was carried in from round n-1) and still has round n's page open after round n closes and n+1 opens. Their submit with `expectedSavedAt: null` passes the check and submits the round-n+1 seed. They never saw round n+1's message, and the seed may have been pruned. A stale autosave lands in round n+1 the same way. Ruling 32 confirms that only the author writes, so the impact is limited to the wrong round.

**Fix:** Bind the token to the round: add `roundNumber` to `MyResponseSaveRequest` and `MyResponseSubmitRequest`, or compare the response's documentId, and answer `RESPONSE_CHANGED` when it differs. Test: close round 1, open round 2, then submit with `expectedSavedAt: null` from the round-1 view. Expect 409.

### BR-03 (Info): `carryForwardDraft` carries empty Risk entries
**File:** `apps/backend/src/api/csrm-assessment/services/response-drafts.ts:291-305`

**Issue:** Every permitted Risk entry is pushed even when all of its content was pruned. For example, its only content was a proposed owner who is no longer eligible, or the UI saved an empty `{ riskId, controls: [] }`. The result is non-null, so `openResponseRound` records `carriedFromRound` (`response-rounds.ts:535`) and the web says the response was carried, for a draft with nothing in it. The docstring says the function returns "Null when … nothing of it carries".

**Fix:** Skip a carried entry that has no controls, no `proposedOwner` and no `comment`. Unit test: a previous draft whose only item is an ineligible proposed owner gives `null`.

### BR-04 (Info): The analyst's accept values skip the participant's rules
**File:** `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:164-171,285-301,401`

**Issue:**
- `evidence` is length-checked but not trimmed and not checked for control characters (the draft parser does both). `" X "` against the proposal's `"X"` lists `evidence` in `changed`, which then demands a reason.
- Changing Existing to Planned with no `dueDate`, or with a past one, creates a Planned implementation with no due date or a past due date. D-33 requires a due date for Planned, from today to five years ahead.
- When the status changes to Existing, `decidedValues.dueDate` keeps the proposal's date while the implementation gets `null`, so the stored decision facts do not match what was applied.

**Fix:** Trim and check characters in `parseAccept`. Require a due date when the chosen status is Planned (400). Set `dueDate` to null in `decidedValues` when the status is Existing.

### BR-05 (Info): Undoing an accepted owner can be refused with a reason the specification does not list for restore
**File:** `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:514-517` (through `risk-workflow.ts` `resolveRelations` → `assertEligibleRiskOwner`)

**Issue:** The restore writes `previousOwnerId` back through the inner Risk update, which applies the nomination rules again. Sequence: A's Risk gets owner B by an accepted proposal; A, no longer an owner, is assigned as the request's analyst; Undo now fails with 409 `OWNER_IS_ASSIGNED_ANALYST`. A previous owner who has been deactivated fails with `OWNER_NOT_ELIGIBLE`. The served description of `response-rounds/decide-response-items` says a failing restore "otherwise … is 409 RESPONSE_DECISION_UNDO_UNAVAILABLE". The web (`response-refusal-copy.ts:159-161`) maps these reasons to U1's "Choose someone else", which makes no sense for an Undo. Refusing is correct (G-11); only the published reason and the copy are wrong.

**Fix:** Map these refusals to `RESPONSE_DECISION_UNDO_UNAVAILABLE` inside `restore`, or name them in the operation's description and give the web an Undo sentence.

### BR-06 (Info): An accepted control whose implementation is deleted by hand cannot be undone or accepted again
**File:** `apps/backend/src/api/csrm-assessment/services/response-decisions.ts:380-383,500-502`

**Issue:** Once the implementation is removed through the ordinary delete route, the item's `controlImplementation` link is empty:
- `restore` returns `RESPONSE_DECISION_UNDO_UNAVAILABLE`, because `implementationId` is null;
- accepting again returns `UNCHANGED` or `RESPONSE_ITEM_DECIDED`;
- the rounds read still shows `decision: accepted` with `controlImplementationId: null` and the "Added as …" label.

**Fix:** Let `restore` of an accepted control with no implementation return the item to undecided, logged. Alternatively, have the control-implementation delete path undecide the item that created the implementation, in the same transaction.

### BR-07 (Info): A newer reassessment supersedes only the Risks it produced units for
**File:** `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-workflow.ts:504-507,523-531`

**Issue:** `completeResidualSupersession` takes `riskIds` from the new run's units, and `completeRiskProposalRun` returns early when `items.length === 0`. A target Risk whose new result is "no change" therefore keeps an earlier reassessment's open units. Those units can still be confirmed if they are not stale, and they keep `aiProposalsDecided` outstanding, even though the newer run judged the current values sound. The Phase 12 amendment says "every open residual unit of the same Risks in an earlier reassessment run … is superseded". The record is partly ambiguous on whether that means the run's targets or the Risks with units.

**Fix:** Supersede over the run's target Risks (the job's resolved `residual.rows`), not only the Risks of its units; or make the record's prose say "the Risks it proposes on".

### BR-08 (Info): The residual context's 1,000-item bound counts response items that are never sent
**File:** `apps/backend/src/csrm/ai/assessment-context-loader.ts:497-505`

**Issue:** The bound is checked against every submitted item on the targets. That includes undecided and lapsed proposals and proposed owners, which `residualContextRisks` then drops. A whole-assessment run can fail with `CONTEXT_TOO_LARGE` because of rows it would never send.

**Fix:** Filter the query to `kind = comment`, or to `kind = proposed-control` with `decision ∈ {accepted, rejected}`, before applying the bound.

### BR-09 (Info): Small drift in descriptions
**File:** `docs/references/idambox-csrm-role-function-api-catalogue.json` (and its byte-identical copy), design note 15 and `function.risk_ai_proposals.residual_reassessment_api.api.01`; `docs/contract-gaps/phase-17-response-rounds.md:157,225`

**Issue:**
- The catalogue says "one named risk or every eligible risk". The served `ResidualReassessmentRequest` takes 1 to 50 named Risks.
- The record's rounds read lists "the participants' response statuses", but `ResponseRoundsView` serves only counts. The per-participant statuses are on the analyst detail.
- The record's enqueue order for the residual start leaves out `OWN_REQUEST` (403) and the run cap (409 `AI_PROPOSAL_RUN_LIMIT`). Both the code and the specification apply them.

**Fix:** Align the prose at the next contract touch. No served shape changes.

### BR-10 (Info): Duplicated constants and helpers across the three response-stage modules
**File:** `apps/backend/src/api/csrm-assessment/services/round-responses.ts:72,83,130-139,541`; `response-rounds.ts:89-102,370,621`; `response-decisions.ts:116-123`

**Issue:** `RESPONSE_STATUSES` is declared twice. `ROUNDS_READ_LIMIT = 20` restates `RESPONSE_ROUND_MAX`. `relationId`, `instant` and `personOf` are copied into each module, and the two copies of `personOf` differ: one requires `displayName`, the other defaults it to `""`. A future change to one copy will drift.

**Fix:** Export the constants from one module, and the helpers from one shared response-stage utility.

## Checked and sound
- **Opening a round:** request lock, then assessment lock, in one transaction. The assignee rule is re-evaluated at use. Then the guard, readiness (all eleven keys, read inside the lock: eligible owners, open AI units including residual runs, the in-process job registry, the round fact), the 20-round limit, numbering as max+1, one `requested` response per participant from `participantsOf`, and permitted Risks computed against the gated facts. The gate pair is written only on round 1. Notifications are written in the same transaction, after the reversal read.
- **Closing a round:** assignee only. The guard's close variant applies. Only the open round number is accepted (otherwise `RESPONSE_ROUND_NOT_OPEN`). Responses still `requested` or `draft` become `not-submitted` and keep their draft. The gate is not touched.
- **Carry-forward:** reads only the immediately previous round's `not-submitted` drafts. It filters to the Risks the person may still respond on (`mayRespondOn`) and to eligible owners, drops a proposed owner who is now the assignee, and resets Nothing to add.
- **Save and submit:** both run under the same locks. A submission racing a close is serialised; a submission after the close gets `RESPONSE_ROUND_NOT_OPEN`. A double submit gets `RESPONSE_ALREADY_SUBMITTED`. Two tabs get `RESPONSE_CHANGED`. Participation is re-checked inside the lock. A Risk of another assessment or a withdrawn Risk is 404; a Risk the caller may not respond on is 403 `RESPONSE_NOT_PERMITTED`. Owners are re-checked for eligibility and against the assignee. Completeness and the item rules match the specification. Items are created only at submission, from the stored draft.
- **Draft parser:** closed keys at every level. Bounds checked: 10 controls per Risk, 500 items, 262,144 bytes, text lengths, the key pattern, unique keys and unique Risks. Control characters are refused, and real calendar dates are required. An incomplete control is kept.
- **Rounds read:** a participant must be readable now, through the gate rule; anyone else gets 404, and a human analyst who is not a participant gets 403 `NOT_A_PARTICIPANT` only on `my_response`. Drafts are never selected. Participants get no withdrawn-Risk items and no lapsed items. Former participants are marked.
- **Decision batch:**
  - Runs under the request lock, then one `withMutableAssessmentMutation`, so the guard applies: round open, not editable, actor owns a Risk. The whole batch is 404 for an item of another assessment or an unsubmitted response.
  - Item checks come in the specified order. A repeat is idempotent (`sameAcceptedValues`, `UNCHANGED`).
  - Accepting a control: `CONTROL_ALREADY_ON_RISK` is read inside the transaction. The implementation is created through the inner create, with history source `response` and the item as `proposalItem`. The fingerprint is taken from the stored snapshot.
  - Undo of a control checks the fingerprint, then removes the implementation; undo of an owner restores only while the owner is still the accepted one.
  - The 50-event log bound always leaves room for the next decision.
  - The transition happens once, and only when content changed.
  - Lapse runs inside the withdrawal's mutation.
- **AI boundary:**
  - Residual units are decided only through Phase 12's decision operation, by a human.
  - The guard is checked at start, at retry, at execution (with `openResponseRound` loaded) and at completion (units lapse when the assessment stopped being editable).
  - The AI data policy is checked at enqueue and at execution, over the same Risk classifications.
  - One run per provider call; the run is created only after the context and policy succeed.
  - Ratings are derived by CSRM, and a score above inherent is dropped at adaptation.
  - `citedControls` and `plannedControlsCounted` are resolved only from the run's own short keys against the Risk's own implementations; another Risk's keys are dropped as `sources-dropped`.
  - The envelope's residual branch is closed: only two units, positions in first-seen order, the two citation fields only on the rationale unit, no context `sources`.
  - Field-review events appended to a residual run are limited to its own units' Risks and fields.
- **History writer:** `response` requires `proposalItem` and `nomination` requires a UUID `batchId`; `batchId` already exists on the history event type. `RiskHistoryEvent.sourceKind` in the specification has both new values.
- **Contract:**
  - Seven paths, all on the shared bearer with `csrm-app-enabled` then `csrm-authorization`.
  - `served-operations.json` has the 9 rows with the right Functions and roles.
  - Six Functions, each granted on both sides of the role relation and never to the agent or provisioning roles; both catalogue copies are identical.
  - 19 conflict reasons (3 are 403s).
  - The new schemas match the projections: `ResponseRound`, `MyResponse`, `ResponseItemView`, `ResponseItemDecisionView` (label at most 513 against 520), `ResponseDecisionAccept` (no `reason`, per the 17-16 amendment) and the readiness keys.
  - The four content-type schema files are exactly the ones the record lists; the gate pair's attributes are `private`.

## Web data layer lane (WD)

# Phase 17 code review, lane WD: Web data layer

Scope: the 43 lane files over `8a284be9..0718a9e0`, read whole where new (responses-schema, responses-service, response-actions, response-domain, response-decision-domain, response-refusal-copy, use-response-autosave, use-response-layout, the response tests) and by diff where changed. Traced across imports into `use-answer-autosave.ts` (the autosave engine the response hook drives), `response-form.tsx` and `round-panel.tsx` (the consumers of `today`, `issueMessage` and the picker), `released-assessment.tsx` and `app/(app)/app/assessments/[documentId]/page.tsx` (the loader's callers), and the backend's `round-responses.ts`, `response-drafts.ts` and `csrm-assessment.ts#listAssessmentRisks` to confirm what the server sends and refuses. Every Phase 17 parser was compared field by field with the `specification.json` components it names (ResponseRound, RiskOwnerNominationResult, ResponseRoundsView/SubmittedResponse/ResponseItemView/ResponseItemDecisionView, ResponseDecisionResult, ResponseDraft*, MyResponse, ResponseIncompleteErrorResponse, ResponseDecisionAccept, MyRiskAssessmentSummary, ParticipantAssessmentDetail, ParticipantRiskListItem, AnalystAssessmentDetail's stage fields, RiskAiProposalItem's two new arrays, RiskHistoryEvent.sourceKind, ResidualReassessmentRequest). The refusal copy was checked row by row against 17-UI-SPEC §13 U1 to U5, with the 17-15/17-17 executor decisions treated as confirmed. `schema.d.ts` was used only for type checks.

## Findings index

| ID | Severity | File | Finding |
|---|---|---|---|
| WD-01 | Warning | `apps/csrm/src/features/assessments/released-assessment-report.ts:122` | The participant loader parses the risk list only as `ParticipantRiskListItem`, but Strapi serves analysts `AssessmentRiskListItem`, so an analyst on `/app/assessments/{id}` (which the My list links every row to) gets the error state once released and the not-found page before. |
| WD-02 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:151` | A save refused for an owner (`OWNER_NOT_ELIGIBLE`, and `OWNER_IS_ASSIGNED_ANALYST`, which U3 doesn't map) stops autosave for good. The fix the copy asks for ("Choose someone else") is never saved, and the participant picker doesn't stop anyone choosing the assigned analyst. |
| WD-03 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:189` | `today` is frozen when the page mounts. After UTC midnight (10 to 11 am in Australia) a server `dueDate` issue on an entered date reads `Enter the date the control will be in place.`, and the blur check runs against yesterday. |
| WD-04 | Warning | `apps/csrm/src/features/responses/response-domain.ts:641` | `wireDraft` ignores the draft's 500-item and 262,144-byte limits, which the form's `maxLength` attributes can't enforce. Going over them answers 400, which stops autosave with no reason given, so "a save never fails for what the form holds" (17-17 decision 2) is not true. |
| WD-05 | Warning | `apps/csrm/src/features/responses/use-response-autosave.ts:141` | A save the server committed whose answer was lost (timeout) is retried with the old `savedAt` and refused as `RESPONSE_CHANGED`, which says "another tab". `Refresh page` then resets the draft, losing the edits made since (sequence proven from the code; needs a transport failure after commit). |
| WD-06 | Info | `apps/csrm/src/features/responses/use-response-autosave.ts:200` | Server-found issues stay in the error summary after the participant fixes them, until they ask to submit again. |
| WD-07 | Info | `apps/csrm/src/features/assessments/assessment-schema.ts:624` | `ParticipantAssessmentDetail.parts` doesn't check for repeats (the contract says `uniqueItems`), unlike every other `parts` parser this phase. |
| WD-08 | Info | `apps/csrm/src/features/responses/response-actions.ts:228` | Every reason over 500 characters reads `Give a reason for rejecting this proposal.`, including `Reject as already recorded`, whose reason can pass 500 because `controlLabel` may be up to 520. |
| WD-09 | Info | `apps/csrm/src/features/risk-curation/risk-curation-refusal-copy.ts:116` | `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE` on a whole-assessment run (no `riskIds`) reads `This risk needs …`, naming a single risk. |
| WD-10 | Info | `apps/csrm/src/features/responses/responses-service.ts:166` | Nothing tests the service layer: `servedIssues`' path to `error.details.issues` and the service's own input checks. The action tests mock the service, and the route test mocks the risks as `[]`, which is why WD-01 passes. |
| WD-11 | Info | `apps/csrm/src/features/responses/responses-schema.ts:15` | The `ResponseRound` parser exists twice, the English-list helper three times and `formatCount` three times. Two `superRefine` calls cast `context as unknown as …`. |

## Warnings

### WD-01 (Warning): the participant loader refuses an analyst's risk list, so the My list's links fail for analyst participants
**File:** `apps/csrm/src/features/assessments/released-assessment-report.ts:122-128`, `apps/csrm/src/features/assessments/assessment-service.ts:563-567`, `apps/csrm/src/features/assessments/assessment-server-schema.ts:205`
**Issue:** `loadRequestorReleasedAssessment` serves `/app/assessments/{id}` and its report route for every viewer. The detail parser deliberately accepts an analyst (`releasedAssessmentDetailForActorSchema`, comment at :191-194: "an analyst opening their own released assessment from the My screen must not be told the assessment could not be loaded"). Since 17-07, though, `listReleasedAssessmentRisks` parses only `participantRiskListResponseSchema`, which is strict and requires `issueStatement`, `riskCause`, `potentialImpact`, both rationales and `beingPrepared`. For an analyst, Strapi's `listAssessmentRisks` (backend `controllers/csrm-assessment.ts:686-697`) answers `projectAssessmentRiskListItem`, which has none of them (the contract's `oneOf` AssessmentRiskListItem branch). The parse throws a ZodError, `request()` returns a transport error without a status (no operation is passed), `stateForStatus(500)` gives `error`, and the page shows the error state. Before Phase 17 both readers shared `readRisks`, so this is a regression.
Sequence: a Security Analyst who raised their own request, or one named risk owner on another analyst's assessment (§5.2 and D-37 say that's allowed), opens My risk assessments. 17-18's list links every row to `/app/assessments/{id}` (`released-assessment.tsx:55-57`, `:96`, `:180`). Released stage: error state. Released-for-response or with-SA stage: `detail.actor === 'analyst' && !detail.released` returns null, which is a 404, so the not-found page. D-27 ("My risk assessments links each item to the page the viewer's capabilities choose") and SC2 ("the owner finds it in My risk assessments … responds only on their own risk") both fail for an analyst owner. The route test can't catch it because it mocks `listReleasedAssessmentRisks` as `[]` (`released-assessment-route.test.ts:107`).
**Fix:** In the loader, read the risks by actor: when `assessmentResult.data.actor === 'analyst'`, use `listAssessmentRisks`; otherwise use `listReleasedAssessmentRisks`. Or parse `z.union([participantRiskListItemSchema, assessmentRiskListItemSchema])` as the contract's `oneOf` does. Separately (released-assessment.tsx, outside this lane), link an analyst viewer's rows to `/app/review/assessments/{id}` as D-27 says. Test first: in `released-assessment-route.test.ts`, the analyst-actor case with `listReleasedAssessmentRisks`/`listAssessmentRisks` answering an analyst-shaped item should expect a populated page. Today it gets the error view.

### WD-02 (Warning): a refused owner stops autosave for good, and the participant picker lets the participant choose the assigned analyst
**File:** `apps/csrm/src/features/responses/use-response-autosave.ts:147-151`, `apps/csrm/src/features/responses/response-refusal-copy.ts:197-215`, `apps/csrm/src/features/questionnaires/use-answer-autosave.ts:115-126,194-196,227-228`
**Issue:** Every save checks owners: Strapi refuses a control owner who is not eligible with 409 `OWNER_NOT_ELIGIBLE`, and a proposed risk owner who is the assigned analyst with 409 `OWNER_IS_ASSIGNED_ANALYST` (`round-responses.ts:17-20, 225-252`). On the web side:
- `myResponseRefusal` maps `OWNER_NOT_ELIGIBLE` to a **field** refusal (`This person can’t be named here. Choose someone else.`). It has no case for `OWNER_IS_ASSIGNED_ANALYST`, which falls to the 409 fallback `This can’t be done in the assessment’s current state.`. U1 has the right sentence, and U4 already routes it there.
- `save()` treats any refusal that is not retryable as `failure: 'blocked'`. `settle` sets `blocked.current = true`, and `schedule` and `retry` then return immediately while it is set. When the participant follows the copy and chooses someone else, the change is never saved. No `Try again` is offered (`retryable` is false), the leave guard holds, and a full reload loses every edit since. The only way out is `Submit`, because `saveNow` ignores the block.
- How a participant gets there: the participant form's `Proposed risk owner` picker (`response-form.tsx:209-219`) gets no not-eligible marker, and the participant detail serves only `assignedAnalystName`, not an id, so the hook can't build one. §11 says the assigned analyst shows `aria-disabled` with `Assigned Security Analyst - can’t own a risk` in **every** owner field. So the Requestor can pick the assigned analyst, and the next save puts them in the trap with a sentence that doesn't say what went wrong.
**Fix:** (1) In `myResponseRefusal`, map `OWNER_IS_ASSIGNED_ANALYST` to `riskOwnerRefusal(failure)`, as U4 does. (2) Don't latch on a `field` refusal: return a distinct outcome (for example `failure: 'field'`) that shows the message but leaves `blocked` false, so the next `schedule` saves. Or have `updateRisk` call `autosave.reset()` when the last refusal was a field one. (3) The participant page needs the assigned analyst's id, or a served eligibility flag, to mark the picker (a contract item; outside this lane). Test first: in `participant-response.test.tsx`, a save refused `{ kind: 'field', reason: 'OWNER_NOT_ELIGIBLE' }`, then a field change, should expect a second `saveMyResponseAction` call. Today there is none.

### WD-03 (Warning): `today` is fixed at mount, so a due date the server refuses after UTC midnight reads as missing
**File:** `apps/csrm/src/features/responses/use-response-autosave.ts:189,197-201,235`, consumed at `round-panel.tsx:378` and `response-form.tsx:237,298-302`
**Issue:** `const today = useMemo(() => todayUtc(), [])` is computed once. The hook's own comment (:235) names the case it is meant to handle, "a due date past midnight UTC", but gets it wrong. In en-AU, UTC midnight is 10 to 11 am local, during the working day. Sequence: the page opens at 09:30 AEST (UTC date D-1), and the participant enters a Planned due date of D-1, which the local check accepts. They submit after 10:00 AEST, the server's date is now D, and it answers `RESPONSE_INCOMPLETE {field:'dueDate'}`. `issueMessage` calls `dueDateError('D-1', today='D-1')`, gets null, and falls back to `Enter the date the control will be in place.` under a field that holds a date. The right sentence is §7.2's `Enter a date from today onwards.`. The blur range check also keeps using yesterday for the rest of the session.
**Fix:** Keep `today` in state and set it from `todayUtc()` in `requestSubmit`, and again when the server returns issues (or recompute on every check). Test first: mount with fake timers at 23:30Z, enter that day's date, advance past 00:00Z, have submit return a server `dueDate` issue, and expect `Enter a date from today onwards.`.

### WD-04 (Warning): the draft's size limits are unchecked, so a long response stops autosaving with no explanation
**File:** `apps/csrm/src/features/responses/response-domain.ts:641-667`, `apps/csrm/src/features/responses/response-refusal-copy.ts:214`
**Issue:** The contract and the server (`response-drafts.ts:22,182-183`) refuse a draft with more than 500 items, or over 262,144 UTF-8 bytes once serialised, with a 400. `wireDraft` and the form's `maxLength` attributes enforce only the per-field limits. Example: 10 controls, each with a 2,000-character description and 2,000-character evidence, is about 40 KB per risk in ASCII, so 7 risks go over. Non-Latin text (3 bytes per character) goes over in 2 to 3 risks. The 400 maps to the blocked `We couldn’t save your response. Your changes are kept here.`: autosave latches (see WD-02), nothing names the limit, and further typing is never saved. This contradicts 17-17 decision 2 ("so a save never fails for what the form holds"), which rests on `maxLength` alone.
**Fix:** Add `draftSize(wire)` to the domain (item count, plus `new TextEncoder().encode(JSON.stringify(wire)).length`). Disable `Add a mitigation control` and show a limit line before the bound, and give a 400 caused by size its own sentence (it would need copy approval). Test first: a `wireDraft` result over 262,144 bytes should be flagged by the domain before it reaches the action.

### WD-05 (Warning): a lost save answer becomes `RESPONSE_CHANGED`, and the refresh it asks for throws away newer edits
**File:** `apps/csrm/src/features/responses/use-response-autosave.ts:141-147,258-266`
**Issue:** `savedAtRef` advances only when an answer arrives. Sequence: save A (`expectedSavedAt=S0`) is committed by Strapi (`savedAt=S1`), but the answer is lost to a timeout or network drop. The action returns retryable and `savedAtRef` stays S0. The participant keeps typing, and save B sends `expectedSavedAt=S0`. The server returns 409 `RESPONSE_CHANGED` and autosave latches with `Your response changed in another tab…`, although there is one tab. Following the copy, `Refresh page` serves S1, `instant(S1) > instant(S0)`, and the effect at :259-264 resets the draft to the server's A content and calls `autosave.reset()`. Everything typed after A is gone. This is proven from the code. The trigger is a transport failure after the server committed, so how often it happens depends on the network.
**Fix:** On `RESPONSE_CHANGED`, read `getMyResponse` once. If its draft equals the last wire draft this tab sent, adopt its `savedAt` and re-send the current draft. Otherwise keep the copy as it is. Test first: mock save A to throw after the server would have committed, save B to return `RESPONSE_CHANGED`, and a re-read to answer A's draft. Expect a third save carrying the newer edits.

## Info

### WD-06 (Info): server-found issues outlive the fix
**File:** `apps/csrm/src/features/responses/use-response-autosave.ts:197-201`
**Issue:** `issues` is `local.length > 0 ? local : serverIssues`. Once the server has returned issues and the participant fixes them, `local` is empty, so the old `serverIssues` stay in the focused summary and under the fields until `requestSubmit` clears them. With WD-03, the local check can't see the server's date anyway.
**Fix:** Clear `serverIssues` in `change()` (any edit), or keep only the server issues whose field still holds the value that was submitted.

### WD-07 (Info): `ParticipantAssessmentDetail.parts` accepts repeats
**File:** `apps/csrm/src/features/assessments/assessment-schema.ts:624`
**Issue:** The contract declares `uniqueItems: true`. The My item, the analyst participants and `viewerParticipation` parsers all refine for uniqueness (`assessment-server-schema.ts:24,93,114`); this one doesn't. The parser is looser than the contract, and `partLabel` hides any repeat.
**Fix:** Add `.refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.')`, plus a parity boundary case.

### WD-08 (Info): any reason over 500 characters reads the "missing reason" sentence
**File:** `apps/csrm/src/features/responses/response-actions.ts:228`; `response-decision-domain.ts:110`
**Issue:** A trimmed reason over 500 characters returns `responseDecisionRefusal({status:400},{act})`, which gives `Give a reason for rejecting this proposal.` or `Say why you changed the proposal.`, sentences about a missing reason. `alreadyRecordedReason(label)` is `Already recorded as {label}.`, and `controlLabel` is bounded at 520 (ResponseItemDecisionView), so `Reject as already recorded` can produce more than 500 characters and be refused with the wrong sentence.
**Fix:** Truncate or bound the generated reason, or give an over-long reason its own field error (the form's own limit line).

### WD-09 (Info): the whole-assessment residual refusal names "This risk"
**File:** `apps/csrm/src/features/risk-curation/risk-curation-refusal-copy.ts:116-118`
**Issue:** With no `riskIds` (every eligible Risk), `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE` reads `This risk needs inherent ratings and a mitigation control …`. U5 words only the one-risk case, so a sentence for the whole assessment needs approved copy.
**Fix:** Raise copy for the whole-assessment case. Until then, pass the operation scope and use the family's fallback.

### WD-10 (Info): no tests cover the response service layer
**File:** `apps/csrm/src/features/responses/responses-service.ts:150-192`; `apps/csrm/src/features/assessments/released-assessment-route.test.ts:107`
**Issue:** `servedIssues` (the path `error.details.issues` on the openapi-fetch error body), the service-side closed input checks (`decisionsSchema`'s accept-only-with-accept refinement, `ownersSchema`) and `submitMyResponse`'s split between transport failure and refusal are only ever reached through mocks. A wrong issues path would show a count-only error (`issueCount ?? 1`, so "1 item needs attention") and fail no test. The released route test mocks the risks as `[]` for both actors, so the parser mismatch in WD-01 passes.
**Fix:** Add a `responses-service.test.ts` with a mocked `createStrapiClient`, covering the RESPONSE_INCOMPLETE body, a malformed issues body and the refused inputs. Give the route test real per-actor risk items.

### WD-11 (Info): duplicated parsers and helpers
**File:** `apps/csrm/src/features/responses/responses-schema.ts:15` and `apps/csrm/src/features/assessments/assessment-server-schema.ts:73` (two `ResponseRound` parsers); `response-domain.ts:263`, `response-decision-domain.ts:74`, `response-refusal-copy.ts:30` (three English-list helpers); `formatCount` in three modules; `assessment-schema.ts:633` and `assessment-server-schema.ts:167` (`context as unknown as …`)
**Issue:** These copies can drift apart, for example when a contract bound changes in one place but not the other. The casts hide a type mismatch in `requireReleaseFacts`'s context parameter.
**Fix:** Export a single `responseRoundSchema` from a server-only module, and the list and count helpers from `response-domain.ts`. Type `requireReleaseFacts` generically so no cast is needed.

## Checked and sound
- Every Phase 17 response parser matches its `specification.json` component: required keys, nullability, enums, `max`/`min`/`maxItems`, `strict()` against `additionalProperties: false`, and `ActiveUserSummary` left unbounded. The extra uniqueness refinements (control keys, risk ids, `changed`, `parts`) are ones the server always satisfies. `responseIncompleteIssuesSchema` matches the error schema's issues exactly.
- `MyRiskAssessmentSummary`, `ParticipantRiskListItem` and the analyst detail's response-stage shape parse in server-only modules. `assessment-schema.ts` takes only types from `assessment-server-schema.ts`, so the client route budgets gain no zod.
- Client boundary: `use-response-autosave.ts` imports only the `'use server'` actions and the zod-free domain. `responses-schema.ts` and `responses-service.ts` are imported only by server modules (`response-actions.ts`, `released-assessment-report.ts`). The response-stage lazy bodies are walked as client entries in `zod-client-boundary.test.ts`.
- No raw fetch: every call goes through `createStrapiClient()` with the literal contract path. All Server Actions take `unknown`, validate it with a closed `strict()` schema and call a single typed service. The client's names and numbers (`assignedAnalystName`, `roundNumber`, `controlLabel`) only shape copy. Strapi decides every act; nothing in the web authorises.
- U1, U2 and U4 copy matches §13 row by row, including U2's per-act sentences, the confirmed 17-15 executor rows and the 17-17 U3 extras. `ACTOR_IS_RISK_OWNER_COPY` is shared by U1, U2, U5 and K. The 19 Phase 17 reasons sit in the closed vocabulary in the recorded order, with parity tests.
- `draftCompletenessIssues` follows the server's `responseCompletenessIssues` rule for rule, including the order and the 29 February to 1 March rule in `latestDueDate`. `wireDraft` removes exactly the control characters the server refuses and flattens line breaks in single-line fields.
- The autosave engine sends one save at a time, queues one follow-up, and `saveNow` waits for the save in flight before submitting. `expectedSavedAt` is threaded from each answer. The round-closed-mid-edit and 404 states set read-only and gone. `savedResponses` keeps Back and Forward from replaying a stale `savedAt`.
- `startResidualReassessment` matches `ResidualReassessmentRequest` (1 to 50 distinct ids, or absent), and the new history sources, operation and adjustment code match the contract enums.
- The people search requires 2 or more trimmed characters before any call (SC3; tested). The Control search stays at 1.
- The `Payroll Manager` development identity holds exactly the Requestor's grants (D-67), and the sign-in test pins it.

## Web UI response stage lane (UR)

# Phase 17 code review, lane UR: Web UI, the response stage and the editor

Scope: the 31 files in the lane list. On the analyst's side: the editor's Phase 17 diff, Participants, the nomination sheet, the X-40 picker, the release-for-response card, the round panel, Responses, the decision form, residual reassessment, the AI proposals section and the risk rewrite. On the participant's side: the response form, the phone sheet, the response dialog and the participant round panel. Their tests are included. I traced calls into code outside the lane where a finding depends on it: `response-decision-domain.ts`, `response-domain.ts`, `response-actions.ts`, `response-refusal-copy.ts`, `use-response-autosave.ts`, `data-table.tsx`, `success-toast.ts`, Radix Dialog's `onCloseAutoFocus` in `node_modules`, and on the backend `response-decisions.ts` (restore), `round-responses.ts` (`assertDraftAllowed`) and `risk-owner-nomination.ts`. I checked each finding against 17-UI-SPEC §2 to §11, its accessibility contract, the approved copy, `17-PILOT-RULINGS.md` and the 17-15 and 17-17 SUMMARY decisions. Copy that 17-15 decision 8 confirmed (the picker's `Searching owners…` and related strings) is not reported. Routed items 1 to 11 are not reported.

## Findings index
| ID | Severity | File | Finding |
|---|---|---|---|
| UR-01 | Warning | `apps/csrm/src/features/responses/response-form.tsx:209` | The proposed-owner picker offers the assigned analyst. Strapi refuses the whole draft with 409, so every later autosave is blocked and the message is generic. |
| UR-02 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:173` | Undo from the decision note on `Make {name} risk owner` names the new owner as the one restored. |
| UR-03 | Warning | `apps/csrm/src/features/responses/round-panel.tsx:383` | Below 768px the error summary's links do nothing, because the fields sit inside the closed phone sheet. |
| UR-04 | Warning | `apps/csrm/src/features/responses/participants-section.tsx:209` | The nomination sheet's focus trap undoes the move to the Participants heading, so focus ends on `body`. Close and Escape also lose focus. |
| UR-05 | Warning | `apps/csrm/src/features/responses/response-dialog.tsx:45` | The release, close-round and submit confirmations have no Radix trigger, so dismissing them drops focus to `body`. |
| UR-06 | Warning | `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:580` | Starting the whole-assessment reassessment loses focus, and its job has no FE4-03 or FE4-08 focus handling. |
| UR-07 | Warning | `apps/csrm/src/features/responses/response-form.tsx:205` | A proposed-owner reason with no person passes the completeness check and is dropped from every save without telling the user. |
| UR-08 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:338` | When an Undo of `Reject remaining` is refused, the toast is titled `Proposals not rejected` while the proposals stay rejected. |
| UR-09 | Warning | `apps/csrm/src/features/responses/decision-form.tsx:166` | A network failure on Undo removes Undo for good, beside "Try again." with nothing to press. The toast's Undo also stays live after the note's Undo has run. |
| UR-10 | Warning | `apps/csrm/src/features/responses/response-items.tsx:125` | Rollback deletes the applied decision instead of restoring the previous one, so a refused re-decision can show a state the server does not hold. |
| UR-11 | Warning | `apps/csrm/src/features/responses/nomination-sheet.tsx:71` | A kept choice's mode always overrides the mode of the button that opened the sheet. |
| UR-12 | Warning | `apps/csrm/src/features/responses/analyst-responses.test.tsx:169` | Two negative assertions query a next/dynamic control synchronously, so they cannot fail. |
| UR-13 | Warning | `apps/csrm/src/features/responses/participants-section.tsx:78` | The participants table has no row headers on names, which the accessibility contract (1.3.1) requires. |
| UR-14 | Warning | `apps/csrm/src/features/responses/nomination-sheet.tsx:101` | The nomination sheet's and the release message's field errors are neither announced nor focused. |
| UR-15 | Warning | `apps/csrm/src/features/responses/response-form.tsx:412` | The read-only response puts a `<p>` directly inside `<dl>`, which axe reports as a serious `definition-list` violation. |
| UR-16 | Warning | `apps/csrm/src/features/responses/response-form.tsx:145` | `Control removed from your response.` with Undo uses Sonner's `toast.success`, which does not pause, instead of the paused X-14 `successToast`. |
| UR-17 | Warning | `apps/csrm/src/features/responses/release-for-response-card.tsx:190` | `Release for response`, and the picker's options and input, are below the touch-target height at 375. |
| UR-18 | Warning | `apps/csrm/src/features/assessments/assessment-editor.tsx:597` | For an analyst who is the Requestor, earlier rounds read `Not submitted`, because the editor derives the viewer from a risk they own. |
| UR-19 | Info | `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:575` | `{e} risks` is never made singular (`1 risks`), and the job line can fall back to `0 risks`. |
| UR-20 | Info | `apps/csrm/src/features/assessments/assessment-editor.tsx:578` | A failed rounds read adds another permanent toast on every refresh, and its copy describes a different read. |
| UR-21 | Info | `apps/csrm/src/features/assessments/assessment-editor.tsx:1291` | Adding or removing `ResponseDraftScope` around `content` remounts the whole editor tree. |
| UR-22 | Info | `apps/csrm/src/features/responses/decision-form.tsx:566` | A native `<select>` is used where the spec names a Select, and the layout and list helpers are duplicated. |
| UR-23 | Info | `apps/csrm/src/features/risk-curation/residual-reassessment-form.tsx:169` | The spinner has no `motion-reduce:animate-none`, unlike every sibling spinner. |
| UR-24 | Info | `apps/csrm/src/features/responses/response-form.tsx:416` | The read-only draft shows the due date as a raw ISO string. |
| UR-25 | Info | `apps/csrm/src/features/responses/decision-form.tsx:331` | An open `Reject remaining` row can read `Reject 1 proposals` or send an empty batch. |

## Warnings

### UR-01 (Warning): the participant's proposed-owner picker offers the assigned analyst, and Strapi then refuses every save of the whole draft
**File:** `apps/csrm/src/features/responses/response-form.tsx:209-219` (also `response-refusal-copy.ts:197-215`)
**Issue:** §11 lists "owner fields: the assigned Security Analyst" as not eligible, and the proposed risk owner is an owner field. `OwnerCombobox` here gets no `notEligible`, so the assigned analyst can be chosen. The server checks every proposed owner on each save: `round-responses.ts:247-248` calls `assertEligibleRiskOwner`, which throws 409 `OWNER_IS_ASSIGNED_ANALYST`. `myResponseRefusal` has no case for that reason (it handles only `OWNER_NOT_ELIGIBLE`), so it falls to the 409 fallback `This can’t be done in the assessment’s current state.` That result is `blocked`, so autosave stops.

Sequence: Requestor Jane types "Bo" into `Proposed risk owner`, picks Bob Doe (the assigned analyst), then adds two controls on other risks. Every save is refused, the save status gives a sentence that names no field, and nothing Jane writes is stored. This breaks G-4: the UI offers a person the server refuses.
**Fix:** Serve the assigned analyst's id on the participant projection, or a `notEligible` fact. Pass `notEligible` to the proposed-owner picker as the analyst editor does, and map `OWNER_IS_ASSIGNED_ANALYST` in `myResponseRefusal` to U1's sentence. First test to write: in `participant-response.test.tsx`, choosing the assigned analyst does nothing, and an `OWNER_IS_ASSIGNED_ANALYST` save refusal reads U1's sentence.

### UR-02 (Warning): Undo on the decision note names the newly made owner as the owner restored
**File:** `apps/csrm/src/features/responses/decision-form.tsx:173-175`; `apps/csrm/src/features/assessments/assessment-editor.tsx:873`
**Issue:** The toast is `ownerUndoneToast(props.currentOwnerName, riskNumber)`. `currentOwnerName` is the Risk's owner now (`risk.riskOwner`). `decideResponseItemsAction` calls `revalidateResponseStage`, which refreshes the editor route, so `risks` resets and `currentOwnerName` becomes the person just made owner. The toast's own Undo works because its closure captured the earlier render. The note's `Undo` button (`:260`), and any Undo after a reload, uses the fresh props.

Sequence: Sam owns RSK-1 → `Make Riley Chen risk owner` → the page refreshes → press `Undo` on the note → the toast reads `Undone. Riley Chen owns RSK-1 again.`, although Sam owns it again. §9.3 says `Undone. {previous} owns {risk number} again.` The unit test (`analyst-responses.test.tsx:307-324`) covers only the toast's Undo with fixed props.
**Fix:** Name the previous owner from the decision. The server already keeps `decidedValues.previousOwnerId`; add it, or the previous owner's display name, to `ResponseItemDecision` through a G-6 amendment if the contract lacks it. Until then, fall back to `ADD_UNDONE`'s wording on the note path. First test to write: render a decided owner item with `currentOwnerName` set to the new owner, press the note's Undo, and expect the previous owner's name.

### UR-03 (Warning): below 768px the error summary's links cannot reach their fields
**File:** `apps/csrm/src/features/responses/round-panel.tsx:248-253,383`; `apps/csrm/src/features/responses/response-form.tsx:64,78-105`
**Issue:** Below 768px, `ResponseForm` renders `ResponseSheet`, and `ResponseFields` mounts only inside the `ResponseStageDialog` while it is open (Radix unmounts closed content). The summary's links call `focusResponseField(id)`, and `document.getElementById(id)` returns null while the sheet is closed. Tapping `RSK-1: Give the control a title.` therefore does nothing, which breaks §6.4 ("one link per problem moving focus to its field") and the 2.4.3 row of the accessibility contract. No test covers it: the phone test at `participant-response.test.tsx:376` never submits.
**Fix:** Let the draft context request that a Risk's sheet opens: the link opens `Your response: {risk}` and then focuses the field inside it. First test to write: at phone width, submit an incomplete draft, tap the link, and expect the sheet open with focus on `Control title`.

### UR-04 (Warning): the nomination sheet never moves focus to the Participants heading, and its Close and Escape lose focus
**File:** `apps/csrm/src/features/responses/participants-section.tsx:209`; `apps/csrm/src/features/responses/nomination-sheet.tsx:108-110`; `apps/csrm/src/features/assessments/assessment-editor.tsx:1227-1241`
**Issue:** `NominationSheet.apply` calls `onApply`. `useRiskOwnerNomination.apply` then synchronously runs `document.getElementById(PARTICIPANTS_HEADING_ID)?.focus()` while the modal sheet is still mounted and trapping focus. Radix FocusScope's `focusin` handler returns focus into the sheet. `onOpenChange(false)` then unmounts the sheet. Radix `DialogContentModal.onCloseAutoFocus` always calls `preventDefault()` and focuses `triggerRef`, which is null because there is no `Dialog.Trigger` (`react-dialog/dist/index.js:154-157`). Focus ends on `body`, not on the heading §2.2 requires. Close and Escape end the same way, with no return to the opener (X-13; contract 2.1.2 and 2.4.3). No test asserts focus after Apply.
**Fix:** Keep the opener in the editor's `nominationSheet` state. Pass `onCloseAutoFocus` to `SheetPrimitive.Content`, call `preventDefault()`, and focus either the Participants heading (after Apply) or the opener (after Close). First test to write: open the sheet, Apply, and expect the `Participants` h2 to have focus. Then open it, press Escape, and expect the opener to have focus.

### UR-05 (Warning): dismissing the release, close-round or submit confirmation drops focus to `body`
**File:** `apps/csrm/src/features/responses/response-dialog.tsx:45-57`; callers `release-for-response-card.tsx:190-206`, `round-panel.tsx:165-182`, `round-panel.tsx:404-421`
**Issue:** `ResponseStageDialog` renders `Dialog` with `open` controlled and no `DialogTrigger`, so Radix's `triggerRef` is null. Radix always calls `preventDefault()` on close autofocus, then focuses `triggerRef.current`, which does nothing here. `Keep editing`, `Keep round open`, Escape and phone `Close` all leave focus on `body`, not on `Release for response`, `Close round {n}` or `Submit response`. Only `ResponseSheet` sets `onCloseAutoFocus` to return focus to its opener (`response-form.tsx:95`). This breaks contract 2.4.3 for three governance dialogs, and no test checks it.
**Fix:** Have `ResponseStageDialog` take a `returnFocus` ref, or require every caller to pass `onCloseAutoFocus`, and focus the control that opened it unless the act succeeded. Add one test for each dialog: open it, press `Keep …`, and expect the opener to have focus.

### UR-06 (Warning): starting the whole-assessment reassessment loses focus, and its job has none of FE4-03 or FE4-08
**File:** `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:563-581`; `residual-reassessment-form.tsx:66-75`
**Issue:** `onStarted` sets `residualJob`, so `residualRunning` becomes true, `reassessOffered` becomes false, and the whole `ResidualReassessmentForm` unmounts together with its popover and the focused `Reassess` button. Focus falls to `body`. Phase 16's section start does `setFocusSelector('[data-ai-proposals-job-status]')` (`:495-499`), but the residual follower uses `data-residual-job-status` and nothing focuses it. Its `onCompleted` and `onFailed` also ignore `hadFocus`, unlike `completed` and `failed` at `:505-516`. §10.2 says focus follows 16 §4.4 and §5 verbatim. The per-Risk path is correct: it focuses `[data-risk-rewrite-status]` through `startedResidual`.
**Fix:** In `onStarted`, call `setFocusSelector('[data-residual-job-status]')`, and give the follower FE4-08's `hadFocus` handling. First test to write: start the reassessment from the section, then expect `The AI is reassessing residual risk for 3 risks` to have focus.

### UR-07 (Warning): a proposed-owner reason with no person passes submission and is dropped from every save
**File:** `apps/csrm/src/features/responses/response-form.tsx:205-238` (with `response-domain.ts:555-558,655-662`)
**Issue:** `Propose a different risk owner` sets `proposedOwner: { ownerId: '' }`, and `Reason` is required (§7.1). `draftCompletenessIssues` checks the proposal only when `ownerId` is set, and `wireDraft` leaves out a proposal without its person. The proposed-owner `OwnerCombobox` has no `errorId` or `invalid`.

Sequence: open the proposal, type a reason, leave the person empty (for example, the search found no one), add one comment, and submit. The confirmation counts no owner proposal, the submission succeeds, and the reason has never been saved. A reload loses it without warning, because the wire draft equals the saved draft and the leave guard stays quiet. §7.4 says no input is lost.
**Fix:** Have `draftCompletenessIssues` raise `{ riskId, field: 'ownerId' }`, with copy such as `Choose a proposed risk owner.` (derived, for the pilot), for a proposal that has a reason and no person. Wire `errorId`/`invalid` on that picker. First test to write: a draft with only a proposed-owner reason produces the summary link and no confirmation dialog.

### UR-08 (Warning): when an Undo of `Reject remaining` is refused, the toast says the proposals were not rejected
**File:** `apps/csrm/src/features/responses/decision-form.tsx:333-344`
**Issue:** `undoAll` handles a refusal with `refusedToast(PROPOSALS_NOT_REJECTED, …)`. The refused act is the Undo. After `rollback`, the proposals stay rejected, yet the toast titled `Proposals not rejected` says the opposite. For example, the description `This decision can no longer be undone, because the assessment has moved on.` sits under a title stating that nothing was rejected. §9.3 puts an Undo refusal into family U4 on the note, as the single-item path does with `refuseUndo` (`:166-169`). The notes also keep offering an Undo that the server will refuse again.
**Fix:** On refusal, call `store.refuseUndo(id, result.message)` for each item and drop the misleading title, or use a title that names the Undo. First test to write: refuse `undoAll`, then expect no `Proposals not rejected` and U4's sentence on each note.

### UR-09 (Warning): a network failure on Undo removes Undo for good, and the toast's Undo outlives the note's Undo
**File:** `apps/csrm/src/features/responses/decision-form.tsx:156-177,194,213,246,257`
**Issue:** (a) `send` turns a thrown action into `{ kind: 'retryable', message: 'We couldn’t record your decision. Try again.' }`. `undo` stores every refusal with `refuseUndo` whatever its kind, and `:257` then replaces the note's Undo with that text. The user is told to "Try again" and has nothing to press until they reload the page. (b) The success toast's `Undo` stays active while the toast is paused or still showing, after the note's Undo has already run. Pressing it sends `restore` again. Strapi treats a restore on an undecided item as UNCHANGED (`response-decisions.ts:488-489`), so the second press shows a second `Rejection undone…` toast. If the analyst decides again within that time, the old toast's Undo reverses the new decision, because it acts on the item and not on the decision it was offered for.
**Fix:** (a) For `retryable`, keep Undo on the note and show the toast with `Try again`. Store only `blocked` refusals. (b) Dismiss the decision's toast when the note's Undo runs, using the id `successToast` returns, or make `undo` a no-op unless the item still holds that decision. First test to write: make Undo throw, then expect `Undo` still present on the note.

### UR-10 (Warning): rollback deletes the applied decision instead of restoring the previous one
**File:** `apps/csrm/src/features/responses/response-items.tsx:125-128` (with `:93-97`)
**Issue:** `rollback` removes the item's entry from `applied.changes`, so `decisionOf` falls back to `entry.item.decision` from the last served read. Sequence: a rejected item → note `Undo` succeeds (`settle(id, null)`, then `changed()` starts a reread) → before the reread lands, or when it fails (UR-20), press `Reject` again → the refusal arrives (for example a network failure) → `rollback` deletes the `null` entry → the card shows the served `Rejected` with Undo, while the server holds the item as undecided. The window is narrow. I reasoned this from the code and did not reproduce it.
**Fix:** Have `apply` record each item's prior applied value, or a "none", and have `rollback` restore that value instead of deleting the entry. First test to write: undo, then reject with a refusal while `entries` is unchanged, and expect `Awaiting decision`.

### UR-11 (Warning): the nomination sheet ignores the mode of the button that opened it once a choice is kept
**File:** `apps/csrm/src/features/responses/nomination-sheet.tsx:53,71,81-87`
**Issue:** `readKept` always returns a mode (`'selected'` or `'every'`), so `kept?.mode ?? initialMode` never reaches `initialMode`. A choice is kept on any edit, including only choosing a person. Sequence: `Set owners by risk` → check RSK-2 → Close → `Set one owner for every risk` → the sheet opens on `Selected risks` with RSK-2 checked. Pressing `Set risk owner` then names an owner for one risk only. §2.2 says `Every risk ({n})` is the default when the sheet opens from `Set one owner for every risk`.
**Fix:** Keep the person and the checked risks, but let the opener choose the mode (`mode: initialMode`). First test to write: keep a `selected` choice, open the sheet from `Set one owner for every risk`, and expect `Every risk (n)` to be checked.

### UR-12 (Warning): two negative tests cannot fail
**File:** `apps/csrm/src/features/responses/analyst-responses.test.tsx:169-174`; `apps/csrm/src/features/risk-curation/ai-proposals-section.test.tsx:267-272`
**Issue:** `DecisionForm` and the section's `ResidualReassessmentForm` load through `next/dynamic`, which is asynchronous here: the positive tests need `findByRole` (`:181`, `:262`). Both negative tests render and then call `queryByRole(...)` synchronously. The control could not have loaded yet, so `not.toBeInTheDocument()` and `toBeNull()` pass even when `decide` is ignored or `eligibleCount: 0` still offers the control.
**Fix:** Assert that the loading skeleton is absent (`queryByRole('status', { name: 'Loading the decision actions' })`), or wait for a positive control in the same render before asserting the absence. Also unmount between the two `renderClient` calls.

### UR-13 (Warning): the participants table has no row headers
**File:** `apps/csrm/src/features/responses/participants-section.tsx:77-78,111-127`; `apps/csrm/src/components/csrm/data-table.tsx:214,461`
**Issue:** The accessibility contract (1.3.1) says "the participants table has row headers on names". `DataTable` renders every body cell as `TableCell` (`<td>`) and has no row-header option, so `Name` is a plain cell.
**Fix:** Add a `rowHeader` column flag to `DataTable` that renders `<th scope="row">`, and set it on `displayName`. First test to write: `getByRole('rowheader', { name: 'Jane Doe' })`.

### UR-14 (Warning): field errors in the nomination sheet and the release confirmation are neither announced nor focused
**File:** `apps/csrm/src/features/responses/nomination-sheet.tsx:101-111,145,179`; `apps/csrm/src/features/responses/release-for-response-card.tsx:164-166,230`
**Issue:** `Set risk owner` never disables (§2.2) and shows `Choose a risk owner.` or `Choose at least one risk.` as plain `<p>`. They have no `role="alert"`, focus stays on the button, and the description is read only once focus reaches the field. The release message's over-limit error behaves the same way. A screen-reader user who presses the action hears nothing. The decision form's errors do use `role="alert"` (`decision-form.tsx:522,642`).
**Fix:** Move focus to the first invalid field (the picker input, or the first risk checkbox), or give the errors `role="alert"`. First test to write: press `Set risk owner` with nothing chosen, and expect the `Risk owner` combobox to have focus.

### UR-15 (Warning): the read-only response renders invalid `<dl>` content
**File:** `apps/csrm/src/features/responses/response-form.tsx:411-412`
**Issue:** `<dl>` contains `<p className="text-sm font-medium">Proposed mitigation control n</p>` as a direct child. axe's `definition-list` rule (serious) fails, and this state (a closed round with an unsubmitted draft, §6.3 and §7.4) falls within §17's scope of "zero serious or critical axe violations".
**Fix:** Move the label outside the `<dl>` as a heading or `<p>` before it, or wrap it in `<div><dt>…</dt></div>`. First test to write: run axe on `after the round closes before submitting…` (`participant-response.test.tsx:462`).

### UR-16 (Warning): the remove-control Undo toast does not pause
**File:** `apps/csrm/src/features/responses/response-form.tsx:145-156`
**Issue:** §7.1's `Control removed from your response.` with `Undo` is an X-14 success toast. Every other Undo toast in this phase uses `successToast`, which pauses on focus and on hidden pages (WCAG 2.2.1, `success-toast.ts:17-25`). This one calls Sonner's `toast.success`, so a keyboard user who tabs to its Undo can lose it to Sonner's timer. `Control restored.` has the same problem.
**Fix:** Use `successToast(…, { action: toastAction('Undo', …) })` and `successToast('Control restored.')`. Update the test's toast spy.

### UR-17 (Warning): the primary `Release for response` button, and the picker at 375, are below the touch-target height
**File:** `apps/csrm/src/features/responses/release-for-response-card.tsx:190`; `apps/csrm/src/features/assessments/owner-combobox.tsx:237,258`
**Issue:** The card's action is `Button` at the default size (`h-9`) with no `max-md:min-h-11`, although every other Phase 17 action has one. The X-40 picker is now used in phone sheets (nomination, the add form, `Your response`), and its input is `h-9` with options at `py-1.5` at every width. That falls short of the contract's 2.5.8 "touch-target height below" 768px.
**Fix:** Add `max-md:min-h-11` to the card's button, to the picker's input and to its options, and extend the 375 axe and layout checks to the open picker.

### UR-18 (Warning): for an analyst who is the Requestor, earlier rounds read `Not submitted`
**File:** `apps/csrm/src/features/assessments/assessment-editor.tsx:595-604,1298`
**Issue:** `viewerId` is the `riskOwner` of the first Risk in `ownRiskIds`. An analyst who raised the request and owns no Risk (D-27's "Requestor of their own request") has `ownRiskIds: []`, so `viewerId` is null. Every round except the one `myResponse` covers then reads `Your response: Not submitted` in §6.3's `Response rounds` list, even when they submitted. The page passes `viewer.documentId: ''` (`review/assessments/[documentId]/page.tsx:180`), which is why the editor works around it. `otherParticipantNames` falls back to matching display names, so another participant who shares the analyst's name disappears from the submit confirmation.
**Fix:** Pass the viewer's real `documentId` from the page, or serve it on `viewerParticipation`, and match responders by it. First test to write: an analyst with `parts: ['requestor']`, no owned risks and two rounds, who submitted in round 1, reads `Your response: Submitted` for round 1.

## Info

### UR-19 (Info): `{e} risks` with one risk, and a `0 risks` fallback
**File:** `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:575`; `residual-reassessment-form.tsx:64,88`
**Issue:** With one eligible risk the control reads `Reassess residual risk for 1 risks`. The spec writes `{e} risks` with no singular, while its other counts use `{risk|risks}`. A whole run seeded from the server after a reload (`residualTarget` null) names the current eligible count, which may not be the count asked for, and shows `0 risks` when `reassess` is null.
**Fix:** Ask the pilot for the singular. Name the whole run without a count when the count is unknown.

### UR-20 (Info): a failed rounds read stacks permanent toasts, and the copy describes a different read
**File:** `apps/csrm/src/features/assessments/assessment-editor.tsx:571-587`
**Issue:** Each refresh (after every decision, through revalidation) reruns the effect, and each failure adds another `duration: Infinity` toast with no `id`. Line 499 deduplicates through `notRefreshedToast`. The description talks about "latest review state and release readiness", but this read is the submitted responses.
**Fix:** Reuse `notRefreshedToast.current` as the toast id, and use wording about the responses.

### UR-21 (Info): adding or removing `ResponseDraftScope` remounts the editor
**File:** `apps/csrm/src/features/assessments/assessment-editor.tsx:1291-1303`
**Issue:** When `participant` or `myResponse` changes from null to non-null or back, the root element type changes, so React remounts the whole editor subtree. Focus and open forms are lost. Editing is paused while a round is open, so the impact is small.
**Fix:** Always render the provider, with a null draft when there is no participant.

### UR-22 (Info): a native select and duplicated helpers
**File:** `apps/csrm/src/features/responses/decision-form.tsx:566`; `residual-reassessment-form.tsx:29-38`; `field-comparison.tsx:188-191` and `response-decision-domain.ts:74-76`
**Issue:** `Effectiveness` is a hand-styled `<select>`, while the spec names a Select and the rules say to use shadcn first. `useIsWide` is reimplemented beside `use-response-layout.ts`, and `listed()` exists in two places.
**Fix:** Use the shared helpers, and use the shadcn Select or record why the native select stays.

### UR-23 (Info): the residual form's spinner ignores reduced motion
**File:** `apps/csrm/src/features/risk-curation/residual-reassessment-form.tsx:169`
**Fix:** Add `motion-reduce:animate-none`, as `release-for-response-card.tsx:196` does.

### UR-24 (Info): the read-only draft shows a raw ISO date
**File:** `apps/csrm/src/features/responses/response-form.tsx:416`
**Issue:** It shows `2026-12-15`, where §8.1 and the voice rules use `15 December 2026`.
**Fix:** Format the date with the calendar formatter that `controlLine` uses.

### UR-25 (Info): an open `Reject remaining` row can name one proposal, or none
**File:** `apps/csrm/src/features/responses/decision-form.tsx:327-331,374`
**Issue:** While the row is open, `count < 2` does not hide it. If another item is decided meanwhile, the row reads `Reject 1 proposals`, and at zero it sends an empty batch, which the action's `.min(1)` rejects as 400.
**Fix:** Close the row, or use the single-proposal labels, once `count < 2`.

## Checked and sound
- Business logic stays out of JSX. Copy and derivations sit in `response-decision-domain.ts` and `response-domain.ts`. Participant text renders as plain text (`whitespace-pre-wrap`), with no `dangerouslySetInnerHTML` in the lane.
- The lane's non-test files have no hard-coded colours. Every class used is a semantic token present in `globals.css` (`text-text-link`, `bg-surface-muted`, `text-foreground-secondary`, `bg-overlay`, `shadow-overlay`).
- Decisions are offered only when `decide` is set (editable, no round open, not a named owner) and the round is closed. During a round the editor withholds edit, AI, nomination and release controls behind the §5.1 lines, and a named owner gets the one §5.2 line with nothing disabled. Both are tested.
- The add form waits for the server, guards double submit with `adding`, maps `CONTROL_ALREADY_ON_RISK` to the field error and `Reject as already recorded`, and sends only changed values in the contract's order. The reject row's Enter and Escape behave as §9.2 says, and Escape keeps typed text (amendment 1).
- The X-40 picker sends nothing under two characters, lists suggestions first and once, lists the assigned analyst with `aria-disabled` so choosing them does nothing (by click or Enter), and shows the full-page line. Radix's popover dismissal calls `preventDefault`, so Escape closes the list without closing the surrounding form.
- Release for response is offered only to the assigned analyst when ready, guards re-entry with `pending`, keeps the message in the session store, refreshes on `RELEASE_FOR_RESPONSE_NOT_READY`, and moves focus to the round heading once the refreshed page shows the round. Close round asks for confirmation only when someone is outstanding, guards `pending`, and moves focus to the heading after the refresh.
- The participant round panel's states match §6.3. Submission is guarded (`requestSubmit` and `submit` check `submitting`, and `closeConfirmation` refuses while submitting). The error summary takes focus from 768px, and the phone sheet returns focus to its opener.
- Residual reassessment is offered only when the editor's facts allow it (editable, `rewrite.allowed`, not the requesting analyst, eligible, not running). Its two changes, `Sources` or `No control cited`, and the planned-controls line follow §10.2. `Open AI changes` sends each Risk to `-rewrite` or `-residual` by run operation.
- The editor's dynamic imports (release card, nomination sheet, Responses, response form, reassessment) each have a `loading` Suspense boundary (D-72).

## Web UI list, landing and shell lane (UL)

# Phase 17 code review, lane UL: Web UI, the list, landing and shell surfaces, and their data modules

Scope: the 68 files in the lane list, by their Phase 17 diff (`git diff 8a284be9..0718a9e0`) and in full where Phase 17 reworked them (`released-assessment.tsx`, the three `/app/assessments` routes, `requestor-home*.ts(x)`, `status-badge.tsx`, `participation-status-badge.tsx`, `navigation*.ts`, `risk-register-filters.tsx`). Call chains traced: `released-assessment-report.ts` (`loadRequestorReleasedAssessment`, `loadParticipantResponse`, `releasedRisksOf`), `assessment-service.ts` (`parseMyRiskAssessmentQuery`, `listMyRiskAssessments`, `countMyRiskAssessments`, `listMyReleasedAssessments`), `assessment-server-schema.ts` (the participant transform), `response-form.tsx`, `round-panel.tsx`, `assessment-editor.tsx` (the analyst-participant path), `record-route-metadata.ts`, `states.tsx`. On the server side: Strapi's `assessment-participation-repository.ts` (`applyCriteria`, `myRiskAssessmentRatingSummary`), `assessment-scope.ts` (`projectParticipantRisk`) and `request-lifecycle.ts` (`roundAction`). Bindings read: 17-UI-SPEC §1, §6, §7.1–7.4, §8.1, §12, §14, §15, UI-D6; `17-PILOT-RULINGS.md`; the decisions in 17-17-SUMMARY and 17-18-SUMMARY; the design direction's touch-target rule. This review did not re-report the routed items. Item 6 is mentioned only as related, under UL-01 and UL-11.

## Findings index
| ID | Severity | File | Finding |
|---|---|---|---|
| UL-01 | Warning | `apps/csrm/src/features/home/requestor-home-presentation.ts:129` | Home's Released assessments footer and rating chips open the widened My list, whose totals no longer equal theirs (X-10). |
| UL-02 | Warning | `apps/csrm/src/features/home/requestor-home.tsx:156` | A Requestor's awaited response appears twice in Needs your action, and the truncation note counts it twice. |
| UL-03 | Warning | `apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx:31` | The document title reads `Released Risk Assessment` at every stage, against UI-D6. |
| UL-04 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:250` | Before release the participant surfaces still name things "released": the risk icon `Released risk`, the empty line, the table name, the refusal and unavailable copy. |
| UL-05 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:196` | The participant page's error state has no `Try again` (§15). A failed response or rounds read now reaches it. |
| UL-06 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:350` | The participant route's skeleton is not §15's: no notice line, panel card or risk cards. |
| UL-07 | Warning | `apps/csrm/app/(app)/app/review/assessments/[documentId]/page.tsx:182` | An analyst-participant whose own-response read fails silently loses their round panel and response area, with no error. |
| UL-08 | Warning | `apps/csrm/src/features/assessments/released-assessment.tsx:109` | The new Part, Stage and Response selects are 36px tall below 768px, under the 44px touch target. |
| UL-09 | Warning | `apps/csrm/src/features/reports/figure-link-audit.test.ts:273` | The figure-link audit walks a Needs your action footer the Home no longer renders, so it cannot fail on the real footer or the new awaited link. |
| UL-10 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:489` | The participant lifecycle reads `Current lifecycle state: In review` beside the stage badge, and its comment wrongly cites §14.5. |
| UL-11 | Info | `apps/csrm/src/features/assessments/assessment-schema.ts:284` | The client list receives `overallRating` before release while rendering `Not released`, contrary to the page's "only what it renders" comment. |
| UL-12 | Info | `apps/csrm/app/(app)/app/assessments/[documentId]/report/page.tsx:35` | The report route's state before release has no h1. |
| UL-13 | Info | `apps/csrm/app/(app)/app/assessments/error.tsx:11` | The list's error boundary reads `We couldn’t load this page`, not §15's `We couldn’t load risk assessments`. |
| UL-14 | Info | `apps/csrm/src/features/assessments/released-assessment.test.tsx:622` | Two new tests drive a participant with no `participation`, a shape the parse never produces, so they test the generic branch. |
| UL-15 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:411` | `participantsOf` removes duplicate participants by display name, so two people with the same name show as one. |
| UL-16 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:101` | A released row with no release date reads `Not released` on desktop and `Released Not recorded` on the phone card. |

## Warnings

### UL-01 (Warning): Home's Released assessments figures open a list whose totals no longer equal them
**File:** `apps/csrm/src/features/home/requestor-home-presentation.ts:129`, `:382`; `apps/csrm/src/features/home/requestor-home.tsx:276`
**Issue:**
- **The footer.** Home's Released assessments reads `listMyReleasedAssessments` (`filters[stage]=released`, `assessment-service.ts:643`), and its chips read the released-only rating summary (`myRiskAssessmentRatingSummary`, `whereExists(releasedRow)`). The footer still links `list.href: '/app/assessments'` with `View all {released total} in My risk assessments`. Since 17-18 that list holds every participation at every stage. Take a person with 2 released assessments and 1 released for response: Home says `View all 2`, and the list shows 3 rows.
- **The chips.** Each chip opens `/app/assessments?overallRating=High` (`:382`), named `High: 2 released risk assessments`. Strapi's My list applies `a.overall_rating = ?` with no stage condition (`assessment-participation-repository.ts:287`). The rating is set before release: the AI draft writes it, and release readiness requires it (`assessment-workflow.ts:351`). So the list also includes High assessments in `released-for-response` and `with-security-analyst`, and their Overall rating cell reads `Not released`. The chip and the list disagree (X-10, equal totals), and the list says `Not released` under a rating filter that matched on that rating.
- **The audit.** `figure-link-audit.test.ts:273` pins the stale `/app/assessments` href.

§14.2 changes only the section's read ("reads the participant predicate; its copy is unchanged"), not the equal-totals rule. Related: routed item 6 is about the rating before release in the export. This finding is about Home's links and the list's filter.

**Fix:** In `requestorHomeCopy.released.list.href`, use `/app/assessments?stage=released`. In `ratingChipLinks`, use `/app/assessments?stage=released&overallRating={rating}`. The list then shows the `Stage: Released` chip, so it never looks unfiltered. Test first: in `figure-link-audit.test.ts` and `requestor-home.test.tsx`, expect the footer and chip hrefs to carry `stage=released`. That test fails today.

### UL-02 (Warning): A Requestor's own awaited response is listed twice in Needs your action
**File:** `apps/csrm/src/features/home/requestor-home.tsx:156-171`
**Issue:** Take a round that is open while the Requestor's response is not submitted. Strapi gives the request `holder: 'requestor'` and the next action `Respond to round {n}.` linked to `#your-response` (`request-lifecycle.ts:210-212`). The same assessment is in the My list with `awaiting=me`. Needs your action renders both:
- the awaited row (`{number} · {title}` / `Round 1 · Released for response …` / `Respond to round 1.`);
- the request row (`{request} · {title}` / `Respond to round 1.`).

Both lead to the same `#your-response`. The note, `needsActionFooter(shown, { requests, responses })`, adds the two totals, so one piece of work reads `2 of 2` and counts twice against the section's bound of 10. The tests use only a `risk-owner` awaited row (`requestor-home.test.tsx`, `awaitedResponse()`), so they never show the overlap. §14.2 lists the awaited responses first and does not ask for the same work to repeat. Whether this is a spec gap or an implementation gap, the Home a Requestor sees is wrong.

**Fix:** Before the bound, leave out request rows with `holder === 'requestor'` and `stage.key === 'released-for-response'`. Each one is the Requestor's awaited response, which the awaited row already shows. The note then counts what is shown, or the pilot rules on the note. Test first: a Home with one request (`holder: 'requestor'`, stage `released-for-response`) and its awaited response (`parts: ['requestor']`) has exactly one list item.

### UL-03 (Warning): The participant page's document title still says "Released Risk Assessment" at every stage
**File:** `apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx:31`
**Issue:** `generateMetadata` returns `'Released Risk Assessment | IdamBox CSRM'` for every readable assessment. UI-D6 (17-UI-SPEC "Decisions recorded", line 768) says: "The participant page title is `Risk assessment` …; it is no longer `Released risk assessment`", because participants read before release (D-27). A risk owner who opens the page while it is `Released for response` gets the browser tab, history entry and screen-reader page title `Released Risk Assessment`. This is wrong for WCAG 2.4.2 Page Titled, and CONTEXT.md lists "Released (alone)" under Avoid for this stage. Two e2e checks pin the stale title: `production-hardening.spec.ts:515` and `accessibility.spec.ts:390`, `:786`.

**Fix:** Use `'Risk Assessment | IdamBox CSRM'`, or the route-title form `routeTitle('Risk assessment')`. Test first: change `released-assessment-route.test.ts:59` to expect the new title, then update the two specs.

### UL-04 (Warning): The participant surfaces still announce "released" before release
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:250`, `:627`, `:175`, `:196-217`
**Issue:** 17-17 and 17-18 made these surfaces stage-aware, but several names still say "released", and assistive technology reads them on unreleased assessments:
- `:250`: every risk card, including the participant's at `released-for-response` and `with-security-analyst`, carries `<CheckCircle2 aria-label="Released risk" className="text-success" />`. A screen reader hears "Released risk", shown in the success colour, on a risk that the stage notice says is "not final".
- `:627`: an empty risk list on the participant page reads `No released risks are available.`.
- `:175`: the My list's table is still named `My released risk assessments`, though it lists every stage (17-18 SUMMARY: "keeps its name").
- `:196-217`: `AssessmentUnavailableNotice` is still Phase 10 copy for the Requestor alone. A risk owner gets it on the participant page in the `permission` and `unavailable` states:
  - the header `Released assessment details cannot be displayed.`;
  - `You can open released assessments for your own requests.`;
  - `Only complete assessments released for your own requests can be displayed.`;
  - the link `Back to released assessments`, which goes to `/app/assessments`, now headed `My risk assessments`.

None of these strings is in 17-UI-SPEC.

**Fix:** In the participant view, render the `CheckCircle2` only when `stage === 'released'`, or drop its name. Use `No risks are available.`, or ask the pilot for copy. Name the table `My risk assessments`. Take the notice's copy from §15 and §6.5 (the not-found and error states), and its back link from `pageHeadings.myRiskAssessments`. Test first: in `released-assessment.test.tsx`, render a `released-for-response` participant view and expect no element named `Released risk`.

### UL-05 (Warning): The participant page's error state has no Try again, and a failed response read now reaches it
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:196-221`; `apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx:53`
**Issue:** §15 gives the participant page the error `We couldn’t load this risk assessment` · `Try again`. `AssessmentUnavailableNotice` shows the title and `Try again. If the problem continues…` but offers only the link `Back to released assessments`. It has no retry control.

Phase 17 adds a new path into this state. `loadParticipantResponse` returns `error` whenever `getMyResponse` or `listResponseRounds` fails, and the page then renders `state="error"` (`page.tsx:53`). So one 5xx on the rounds read hides the whole assessment, which the detail, risks and controls reads had loaded. The participant also cannot retry in place.

**Fix:** Render the shared `ErrorState noun="this risk assessment"` with `retry={() => router.refresh()}` (the view is a Client Component), as the list does at `:187`. Test first: `ReleasedAssessmentDetailView state="error"` has a `Try again` button.

### UL-06 (Warning): The participant route's loading skeleton is not §15's
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:350-359` (rendered by `apps/csrm/app/(app)/app/assessments/[documentId]/loading.tsx`)
**Issue:** §15, participant page, Loading: "Route skeleton: header, notice line, panel card, a definition-list card, two risk cards". `ReleasedAssessmentDetailSkeleton` is unchanged from before Phase 17: a header, a 256px block and a 320px block. Its status reads `Loading released risk assessment…`, which is also wrong before release (see UL-04). A layout that jumps on load fails the design direction's "skeletons that mirror the real layout" and G-4.

**Fix:** Build the skeleton in §15's order:
1. the eyebrow and h1 lines;
2. a notice line;
3. a panel card;
4. a definition-list card;
5. two risk cards.

Name it `Loading risk assessment`. Test first: assert those five regions and the name.

### UL-07 (Warning): An analyst-participant's failed own-response read silently drops their participation
**File:** `apps/csrm/app/(app)/app/review/assessments/[documentId]/page.tsx:78-87`, `:182`
**Issue:** `participates ? getMyResponse(documentId) : undefined` is passed on as `myResponse={myResponseResult?.data ?? null}`. A refused or failed read becomes `null`, with no log, no state and no error. `assessment-editor.tsx:592-595` and `:1291` then return no `participant` and no `ResponseDraftScope`. An analyst who is a named risk owner (17-UI-SPEC §5.2, §5.3; D-37), in an open round, sees the analyst page as if they took no part: no round panel in its participant form and no `Your response`. They cannot tell that their response is missing. §15 gives the response area an error state (X-1 failed save; U3), and the round panel family U2 and U3. A silent absence is in neither.

**Fix:** When `participates` and `myResponseResult.error` are both set, pass a `myResponseError` flag. The editor then renders the round panel's error line with `Try again` in place of the participant form. Test first: in a route test, make `getMyResponse` fail for an analyst with `viewerParticipation.parts = ['risk-owner']` and an open round, and expect an alert in the round panel.

### UL-08 (Warning): The My list's new selects miss the 44px touch target on phones
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:109`, `:170-172`
**Issue:** `selectClassName = 'block h-9 min-w-48 …'` gives a 36px height at every width. The design direction (§4 sizing: "touch targets ≥44px below 768px") applies to the three selects 17-18 adds (Part, Stage, Response) at 375. Lane UL's own `risk-register-filters.tsx:55` applies the rule with `h-11 … md:h-9`. The older Overall rating select shares the class, so it has the same defect.

**Fix:** `h-11 md:h-9` in `selectClassName`. Test first: assert the class on the three selects, or measure 44px in the 375 project of the list's accessibility spec.

### UL-09 (Warning): The figure-link audit cannot fail on Needs your action's real footer
**File:** `apps/csrm/src/features/reports/figure-link-audit.test.ts:273-278`
**Issue:**
- **It audits the wrong footer.** For `needsAction`, the audit builds its figure from `sectionFooter(requestorHomeCopy.needsAction, shown, total)`. Since 17-18, the Home renders Needs your action's footer from `needsActionFooter(shown, { requests, responses })` (`requestor-home.tsx:168`). The audited footer is no longer on screen. A regression in `needsActionFooter`, such as a wrong href or count for `View all {a} in My risk assessments` (opening `/app/assessments?awaiting=me`), passes the audit.
- **It misses the new figures.** Phase 17's two new figures are absent from the audit: that link, and the sidebar's awaited-responses count. Under UX-09 criterion 2, every Home figure must be walked or listed as an exception.
- **It pins a defect.** The audit asserts the released footer's stale href (UL-01).

**Fix:** Build the Needs your action figures from `needsActionFooter`, one entry per link: `requests` opening `/app/requests?holder=requestor`, and `responses` opening `/app/assessments?awaiting=me`. Add the sidebar's `myRiskAssessmentsAwaitingResponse`, or record it as a documented exception. The first assertion that would fail today is that the audit holds a figure whose href is `/app/assessments?awaiting=me`.

## Info

### UL-10 (Info): The participant lifecycle disagrees with the stage, and its comment cites the wrong section
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:489-490`
**Issue:** The comment says "17-UI-SPEC §14.5 adds `Released for response`", but `AssessmentLifecycleStepper` takes only `assessmentStatus` (`assessment-domain.ts:93-104`). §14.5 changes the *request* stepper. At `released-for-response`, the participant reads `Current lifecycle state: In review` directly under the `Released for response` badge. Keeping the stepper (17-17 deviation 7) is confirmed, so this finding covers only the wrong comment and the conflicting vocabulary.
**Fix:** Correct the comment. Ask the pilot whether the participant page shows the stepper only once released, or with a stage-aware current label.

### UL-11 (Info): The client list carries the rating before release
**File:** `apps/csrm/src/features/assessments/assessment-schema.ts:284-286`; `apps/csrm/app/(app)/app/assessments/page.tsx:26`
**Issue:** `myRiskAssessmentListItem` copies `overallRating` for every stage into the client payload. The table then renders `Not released`. The page's comment says "the client list gets only what it renders" (D-23, WR-304). Related: routed item 6.
**Fix:** `overallRating: stage === 'released' ? overallRating : null` in `myRiskAssessmentListItem`, decided with item 6.

### UL-12 (Info): The report's state before release has no h1
**File:** `apps/csrm/app/(app)/app/assessments/[documentId]/report/page.tsx:35-41`
**Issue:** The route renders only `EmptyState`, whose default heading is an h2 (`states.tsx:24`). The page has no h1, unlike every other in-shell page (`PageHeader`).
**Fix:** Pass `headingLevel="h1"`, or put the state under a `PageHeader title="Print report"`.

### UL-13 (Info): The list's error boundary is not §15's error copy
**File:** `apps/csrm/app/(app)/app/assessments/error.tsx:11`
**Issue:** `<ErrorState retry={retry} />` with no noun reads `We couldn’t load this page`. §15, My risk assessments, Error is `We couldn’t load risk assessments` · `Try again`. The in-page state (`released-assessment.tsx:187`) has it right.
**Fix:** `noun="risk assessments"`.

### UL-14 (Info): Two new tests exercise the generic branch with a participant shape the parse never makes
**File:** `apps/csrm/src/features/assessments/released-assessment.test.tsx:622-650` (fixture `:51`)
**Issue:** `releasedDetail` is `actor: 'participant'` with no `participation`. The participant transform always sets `participation` (`assessment-server-schema.ts:223-228`), so production never sends this shape. These tests drive the generic (analyst) branch. The `viewOf` suite covers the participant branch, so no defect hides behind them, but their titles claim participant behaviour. The overview definition list is also written twice (`:321-335` and `:534-547`).
**Fix:** Give these two tests `participation`, or relabel them as the analyst actor's. Render the generic overview through `AssessmentOverviewFacts`.

### UL-15 (Info): Participant names are made unique by display name
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:411`
**Issue:** `names.includes(owner.displayName)` collapses two different owners who share a display name. The submit confirmation, §6.4's `the other participants ({names}) will see it`, then names one fewer person.
**Fix:** Remove duplicates by `documentId`, then map to names.

### UL-16 (Info): The Released cell and the phone card disagree for a released row with no release date
**File:** `apps/csrm/src/features/assessments/released-assessment.tsx:101`, `:184`
**Issue:** The desktop `Released` cell falls back to `Not released`, while the row's stage reads `Released`. The phone card shows `Released Not recorded`.
**Fix:** Use `fallback={assessment.stage === 'released' ? 'Not recorded' : NOT_RELEASED}`.

## Checked and sound
- **The participant page before release.** A non-participant, or a participant before the gate, gets Strapi's 404 and the in-shell not-found (`page.tsx:44`; the report route `:33`, and its metadata `:26` maps 403 to not-found as well). A masked risk is the number and one line, has no response area (`:607`), and its controls are not read (`released-assessment-report.ts:127`). A risk being prepared after release is a contract mismatch, never rendered.
- **Drafts.** Another participant's draft is never shown. `ResponseItems` renders only `listResponseRounds`' submitted entries, and the viewer's own draft comes only through `getMyResponse`. `ResponseForm` returns null for any risk outside `permittedRiskIds` (`response-form.tsx:57`).
- **The report route.** Before release it shows U7's `This report isn’t available yet` state, never the not-found, and reads no risks (the test asserts `listReleasedAssessmentRisks` is not called).
- **Header actions.** `Print report` and `Export` render only when `stage === 'released'`, and the report model is built only then.
- **My list, query and counts.**
  - The query parse closes `part`, `stage` (without `not-shared`) and `awaiting`.
  - The sidebar count, Home's awaited figure and `?awaiting=me` all read the same `filters[awaiting]=me` total.
  - The chips use §14.1's labels plus the approved `Response: Awaiting your response`.
  - The empty-state copy (first use and filtered) matches §14.1.
  - The phone card has §14.1's order.
- **The export action.** It refuses unknown `part`, `stage` or `awaiting` values (`closedKeys`) and sends the list's filters.
- **Shell and Home.**
  - The navigation count's name is `My risk assessments, {n} needs|need your response`. A zero, a refusal or a failure shows nothing, and analysts make no such read.
  - With others links each holder's list, showing each only above zero. Your own requests gains `With other participants`.
  - The first-use state never shows to a participant (UI-D13).
- **Badges.** The stage, response and proposal families match §1's labels, tones and icons. The icons are named and resolved only by `ParticipationStatusBadge`. `aiCitation` reuses the `UnlinkIcon` the module already imported. No hard-coded colours appear in the lane's diffs.
- **The request stepper.** It has nine steps, and `skipped` reads `Not used` with a 12px `SkipForward` in a future step's frame (X-41). The schema pins the length to the key list.
- **Notifications.** The two new kinds have §12's icons. The destination regex admits only `#your-response` or `#participants` on either assessment route.
- **People search.** The risk register's owners filters send nothing under 2 characters and say `Type at least 2 letters of a name.`. The Server Action refuses a 1-character owners search after trimming.
- **Queues and copy.**
  - `Awaiting Requestor` is gone from the source, replaced by `Awaiting the business` (§14.6).
  - The assign picker's new line is §13 U6's text.
  - The analyst list shows the stage badge only for the two response stages (§14.3).
- **Approved copy and docs.**
  - `approved-copy/17-UI-SPEC.md` is byte-identical to the phase record (`cmp`), and the README row is accurate.
  - CONTEXT.md's two glossary entries and the design direction's six extensions agree with 17-UI-SPEC's X-36 to X-41 text.
- **The Riley persona.** It is dev-only fixture wiring (sign-in button, role-switcher option), as confirmed in 17-02.

## Strapi tests lane (TS)

# Phase 17 code review, lane TS: Strapi tests for the response stage, the contract, AI and seeds

Scope: the 37 lane files, read whole where new (responses, response rounds unit and integration, response decisions, response drafts, response schema, residual reassessment unit and integration, the residual provider test and its wire fixture, risk owner nomination, the Riley persona seed, the guard unit) and by their `8a284be9..0718a9e0` diff where modified, with call chains traced into `response-rounds.ts`, `round-responses.ts`, `released-assessment-read.ts`, `seed-risk-register-workflow.ts`, the csrm-response-item and csrm-risk schemas, the authorization matrix fixture, and Strapi 5.51's unique validator. The before-image fixture was checked mechanically with `node -e` over `git show 8a284be9:` of the specification and the catalogue (results under "Checked and sound"). The three iam- and lms-owned files were checked against decisions 14, 15 and 18 only. No test was run.

## Findings index

| ID | Severity | File | Finding |
|----|----------|------|---------|
| TS-01 | Warning | `apps/backend/tests/exports.integration.test.ts:2556` | The My export's `filters[stage]=released` check passes when the filter returns nothing, and its released row comes only from the previous test changing the shared participant fixture |
| TS-02 | Warning | `apps/backend/tests/response-schema.integration.test.ts:120,122,283` | Database-wide absolute row counts work only because of test order: "legacy" must run before the gated test, and "one row per link table" before any other round is written |
| TS-03 | Warning | `apps/backend/tests/request-notes.integration.test.ts:343-353` | The "participant-shaped caller" is the harness risk owner, who takes no part in this request, so no test shows a real named risk owner refused on request routes (D-26, T-17-27) |
| TS-04 | Info | `apps/backend/tests/response-rounds.integration.test.ts:417-420` | The `responsesDecided` readiness is proven on an item the product never writes (`kind: "control"`, `position: 0`, a proposal with no `schemaVersion` or `key`) |
| TS-05 | Info | `apps/backend/tests/helpers/strapi-http-harness.ts:1828` | `seedParticipantFixtures` stores Jane's `partsAtOpening` as `["requestor"]` even though she owns P1, which the open operation never writes |
| TS-06 | Info | `apps/backend/tests/responses.integration.test.ts:340-385` | SC5 says "at every stage", but the mounted 404 for non-participants on the rounds read and `my_response` is only exercised while a round is open (and for a former owner) |
| TS-07 | Info | `apps/backend/tests/responses.integration.test.ts:172-175` | No concurrency test for T-17-32 (two saves with the same `expectedSavedAt`, a double submit) or for two concurrent opens |
| TS-08 | Info | `apps/backend/tests/response-rounds.integration.test.ts:378-387` | The 20-round limit is only pinned from above: rounds 3 to 20 are written directly, so a refusal that comes too early (round 20 or sooner) would still pass |
| TS-09 | Info | `apps/backend/tests/ai-provider-residual.unit.test.ts:153` | Two of the "no person reaches the provider" entries ("Private Requestor", "Private Owner") are never seeded, so those checks cannot fail |
| TS-10 | Info | `apps/backend/tests/contract-catalogue.integration.test.ts:3602` | Phase 17's widening of `NotificationKind` and `Notification` is removed with Phase 19.1's delta, and no test pins the published enum against `NOTIFICATION_KINDS` |
| TS-11 | Info | `apps/backend/tests/contract-catalogue.integration.test.ts:3248-3250` | The catalogue before-image check looks up an index in the unfiltered array and reads it from the filtered one: a fragile check that would fail when nothing is wrong |
| TS-12 | Info | `apps/backend/tests/responses.integration.test.ts:176`; `apps/backend/tests/assessment-workflow.unit.test.ts:102` | Two comments claim coverage the assertions next to them do not provide |

## Warnings

### TS-01 (Warning): the My export's Stage filter check can pass on an empty result, and its data depends on the previous test
**File:** `apps/backend/tests/exports.integration.test.ts:2556-2559` (and `:2502-2505`)
**Issue:** In "my-risk-assessments: the risk owner's export …", the released-filter step compares `[labels, ...released.items.map(myRiskAssessmentRow)]` with the export's CSV. The list and the export share the filter parser and the participation repository. If `filters[stage]=released` wrongly returned no rows, both sides would be the label row alone and the `deepEqual` would pass. The only other assertion here, at `:2559`, is a negative one: the new participation is absent. Nothing asserts that a released row is present.
The only released participation the risk owner has, `fixture.assessment`, became released because the previous test ("released-assessment: …") changed the memoised `seedParticipantFixtures()` record directly: it closed the round, approved the assessment and approved the request (`:2502-2505`). Two consequences:
- If test 2 runs alone, or before test 1, the released branch compares two empty lists.
- After test 1, the harness fixture no longer matches its documented state ("response round 1 open", `strapi-http-harness.ts:396-409`) for any later caller in the file.

**Fix:** In test 2, seed its own released participation (or assert the state it needs). Add `assert.ok(released.items.some((item) => item.documentId === fixture.assessment), "THE_RELEASED_FILTER_LOST_A_RELEASED_ROW")` and `assert.ok(released.items.length > 0)`. In test 1, release a copy rather than the memoised fixture, or document that the memoised fixture is mutated. The first check to fail would be the new presence assertion when the file runs with `--test-name-pattern my-risk-assessments`.

### TS-02 (Warning): database-wide absolute counts in the response schema test depend on test order
**File:** `apps/backend/tests/response-schema.integration.test.ts:120,122,283`
**Issue:** "legacy: every existing assessment reads with no gate fact and no round" asserts that no assessment row in the whole database has `shared_with_participants_at` set (`:120`) and that the database holds no rounds at all (`:122`). The next test (`:159-193`) creates `ASM-2026-RSGATE` with the gate set. So "legacy" passes only because node:test runs the tests in file order.
Likewise "a round, a response and an item … are stored and linked" asserts `countRows(table) === 1` on nine link tables across the whole database (`:280-284`). That holds only while no earlier test, and no harness seed (`seedAssessmentWorkflowFixtures`, or `seedParticipantFixtures` if a later edit calls it), has written a round, response or item.
If the tests are reordered, a test is inserted earlier, or one is run alone after another, these fail with misleading labels (`LEGACY_ASSESSMENT_GATED`, `LINK_ROW_COUNT_*`).
**Fix:**
- In "legacy", scope the counts to the assessments the test seeds (`fixtures.releaseFacts.*`), or count before and after.
- In the storage test, count the link rows for `created.round`, `created.response` and `created.item` by their ids instead of over the whole table. The rollback test already compares relative counts (`:296,312`).

### TS-03 (Warning): no test shows a real named risk owner refused on request routes (D-26, T-17-27)
**File:** `apps/backend/tests/request-notes.integration.test.ts:343-353`
**Issue:** Phase 17 rewrote this test to use `harness.identities.riskOwner` ("The harness's first-line risk owner (Phase 17, D-68)") in place of a stand-in user. On the request this test seeds, that identity owns no Risk of any shared assessment, so it is just an unrelated Requestor. The test's title, "a participant-shaped caller …", and the T-17-27 mitigation ("risk owners never read request routes (D-26)") both rely on a case nothing exercises.
I looked for that case and found none. No test calls a request route (notes, detail, attachments, lifecycle) as a named owner of a shared assessment's Risk:
- `participant-read`, `assessment-participation` and `responses` never call `/assessment_requests/…` as `riskOwner`.
- The matrix's `riskOwner` caller reads request routes against `seedNotesFixture`, where it owns nothing.

The request routes keep their requestor-scoped rule, so I know of no defect. The point is that a regression which widened request reads to participants would pass this test.
**Fix:** Before the GET/POST/read calls, make the risk owner a real participant of this request: create the request's assessment with `sharedWithParticipantsAt` set and one active Risk whose `riskOwner` is `h.users.riskOwner`. Keep the 404 and persistence assertions. Optionally do the same for `GET /api/v1/assessment_requests/{id}`.

## Info

### TS-04 (Info): readiness proven on an item the product never writes
**File:** `apps/backend/tests/response-rounds.integration.test.ts:417-420`
**Issue:** The v1 release test creates an item directly with `position: 0, kind: "control", proposal: { title, status }`. The schema's `kind` is a free string (`csrm-response-item/schema.json`), so the write succeeds. Real items are `proposed-control`, `proposed-owner` or `comment`, start at position 1, and carry `{ schemaVersion: 1, key, … }` (`response-drafts.unit.test.ts:166-176`). The test pins "any undecided row counts", which the lapse test (`response-decisions.integration.test.ts:557-561`) has to qualify for comments.
**Fix:** Write `kind: "proposed-control"`, `position: 1` and a full v1 proposal, or submit through `my_response` as `response-decisions` does.

### TS-05 (Info): the participant fixture's parts at opening contradict its own owned Risks
**File:** `apps/backend/tests/helpers/strapi-http-harness.ts:1828`
**Issue:** Jane owns P1 (`risk("1", owner.documentId)`), yet her response stores `parts: ["requestor"]` with `ownedRiskIds: [P1]`. The open operation writes `[...participant.parts]`, which is `["requestor", "risk-owner"]` (`response-rounds.ts:531`; proven at `response-rounds.integration.test.ts:169`). The rounds read derives `parts` from `partsAtOpening` (`round-responses.ts:546,644`), so any test of Jane's submitted response on this fixture reads a state production cannot reach.
**Fix:** `parts: ["requestor", "risk-owner"]`.

### TS-06 (Info): SC5's "every stage" only partly mounted for the response routes
**File:** `apps/backend/tests/responses.integration.test.ts:340-385,439,466`
**Issue:** The other Requestor's 404 on `GET …/response_rounds` and `GET/PUT/POST …/my_response` is mounted only while round 1 is open; the matrix rows (`fixtures/authorization-matrix.ts:2004-2022`) use the same open-round fixture. The former-owner 404 is mounted after close. A named owner before the gate, and an unrelated Requestor before the gate, between rounds and after release, are not mounted on these four routes. Both reads go through `findReadableAssessment` (`round-responses.ts:198,669`), whose unit test covers `OWNER_BEFORE_GATE` and `MAYA_SHARED` (`released-assessment-read.unit.test.ts:150-161`), so I know of no defect.
**Fix:** In `responses.integration.test.ts`, add a loop over the four routes for `riskOwner` before `openRound` and for `otherRequestor` after `closeRound` and after release, each expecting 404 with persistence unchanged.

### TS-07 (Info): no concurrency test for compare-and-set, single submission or single open
**File:** `apps/backend/tests/responses.integration.test.ts:172-175`; `apps/backend/tests/response-rounds.integration.test.ts`
**Issue:** T-17-32's mitigation is "serialised under the request then the assessment lock". The tests prove the compare-and-set only one call after another: a stale `expectedSavedAt` after a successful save. Nothing fires two saves with the same token, two submits, or two `POST …/response_rounds` together, so a lock-order regression (two drafts both accepted, items created twice, two round 1s) would pass.
**Fix:** Use a `Promise.all` pair for each case and assert one 200 and one `RESPONSE_CHANGED`, one item set, and one round respectively. `request-assignment`'s race test is the pattern to follow.

### TS-08 (Info): the round limit is pinned only from above
**File:** `apps/backend/tests/response-rounds.integration.test.ts:378-387`
**Issue:** Rounds 3 to 20 are written directly, and the test asserts only that the 21st is refused. A limit applied too early (for example `highest >= RESPONSE_ROUND_MAX - 1`) would refuse round 20 and the test would still pass. The code is correct today (`response-rounds.ts:497`).
**Fix:** Write rounds 3 to 19 directly, open round 20 through the operation and expect 201, then expect the 21st to be refused.

### TS-09 (Info): two of the "no person reaches the provider" checks cannot fail
**File:** `apps/backend/tests/ai-provider-residual.unit.test.ts:153-155`
**Issue:** "Private Requestor" / `private@example.test` and "Private Owner" appear nowhere in `riskRows()`, `itemRows()` or `uatALikeRecords()` as this test feeds them, so the `!prompt.includes(...)` checks for those entries pass by construction. The three seeded people (`PEOPLE`) are real checks.
**Fix:** Seed those two people into the rows (for example as `treatmentOwner` on a control or as the decider), or drop the entries.

### TS-10 (Info): Phase 17's notification contract widening has no contract assertion
**File:** `apps/backend/tests/contract-catalogue.integration.test.ts:3602`
**Issue:** Phase 17 changes `NotificationKind` (adds `response-requested` and `response-submitted`) and `Notification` (its description and `destination`). These are Phase 19.1 keys, so `withoutPhase19_1Specification` removes them whole before the digest. That is why the before-image fixture rightly omits them. No test, however, asserts the published enum against the code's `NOTIFICATION_KINDS`: `notification-kinds.unit.test.ts` pins only the code. The two agree today (7 kinds each).
**Fix:** Add to `notification-kinds.unit.test.ts`: `assert.deepEqual(spec.components.schemas.NotificationKind.enum, [...NOTIFICATION_KINDS])`.

### TS-11 (Info): the catalogue before-image index check is fragile
**File:** `apps/backend/tests/contract-catalogue.integration.test.ts:3248-3250`
**Issue:** `index` is found in the full `catalogue.functionApis`, but `restoredApis` has had Phase 17's nine FunctionApis filtered out. The two arrays share indices only while every modified FunctionApi precedes every new one (the modified ones are at 101 or below, the new ones at 174 to 182 of 204). If a modified FunctionApi ever followed a new one, the check would fail even though the restore was correct. It cannot pass falsely.
**Fix:** Look the restored entry up by id: `restoredApis.find((api) => api.id === entry.functionApiId)`. Separately, assert that its position equals the base's, if position matters.

### TS-12 (Info): two comments claim coverage the assertions do not provide
**File:** `apps/backend/tests/responses.integration.test.ts:176-183`; `apps/backend/tests/assessment-workflow.unit.test.ts:89-103`
**Issue:**
- In `responses.integration.test.ts`, the comment says "an extra key, an eleventh control", but the cases are `EXTRA_BODY_KEY`, `EXTRA_DRAFT_KEY` and `NO_DRAFT`. The eleven-control bound is covered only by the parser unit test (`response-drafts.unit.test.ts:87`).
- In `assessment-workflow.unit.test.ts`, the comment says "My risk assessments … keeps its participant predicate beside any status, so a status can narrow that scope but never widen it". The assertion only checks that `parseMyRiskAssessmentFilters` echoes `status`. The mounted test `assessment-workflow.integration.test.ts:2265-2271` (closed status, empty for Jane) is what proves the scope.

**Fix:** Add the eleventh-control body to the mounted 400 loop, and reword the unit comment to say what is asserted.

## Checked and sound

- **Before-image fixture.** All 23 `specification` entries' `before` deep-equal the value at their pointer in `git show 8a284be9:docs/references/specification.json`. Each `after` is the key directly preceding the pointer in the base's parent object, including the removed `RequestorReleasedAssessmentDetail`. All 8 `catalogue` entries' `before` deep-equal the base FunctionApi of that id.
- **Fixture completeness.** Every pre-existing `paths` and `components.schemas` key Phase 17 changed is in the fixture, except `NotificationKind` and `Notification`. Those are Phase 19.1 keys and `withoutPhase19_1Specification` drops them (see TS-10). Parameters, responses, security schemes and the top-level spec keys are unchanged.
- **Catalogue delta.** Phase 17 adds exactly 6 Functions and 9 FunctionApis, adds grants only (role.security_analyst +5, role.requestor +2), and appends one design note (15 to 16). Existing Functions are unchanged, so `PHASE17_CONTRACT_DELTA` plus the 8 FunctionApi before-images account for the whole catalogue change. `withBeforeImage` and the stripping functions never mutate their input (asserted).
- **iam and lms tests.** `iam-human-selectors.integration.test.ts` changes only inside the owner test: the `selector-protected-owner` block made with `runManualProtection`, the riskOwner-only 409 `OWNER_IS_ASSIGNED_ANALYST` with the risk unchanged, and `treatmentOwner` kept on `protectedId`. That matches decision 14. The new user ("Selector 22") sorts beyond the earlier search test's 20-person cap and is not matched by the later `Selector 00 Service` searches. `lms-transport-identity.unit.test.ts` changes only its two counts: +7 literals, consistent with the 6 + 1 additions to `csrm-assessment.ts` and `risk-proposals.ts` (`response-rounds.ts` is a new router file), and +9 served operations, 132 to 141, which I confirmed from `served-operations.json`. `lms-domain-development-people.integration.test.ts` changes 7 to 8 only (decision 18).
- **Conflict reasons.** The 19 Phase 17 reasons are pinned in order after Phase 19's, with both error schemas' enums and descriptions. `RESPONSES_UNDECIDED` is reserved by the approved record.
- **Response flows.** Compare-and-set, immutability, `RESPONSE_INCOMPLETE` issues, `RESPONSE_NOT_PERMITTED`, foreign and withdrawn Risks as 404, `OWNER_NOT_ELIGIBLE` and `OWNER_IS_ASSIGNED_ANALYST` on save, drafts never disclosed, the former-participant marking, carry-forward, decisions (accept, reject, change with a reason, restore with fingerprint, lapse, batch rollback), and the guard order are each asserted with persistence deep-equal on the refusal paths.
- **Residual reassessment.** The run changes nothing by itself (risk and assessment deep-equal before and after). It supersedes, goes stale, undoes and lapses correctly, refuses the T-17-42 callers (including `OWN_REQUEST`) with nothing queued, the hosted provider escapes the untrusted data, and no seeded person's name, email or id reaches the prompt (G-3).
- **Risk Register seed test.** The released-fixture case renames only the canonical assessment and request. The test's canonical fixture has no Risk, so the seed's `riskNumber` (`unique: true`) does not collide, and cleanup removes exactly what the seed created.
- **Harness.** The `riskOwner` identity (Requestor role, external subject `harness-risk-owner`) is unique: the old `createUserFixture` with the same email in `request-notes` was removed.

## Security-negative tests and e2e lane (TE)

# Phase 17 code review, lane TE: security-negative tests and the Playwright journeys

Scope: the 39 files in the lane list. I read each one's Phase 17 diff and read the new files in full: the Strapi suites (participant read, people search unit and integration, notification readability and events, the authorization matrix fixture, its runner and provenance, the policy unit, the ownership scan, risk-owner rules, request assignment, assessment participation unit and integration, My requests, review-queue buckets) and every Phase 17 change under `apps/csrm/e2e/`. To check what the tests depend on, I traced into the routes (`csrm-assessment.ts`, `response-rounds.ts`), the write order in `openResponseRound` (`response-rounds.ts:465-560`), the save refusal order (`round-responses.ts:355-357`), the people search match (`eligible-person.ts:67`), the participant page's request link (`released-assessment.tsx:512-517`), the Home page's streaming (`app/(app)/app/page.tsx`), quick find's Requestor groups, `playwright.config.ts` (one worker, desktop then mobile, one SQLite database per run) and `phase2-visual.manifest.json`. Nothing was run.

## Findings index
| ID | Severity | File | Finding |
|---|---|---|---|
| TE-01 | Warning | `apps/csrm/e2e/risk-owner-journey.spec.ts:165-169` | "A nominated owner reads nothing before release for response" is checked before Riley is nominated, so in the UI it proves nothing beyond Maya's case |
| TE-02 | Warning | `apps/backend/tests/fixtures/authorization-matrix.ts:1172,1251,1305`; `apps/backend/tests/request-notes.integration.test.ts:343` | No test sends the request, notes or attachments read as an actual participant who is not the Requestor; the seventh caller is only ever an outsider on those rows |
| TE-03 | Info | `apps/csrm/e2e/response-stage.spec.ts:164-212`; `apps/csrm/e2e/helpers/journey-guards.ts:143` | Round 2, Riley after submitting, and a participant's save after closure are never guarded in a journey |
| TE-04 | Info | `apps/csrm/e2e/helpers/response-journey.ts:432-436`; `journey-guards.ts:72-80` | The notification control is clicked straight after `goto('/app')` without the hydration retry the same file uses for Ctrl+K (a likely flake, not observed) |
| TE-05 | Info | `apps/csrm/e2e/helpers/response-journey.ts:253-262` | After the first dismissal, `dismissSuggestions`'s "the dismissal is recorded" check passes on an earlier toast |
| TE-06 | Info | `apps/csrm/e2e/risk-owner-journey.spec.ts:158-160` | `residualOf` reads values once after a reload, the race the helper's own comment warns about; it can store `''` for 17.1's slices |
| TE-07 | Info | `apps/csrm/e2e/helpers/response-journey.ts:44-47` | `toastWith` claims to return "the latest kept toast" but matches every one; a request-collaboration helper with the same name behaves differently |
| TE-08 | Info | `apps/csrm/e2e/helpers/*.ts`, specs | Duplicated helpers will drift apart: `notificationControl` ×3, `escapeRegExp` ×5, persona emails and the direct-Strapi caller ×2, the Strapi health check ×3 |
| TE-09 | Info | `apps/backend/tests/fixtures/authorization-matrix.ts:2024-2045` | The matrix's my_response PUT and submit rows check only the status; their 409s pass for either of two reasons and depend on row order |
| TE-10 | Info | `apps/backend/tests/released-read-ownership-scan.unit.test.ts:33` | The SQL predicate matches only the literal link-table name, so a file naming the link through the exported `PARTICIPATION_SQL_NAMES.requestorLink` passes the scan |
| TE-11 | Info | `apps/csrm/e2e/helpers/journey-guards.ts:127-130`; `apps/backend/tests/participant-read.integration.test.ts:179-180` | "The missing record's 404" is checked on status only; neither test compares the body with a truly missing id |
| TE-12 | Info | `apps/csrm/e2e/response-stage.spec.ts:164-212` | Round 2 stays open with Jane's response awaited for the rest of the run, so later specs (the whole mobile project) see a response Jane still owes |
| TE-13 | Info | `apps/backend/tests/assessment-participation.integration.test.ts:216-225` | A test titled "binds the viewer (C-I2)" never checks that the viewer is bound |

## Success criteria map

"None" means no test in this lane or in the cited proofs covers that half. Proofs outside this lane are named by their test titles as the matrix cites them.

| Criterion or case | API proof | UI proof |
|---|---|---|
| SC1 Requestor as owner of every risk in one step; another owner for one risk | `risk-owner-nomination.integration` (NOMINATION_PROOF); matrix nomination row | `risk-owner-journey` PD17-05, PD17-06 |
| SC1 release for response refused while a risk lacks an owner | `response-stage` SC1 (409 `RELEASE_FOR_RESPONSE_NOT_READY` twice); `response-rounds.integration` (ROUND_OPEN_DENIAL) | `response-stage` SC1 (readiness rows, no Release button) |
| SC1 the assigned analyst can't be named | `response-stage` SC1 (409 `OWNER_IS_ASSIGNED_ANALYST`) | `response-stage` SC1 (picker option `aria-disabled`, Enter does nothing) |
| SC2 participants read once released for response | `participant-read` (detail, risks, controls), matrix participant variants | `risk-owner-journey` PD17-08, PD17-09 |
| SC2 nothing before | `participant-read` OWNER_BEFORE_GATE; `response-rounds.integration:148`; `notification-readability` BEFORE_THE_GATE | **None** in Playwright for a nominated owner (TE-01) |
| SC2 "My risk assessments" marked with the part | `participant-read` My list tests | PD17-09 (`Risk owner · 2 risks`) |
| SC2 responds only on their own risk | `responses.integration:254`; guard at PD17-07 (403 `RESPONSE_NOT_PERMITTED`) | PD17-09 (no `Your response` on Jane's risks) |
| SC2 prints and exports once released | exports PARTICIPANT_EXPORT_PROOF; matrix 409 variant; release tail (200, 409) | release tail (Print/Export shown after release, absent before; report page "isn't available yet") |
| SC3 two controls, owner found by name, submit | `responses.integration` | PD17-11 |
| SC3 accept one, reject one with a reason | `response-decisions.integration` | PD17-14 |
| SC3 search: two characters, no email or service identity, logged | `people-search.unit` and `.integration`; `response-stage` SC1 (400 for one letter, two-key projection) | `response-stage` SC1 picker (`Type at least 2 letters`) |
| SC4 residual reassessment citing controls, accepted per field | `residual-reassessment.integration` | PD17-15 |
| SC5 Maya 404 for the assessment, risks, controls, rounds and responses at every stage | `participant-read` (detail at not-shared, shared, round open and released; risks and controls at not-shared and shared only); matrix (round open); guard at not-shared, released-for-response, with-security-analyst and released | `expectNotFoundForMaya` at the same four stages; **none** in round 2 (TE-03) |
| SC5 told when a response waits or arrives | `notification-events` tracer and submit tests | PD17-08, PD17-12; release tail `markNotificationRead` |
| SC6 the journey's first slice | n/a | `risk-owner-journey.spec.ts` (both widths) |
| N1 Maya reads (before the gate, during a round, between rounds, after release) | as SC5 | as SC5; round 2 none |
| N2 Maya saves or submits | `responses.integration:340`; matrix PUT and submit rows (`other: 404`) | Not offered: covered implicitly by the not-found page |
| N3 a nominated owner before the first release | as SC2 "nothing before" | **None** (TE-01) |
| N4 a former owner reads or responds | `participant-read` FORMER_OWNER (detail, risks, controls); `notification-readability` FORMER_OWNER; `responses.integration:442,469` | **None** |
| N5 a participant who isn't the Requestor reads the request, questionnaire, notes, attachments or jobs | **None for an actual participant** (TE-02): the matrix and `request-notes:343` use a non-participant | **None** in Playwright (the web hides the link, `released-assessment.tsx:517`, but no journey checks it) |
| N6 an owner responds on another owner's risk | `responses.integration:254`; guard PD17-07 | PD17-09 |
| N7 save or submit with no round open, or after submitting | `responses.integration:211-212,288-289`; matrix Jane 409 (status only, TE-09) | `submitResponse` (read-only sentence after submitting); PD17-16 (with-analyst sentence); the reason after closure, none |
| N8 a participant calls an analyst operation | matrix `humanAnalystOnly` (`riskOwner: 403`) on nomination, rounds, decisions and reassessment; risk and control-implementation mutations by `outsider` | None in Playwright (Riley never opens the editor) |
| N9 a non-participant analyst's "my response" | matrix `analyst: 403` (status only); `responses.integration:359`; guard (403 `NOT_A_PARTICIPANT`) | `expectBobHasNoResponse` PD17-07, PD17-12 |
| N10 the service identity responds or searches | matrix SERVICE_IDENTITY_REFUSED rows; `authorization-policy.unit`; `people-search.integration:154` | n/a |
| N11 the service identity on a Phase 17 analyst operation | matrix human-analyst-only rows; policy unit (mis-granted nomination and rounds) | n/a |
| N12 naming the service identity, an inactive user or the assigned analyst | `response-stage` SC1 (assigned analyst); `risk-owner-nomination.integration` (other lane); search exclusion tests | `response-stage` SC1 picker |
| N13 a named owner with the analyst role acts | `risk-owner-rules` (12 acts); `request-assignment` (assign, note mark); `response-decisions:497`; `residual-reassessment:553`; round open and close in `response-rounds.unit` only | None in this lane |
| N14 assigning to a named owner | `request-assignment` ASSIGNEE_NOT_ELIGIBLE; `risk-owner-rules` race | Routed (item 1) |
| N15 release for response by a non-assignee or on an unassigned request | `response-rounds.integration` (ROUND_OPEN_DENIAL) | None in Playwright |
| N16 release for response not ready | `response-stage` SC1 (unowned only); `response-rounds.integration` | `response-stage` SC1 (unowned only) |
| N17 editing during an open round | `response-stage` pause (PATCH 409 `RESPONSE_ROUND_OPEN`); decisions and reassessment tests | `response-stage` pause (paused sentence, no Save, no Release) |
| N18 v1 release with undecided items | `response-rounds.integration` / release readiness (other lane) | None (the release tail decides before releasing) |
| N19 accepting without a library control, or a duplicate | `response-decisions.integration` (other lane) | None in this lane |
| N20, N21 search term and result rules | `people-search.unit` and `.integration` | `response-stage` SC1 |
| N22 a participant's export before release | matrix 409 variant; release tail 409 | release tail |
| N23 a non-participant's export or report | matrix `other: 404`; release tail Maya 404 | `expectNotFoundForMaya` (report route) |
| N24 another person's notifications | matrix notification rows | n/a |
| N25 a notification about a record no longer readable | `notification-readability` Phase 17 test | None |
| N26 no identity or no token | matrix | n/a |

## Warnings

### TE-01 (Warning): The journey proves "Riley reads nothing before release for response" before Riley is nominated
**File:** `apps/csrm/e2e/risk-owner-journey.spec.ts:165-169` (PD17-04), `:180-190` (PD17-05/06), `apps/csrm/e2e/helpers/journey-guards.ts:136-141`
**Issue:** PD17-04 runs at the end of `sliceRaiseAndAssess`. At that point no risk owner is set: `response-stage` SC1 shows the draft leaves every risk at `Missing: Eligible risk owner`. Riley is named only in PD17-06. Riley's 404 and in-shell not-found at PD17-04 therefore come from a stranger, exactly like Maya, yet the guard labels the check "Riley reads nothing before release for response". No step runs between PD17-06 (Riley nominated) and PD17-07 (released). The release tail likewise goes straight from nomination to release (`response-stage.spec.ts:238-248`).

The UI half of negative case N3 ("Not listed; no notification") and SC2's "nothing before" therefore has no Playwright proof. Take a regression in which the participant predicate ignores the gate for owners: Riley's My risk assessments would list the draft, and the participant page would render it. The journey would still pass. The API is proven elsewhere (`participant-read` OWNER_BEFORE_GATE, `response-rounds.integration:148`), so this is a UI-proof gap, not a server bypass.
**Fix:** After PD17-06, before `releaseForResponse`, add a step that does the following:
- run `expectApiRefusals(ctx.api, guarded(ctx), 'not-shared', 'PD17-06b')`;
- have Riley open the participant path and see the not-found page;
- have Riley open `/app/assessments?q={number}` and find nothing;
- confirm Riley's notification panel names nothing of the assessment. Reuse the Maya UI helper, parameterising the banner label.

Move PD17-04's label to "before nomination". The new step fails first on any regression that admits owners before the gate.

### TE-02 (Warning): No test exercises the "participant who is not the Requestor" refusals as an actual participant
**File:** `apps/backend/tests/fixtures/authorization-matrix.ts:1172` (request read on `f.requests.owner`), `:1251` (notes on `f.workflow.requests.submitted`), `:1305` (attachments); `apps/backend/tests/request-notes.integration.test.ts:343-355` ("a participant-shaped caller")
**Issue:** The CONTEXT case N5 is: "A participant who is not the Requestor reads the request, its questionnaire, notes, attachments or generation jobs → the existing refusals: 403 for the request read, 404 for notes and attachments". D-75's seventh caller exists to prove every served route for such a participant.

On every request-family row, though, the matrix issues `riskOwner` against a request where that caller owns no risk and no gate is set, so `riskOwner` behaves as an `outsider` (`authorization-matrix.ts:145`). The fixture that would make them a participant is seeded and has a `request` (`strapi-http-harness.ts:1801`), but `f.participant.request` is never used: grep finds only `.assessment` and `.risks`. `request-notes.integration:343` is titled a "participant-shaped" caller, on a request with no assessment.

So if the widened participant read leaked into a request-side check (for example `whereAssessmentReadable` reused for notes or the request read), every test would stay green. No journey checks this in the UI either. Riley never opens `/app/requests/{id}`, and no journey asserts the participant page's `Request` is plain text for a non-Requestor (`released-assessment.tsx:517`).
**Fix:** Add `variants` on the request read, notes list, attachments list, questionnaire read and generation-job read rows, each pointed at `f.participant.request` (or its questionnaire), expecting `riskOwner: 403` for the request read and `404` for notes and attachments, with `mustNotDisclose` naming `"Participant fixture request"`. In `risk-owner-journey` PD17-09, assert Riley's `Request summary` has no link and `/app/requests/{requestId}` renders the not-found state. The matrix variant fails first on a leak.

## Info

### TE-03 (Info): Round 2, Riley after submitting, and saves after closure are never guarded in a journey
**File:** `apps/csrm/e2e/response-stage.spec.ts:164-212`; `apps/csrm/e2e/helpers/journey-guards.ts:143`
**Issue:**
- The pause test opens round 2 (the carried-forward draft state) with neither Maya nor a non-Requestor participant present, and calls no guard.
- In the journey the only `released-for-response` guard runs at PD17-07, before anyone submits. Nothing re-checks after Riley's submission (PD17-10), when the response rows change state.
- `expectApiRefusals` returns at `:143` for `with-security-analyst` and `released`. Riley's save after closure (409 `RESPONSE_ROUND_NOT_OPEN`, case N7) is therefore never sent from a journey.

The server is proven in `responses.integration:288-289`. The gap is the "at every stage" claim in the journeys' headers.
**Fix:** Call `expectRefusedAtStage(ctx, 'released-for-response', 'PD17-10b')` after PD17-10, with the save probe skipped once Riley has submitted, or asserting `RESPONSE_ALREADY_SUBMITTED`. Give the guard a `with-security-analyst` save probe expecting `[409, 'RESPONSE_ROUND_NOT_OPEN']`. Add Maya (and the API guard) to the pause test once round 2 opens.

### TE-04 (Info): Notification-control clicks race hydration (likely flake, not observed)
**File:** `apps/csrm/e2e/helpers/response-journey.ts:432-436`; `apps/csrm/e2e/helpers/journey-guards.ts:72-80`
**Issue:** Both helpers `goto('/app')`, wait for the server-rendered `Home` heading, then `click()` the header's popover trigger. The same guard file explains, at `:87-94`, that "straight after a navigation the header may not have hydrated yet, so a lost press is pressed again", and wraps Ctrl+K in `toPass`. `notification-centre.spec.ts:56-59` waits for the count boundary to stream in (`template` count 0) before it reads or clicks. A click that lands before hydration does nothing, and `expect(panel).toBeVisible()` then times out after 15 s. Gate run 4 was green, so this is unproven but likely on a slow host.
**Fix:** Wrap the click in the same pattern: `await expect(async () => { if ((await control.getAttribute('aria-expanded')) !== 'true') await control.click(); await expect(control).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 }); }).toPass();`. Alternatively, wait for `control.locator('template')` to have a count of 0 first.

### TE-05 (Info): `dismissSuggestions` re-proves the first dismissal, not each one
**File:** `apps/csrm/e2e/helpers/response-journey.ts:258-261`
**Issue:** `toastWith(bob, 'Suggestion dismissed: ').first()` matches any kept toast with that prefix, so on the second pass and later (PD17-03 dismisses on two cards in a row) it is satisfied by the earlier toast. The `[data-type="error"]` count is read at once, before a failure toast could arrive. The count decrement and PD17-06's readiness are what actually catch a failure. Phase 16's own toast race (ruling, `508d2bfb`) is the same pattern.
**Fix:** Read the button's name before clicking, as `risk-curation.spec.ts:448` now does, and assert the toast that names that suggestion.

### TE-06 (Info): `residualOf` is read once after a reload
**File:** `apps/csrm/e2e/risk-owner-journey.spec.ts:158-160`; `helpers/response-journey.ts:214-233`
**Issue:** The helper file documents that "straight after a reload the form can read empty for a moment", and `expectResidual` waits for that reason. PD17-03 then calls `residualOf` (`inputValue()`, read once) on every Requestor-only card after the same reload, and stores the result in `ctx.records.risks.requestorOnly[].residualRating`. The comment at `:424-429` says the 17.1 slices read that field. A blank read is stored silently.
**Fix:** Wait for a non-empty rating before reading (`await expect(form.getByRole('combobox', { name: 'Residual rating' })).not.toHaveValue('')`), or assert the value read is non-empty.

### TE-07 (Info): `toastWith` says "the latest kept toast" but returns all of them
**File:** `apps/csrm/e2e/helpers/response-journey.ts:44-47`; `helpers/request-collaboration.ts:84-86`
**Issue:** The locator matches every non-removed toast with the text. Two stacked toasts with the same words give a strict-mode violation, which is exactly gate run 3's failure. A second exported `toastWith` with the same name in `request-collaboration.ts` keeps removed toasts. Importing the wrong one changes behaviour without a type error.
**Fix:** Correct the comment, or return `.last()`. Rename one of the two helpers (for example `keptToastWith`).

### TE-08 (Info): Duplicated helpers will drift apart
**File:** `helpers/journey-guards.ts:30,44`, `helpers/response-journey.ts:426`, `notification-centre.spec.ts:37,534`, `accessibility.spec.ts:106`, `performance.spec.ts:169`, `production-hardening.spec.ts:390,600`, `risk-curation.spec.ts:61`, `helpers/strapi-api.ts:17-22`, `response-stage.spec.ts:71`, `navigation-and-home.spec.ts`, `risk-owner-journey.spec.ts:388`
**Issue:**
- `notificationControl` is defined three times, and each copy carries the accessible-name regex.
- `escapeRegExp` is defined five times. `journey-guards.ts` re-exports it, which makes the guard module the source of a regex utility.
- The persona emails and the "dev-identity header only" Strapi caller exist twice (`strapiRequest` and `strapiAs`).
- The Strapi health check exists three times.

When the notification control's name changes (19.1 has already changed it once), the copies will diverge.
**Fix:** Move `notificationControl`, `escapeRegExp` and the health check into one helper module. Have `risk-curation.spec.ts` use `strapiRequest`.

### TE-09 (Info): The matrix's my_response mutation rows check only the status and depend on row order
**File:** `apps/backend/tests/fixtures/authorization-matrix.ts:2024-2045`
**Issue:**
- The PUT row sends the risk owner's `expectedSavedAt` (minute 4) for every caller. Jane's expected 409 is `RESPONSE_ALREADY_SUBMITTED` only because `round-responses.ts:355` checks the submitted status before the stale `savedAt` (`:357`). If those checks swapped, or the submitted check went missing, Jane would still get a 409 (`RESPONSE_CHANGED`), and the row would stay green.
- The PUT row's `riskOwner: 200` mutates the shared participant fixture (`exercisesAllowed: true`).
- The submit row's `riskOwner: 409` is, by its own comment, "empty … or has moved on since minute 4". It passes for either reason, so it shows nothing about which refusal applies.
- The `analyst: 403` rows cannot tell `NOT_A_PARTICIPANT` from a missing grant.

The reasons are proven in `responses.integration`, so this is about what the matrix rows themselves prove.
**Fix:** Let a matrix expectation carry a reason (for example `{ status: 409, reason: 'RESPONSE_ALREADY_SUBMITTED' }`). Failing that, change the comments to say that these rows prove only the status and cite `responses.integration:211-212`.

### TE-10 (Info): The ownership scan misses the requestor link named through its exported constant
**File:** `apps/backend/tests/released-read-ownership-scan.unit.test.ts:33`
**Issue:** `SQL_PREDICATES` matches only the literal `csrm_assessment_requests_requestor_lnk`. `assessment-participation.ts:194` exports `PARTICIPATION_SQL_NAMES.requestorLink`, and `assessment-participation-repository.ts` (inside the scanned directory) already imports `PARTICIPATION_SQL_NAMES`. A new `whereExists` over `${PARTICIPATION_SQL_NAMES.requestorLink.table}` in any scanned file would compare the requestor with the viewer and still pass. That is the exact drift RB-B2 forbids.
**Fix:** Add `/\brequestorLink\b/u` to `SQL_PREDICATES` and keep the two rule modules exempt.

### TE-11 (Info): "The missing record's 404" is checked on status only
**File:** `apps/csrm/e2e/helpers/journey-guards.ts:127-130`; `apps/backend/tests/participant-read.integration.test.ts:179-180`
**Issue:** The guard asserts `404` for Maya's five paths and never compares the body with that of a missing id. A 404 that carried, for example, `details.reason: 'NOT_A_PARTICIPANT'` would reveal that the record exists, and would pass. In `participant-read`, `assertRefused` checks the message, but `MISSING_RECORD` (`:179`) checks only the status, so the "same as missing" equality is never computed.
**Fix:** In the guard, request each path with a fabricated id and `expect(refused.json).toEqual(missing.json)`. In `participant-read`, run `assertRefused`'s body checks on the missing id too.

### TE-12 (Info): The pause test leaves round 2 open for the rest of the run
**File:** `apps/csrm/e2e/response-stage.spec.ts:164-212`
**Issue:** With one worker and one database per run, desktop then mobile (`playwright.config.ts:148-151,193-201`), round 2 of "Pause and carry forward" stays open with Jane's response awaited. Every later spec therefore sees an extra awaited response on Jane's Home "Needs your action", a My risk assessments count, and an analyst queue entry. That includes `risk-register-workflow`, and the whole mobile project: `navigation-and-home`, `requestor-request-workflow` and `request-pick-up`. Phase 17 already had to loosen `navigation-and-home.spec.ts:700-703` to allow `/app/assessments` counts. Nothing fails today. It is a source of order-dependent assertions later.
**Fix:** Close round 2 at the end of the test (`closeRound(bob, 2, true)`), or note in the spec header that it leaves Jane with an open round.

### TE-13 (Info): "The twin … binds the viewer (C-I2)" never checks binding
**File:** `apps/backend/tests/assessment-participation.integration.test.ts:216-225`
**Issue:** The stub's `whereExists` and `where` accept anything. The test proves only that the twin throws on a malformed viewer or column, not that the viewer reaches SQL as a bound parameter.
**Fix:** Build a real knex query and assert `toSQL().bindings` contains the viewer id, and that `toSQL().sql` does not contain the id as a literal. Alternatively, drop "binds the viewer" from the title.

## Checked and sound
- `design-system-conformance.spec.ts`: exactly the two UI-D14 assertions changed (four diff lines). Its SHA-256 is `b38ae9df…`, as the pilot recorded. `helpers/navigation.ts`, `helpers/focus.ts`, `phase2-visual.spec.ts` and `playwright.config.ts` are unchanged, matching the manifest.
- Every path the guards probe exists for its method (`csrm-assessment.ts:77-153`, `response-rounds.ts:20-33`), so Maya's 404s are record-scope refusals, not unmounted routes. Bob's `[403, 'NOT_A_PARTICIPANT']` and Riley's `[403, 'RESPONSE_NOT_PERMITTED']` assert the reason. Riley's refused save is shown to write nothing through `savedAt`.
- `strapi-api.ts` sends only the dev-identity header, so refusals come from record scope, not from a bare token 403. Its path guard and its non-JSON tolerance are correct.
- `notification-events` rollback: the gate update follows `notify` in `openResponseRound` (`response-rounds.ts:542-553`), so "a failure after notify" really fails after notifying. The round-2 W17 test, the close-reads test, the eligible-participant filter and the legacy-release case all assert exact rows.
- `notification-readability`: the Phase 17 oracle applies `participationOf` itself. It shows the former owner's two rows leave both the list and the count, and that Mark all as read never touches a hidden row.
- `participant-read`: the closed key lists, the masking of a Risk being prepared, the withdrawn-Risk 404, legacy and Requestor-only reads, and My list filters with exact totals, including the 400s on unknown filters.
- `assessment-participation`: the SQL twin equals the pure rule on nine cases and four viewers. The link-table names are checked against Strapi metadata.
- `people-search`: the eligible set is exact for `Alpha Search` (inactive, agent and source-service users excluded). `$containsi` makes the `al` check meaningful for the harness's service and inactive users. One log line per handled search, including all four refusal reasons, and none for a policy denial.
- `risk-owner-rules`: twelve analyst acts are refused with persistence deep-equal, the analyst reads remain, and ownership is current. The assign-against-nominate race is run ten times in both orders.
- `request-assignment`: covers the named owner on every assignment action and both note-mark paths, and the `ASSIGNMENT_REQUIRED` refusal after the gate. The unit test now pins the rounds service as the one reader of the assignment policy.
- The matrix's seventh caller is added to every expectation builder and the `outsider` predicate. The human-analyst-only count is 46, and every such row now denies `riskOwner`. The provenance regex for `identities.riskOwner` is tested both ways.
- `risk-curation.spec.ts`'s toast fix names each bulk rejection from its own button, read before the click. The `risk-register-workflow` owner filter change (Bob → Jane) still ends on an authoritative `1 result`.
- The new journeys are desktop-only, not in the mobile `testMatch`, and each opens its actors' contexts at its own viewport with `reducedMotion: 'reduce'`. Records are unique to each run and width, and contexts close in `finally`.
- Quick find's Requestor groups include My risk assessments (`quick-find-domain.ts:74`), so Maya's "No matches" is a real check.
