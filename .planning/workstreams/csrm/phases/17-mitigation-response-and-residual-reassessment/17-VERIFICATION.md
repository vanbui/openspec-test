---
phase: 17-mitigation-response-and-residual-reassessment
verified: 2026-11-07T17:32:55Z
status: passed
score: "6/6 roadmap success criteria verified at HEAD 48226c7e; ASSESS-11, ASSESS-12, ASSESS-13, ASSESS-21, ASSESS-22 and ASSESS-23 satisfied for Phase 17's share (the parts the requirements give to Phases 17.1 and 17.2 are deferred by their own text); 127/130 plan truths verified, the 3 backstop truths routed to human checks; 60/60 artifacts and 45/45 key links (38 by verify.key-links, 7 tool false negatives confirmed by hand); 0 gaps; 11 human checks in 17-UAT.md"
behavior_unverified: 0
overrides_applied: 0
deferred:
  - truth: "ASSESS-22 acceptance (1) and (2): named executive approvers read the assessment, the decisions and contest points with their history, and the Awaiting acceptance stage"
    addressed_in: "Phases 17.1 and 17.2"
    evidence: "REQUIREMENTS.md ASSESS-22 (1): 'plus, as Phases 17.1 and 17.2 add them, the decisions and contest points'; ROADMAP Phase 17 'Review, peer approval and risk acceptance follow in Phase 17.1.'"
  - truth: "ASSESS-21 acceptance (4) for reviewers, peer approvers and executive approvers, and ASSESS-23 acceptance (4) for the treatment owner"
    addressed_in: "Phase 17.1"
    evidence: "REQUIREMENTS.md ASSESS-21 (4): 'Phase 17.1 extends the rule to reviewers, peer approvers and executive approvers (ASSESS-14, ASSESS-20)'; ASSESS-23 (4): 'Phase 17.1 reuses it for the treatment owner'"
  - truth: "SC6's later slices of the post-demo journey (final assessment, the owners' decisions, contest, treatment tracking)"
    addressed_in: "Phases 17.1, 17.2 and 20"
    evidence: "ROADMAP SC6 'first slice of the post-demo journey'; risk-owner-journey.spec.ts:446-450 names where Phases 17.1, 17.2 and 20 append their slices"
  - truth: "PostgreSQL ordering and lock order of the response stage (concurrent saves, submits and opens; TS-07, WR-201) and the people search's raw SQL"
    addressed_in: "R-08-37's PostgreSQL acceptance (before any PostgreSQL deployment)"
    evidence: "17-REVIEW-DISPOSITION.md TS-07: 'On SQLite this proves the serialised outcome, not the lock order, which is WR-201's documented limit'; Phase 19.1's pilot ruling deferring BE-02 and BE-08 to R-08-37"
human_verification:
  - test: "Screen reader on the response stage (NVDA with Chrome on Windows at 1440; VoiceOver with Safari on iPhone at 375) (17-UAT test 1)"
    expected: "The round panel, the stage badge and `Your part: …` are announced once; the response form's fields, the person picker's options (with `not eligible` on the assigned analyst), the autosave `Saved at {time}` status and the error summary are announced; the nomination sheet, the release-for-response confirmation, the submit confirmation and the phone response sheet are dialogs with nothing behind them reachable; each Undo toast and decision note is announced once; the participants table reads each name as its row header."
    why_human: "DOM names, axe and focus assertions cannot establish real speech. Backstops: participant-response.test.tsx, analyst-response-stage.test.tsx, analyst-responses.test.tsx (focus return UR-04, UR-05, UR-06, UR-14; row headers UR-13), and axe in every PD17 step that calls expectAccessible at 1440 and 375."
  - test: "Real phones and touch at 375 (17-UAT test 2)"
    expected: "On an iPhone and an Android phone, Jane and Riley open the response sheet from a risk card, pick an owner with the on-screen keyboard, see `Saved at`, submit, and Bob nominates and decides with Undo tappable within 5 seconds; every target is at least 44px (UR-17, UL-08) and nothing scrolls sideways."
    why_human: "Playwright emulates 375 by 812 with a mouse; real touch, the on-screen keyboard and safe areas are not emulated. Backstops: risk-owner-journey.spec.ts and response-stage.spec.ts at 375, the 44px unit tests of UR-17 and UL-08."
  - test: "The premium bar at 375, 768 and 1440, including UI audit F3, the residual proposals view and the printed report (17-UAT test 3)"
    expected: "For Bob, Jane, Riley and Maya, the editor's Participants and Responses sections, the readiness card, the round panel, the participant page in each stage, My risk assessments, Home's awaited figure and the reassessment proposals read as one design system; F3 (the lifecycle stepper `In review` and `Assessment status: In review` beside the `Released for response` badge) is judged against the pilot's ruling; a released assessment's print preview as Riley matches Jane's."
    why_human: "Visual judgement; no Playwright project runs at 768; the UI audit captured no residual proposals (the harness's AI fixture did not answer within 90s) and its captures predate F1, F2, F4, F5 and F6. F3 is a deviation the pilot confirmed (17-17 deviation 7) and the audit sends back to the pilot."
  - test: "A response item with 2,000 characters of evidence at 375, with compact density (17-16 backstop truth; 17-UAT test 4)"
    expected: "The evidence wraps with no horizontal scroll, and compact density collapses the description and evidence behind `Show details`."
    why_human: "Plan 17-16 marks this truth verification: backstop and no browser test seeds 2,000 characters of evidence. Code present: response-items.tsx:248 (`break-words whitespace-pre-wrap`), :256-270 (`Show details` in compact density)."
  - test: "The release-for-response confirmation at 375 with six named participants (17-15 backstop truth; 17-UAT test 5)"
    expected: "The sheet lists six participants and the `Message to participants` field, and Cancel and Release for response stay reachable by keyboard."
    why_human: "Plan 17-15 marks this truth verification: backstop and no test seeds six participants. Code present: release-for-response-card.tsx:221 (participant list with `[overflow-wrap:anywhere]`)."
  - test: "The nomination sheet at 768 by 600 (17-15 backstop truth; 17-UAT test 6)"
    expected: "With many risks, the Selected risks fieldset scrolls inside the sheet and `Set risk owner` stays reachable."
    why_human: "Plan 17-15 marks this truth verification: backstop and no test runs at 768 by 600. Code present: nomination-sheet.tsx:162 (sheet body `overflow-y-auto`), :173 (risk list `max-h-[min(24rem,45dvh)] overflow-y-auto`)."
  - test: "A local Keycloak sign-in as Riley Chen (D-67; 17-UAT test 7)"
    expected: "After a Keycloak volume reset imports idambox-realm.json again, `riley.chen` signs in, resolves to the fixture subject `…e03`, and opens My risk assessments."
    why_human: "Keycloak is never started in this programme. Backstops: risk-owner-persona-seed.integration.test.ts, the realm-import check in 17-gate-static.sh (re-run here, exit 0)."
  - test: "The operator's development database after the next Strapi start (17-UAT test 8)"
    expected: "csrm_assessment_rounds, csrm_round_responses, csrm_response_items and the gate columns exist; Riley is seeded; GET /api/v1/me/access lists the Phase 17 operations for the human personas only; the committed generated types are regenerated when the operator chooses."
    why_human: "The operator's database changes only when the operator restarts Strapi. Backstops: response-schema.integration.test.ts (fresh boot), contract-catalogue.integration.test.ts."
  - test: "The hosted model's residual write-up on a UAT-A re-run (ASSESS-13; 17-UAT test 9)"
    expected: "Reassess residual risk with the hosted provider proposes residual values whose rationale cites the accepted controls in plain words, and the analyst confirms or rejects each unit."
    why_human: "No live model runs in any suite (Phase 12 D-31); the journey uses the fake provider. Backstops: residual-reassessment.integration.test.ts, ai-provider-residual.unit.test.ts with its wire fixture, PD17-15."
  - test: "PostgreSQL acceptance before any PostgreSQL deployment (R-08-37; 17-UAT test 10)"
    expected: "The Phase 17 Strapi files pass on PostgreSQL; the participant SQL predicate, the people search's `ESCAPE '!'` match, the request and assessment locks and the concurrent save, submit and open outcomes behave as on SQLite."
    why_human: "No PostgreSQL run exists (the pg driver is not installed); TS-07 proves only SQLite's serialised outcome."
  - test: "Production schema and contract acceptance (17-UAT test 11)"
    expected: "The deployment accepts the three content types, the private gate pair, the additive operations, the catalogue grants (both copies byte-identical) and the service identity's refusals."
    why_human: "Needs a deployment against the production schema and catalogue. Backstops: the PHASE17_CONTRACT_DELTA digest test, served-operations.json, `cmp` of the catalogue copies (re-run here, identical), the G-6 approval lines and execution amendments."
---

# Phase 17: Mitigation response and residual reassessment: Verification Report

**Phase Goal:** As a Requestor or a nominated risk owner, I want to see the assessment once it is released for response and tell the analyst which controls we have or plan, and as a Security Analyst I want to nominate each risk's owner and have the AI reassess residual risk from the responses, so that the final assessment reflects the business's real mitigations and the people who must accept it have seen it.
**Verified:** 2026-11-07T17:32:55Z (2026-11-08 local)
**Status:** passed (pilot status ruling, 2026-11-08; the verifier wrote human_needed) (0 gaps; eleven checks need a person, a device, a screen reader, a live model, Keycloak, the operator's database, PostgreSQL or a deployment)
**Re-verification:** No. This is the initial verification, at HEAD `48226c7e` against `PHASE_17_BASE=8a284be9` (371 commits, 307 files under `apps/`, `docs/`, `packages/` and `docker/`).

What the recorded suites cover. The web suite at `643fad10` and Playwright at `00058ac9` predate only test and docs commits plus the UI audit's fixes (F1 to F6), which the web suite covers. The Strapi suite at `e201e0c6` predates one backend source change, UL-01's `whereExists(releasedRow)` in `assessment-participation-repository.ts:292`, and two test additions (`participant-read`, `responses`). I re-ran those two files and seven others here (below).

## User Flow Coverage

The goal is a user story (mode: mvp). The outcome clause is "the final assessment reflects the business's real mitigations and the people who must accept it have seen it".

| Step | Expected | Evidence in code | Status |
|---|---|---|---|
| The analyst nominates owners | One owner for every risk in one step, then per risk; never the assigned analyst; history per change | `nominateRiskOwners` (`risk-owner-nomination.ts:196-241`) under the request lock and the editable guard, each pair through `assertNamedOwners`, history `source: { kind: "nomination", batchId }` (`:229`); risk create and update share `assertEligibleRiskOwner` (`risk-workflow.ts:91`) | ✓ VERIFIED |
| The analyst releases for response | Refused while any active risk lacks an eligible owner; opens a numbered round; sets the never-cleared gate | Readiness row `eligibleOwner` (`response-rounds.ts:218`), 409 `RELEASE_FOR_RESPONSE_NOT_READY` (`:499`), gate pair written once (`:561-567`), private in the schema (`csrm-assessment/schema.json:100-109`) | ✓ VERIFIED |
| The participants see it | The Requestor and the owners read the whole assessment from the gate on, nobody before or otherwise | `whereViewerMayReadAssessment` (`assessment-participation.ts:274`), `findReadableAssessment` (`released-assessment-read.ts:270`); the page renders not-found on 404 or refusal (`app/(app)/app/assessments/[documentId]/page.tsx:47-52`) | ✓ VERIFIED |
| They tell the analyst their controls | Controls existing or planned, owners found by name, a proposed owner, on their own risks only | Draft parser (`response-drafts.ts:45, 161-166, 266`), `RESPONSE_NOT_PERMITTED` off `mayRespondOn` (`round-responses.ts:272`; `assessment-participation.ts:97`), people search (`assessment-scope.ts:972`, `eligible-person.ts:87`) | ✓ VERIFIED |
| The analyst decides and reassesses | Accept into a control implementation, reject with a reason; the AI proposes residual values citing controls; per-unit confirm | `decideResponseItems` (`response-decisions.ts:557`); residual adapter (`residual-reassessment.ts:316`) on Phase 16's decisions (`risk-proposal-decisions.ts:63`), stale units refused (`:397`, BR-01) | ✓ VERIFIED |
| People are told | Participants when a response waits, the analyst when one arrives | `notify` `response-requested` (`response-rounds.ts:552`) and `response-submitted` (`round-responses.ts:542`) in the events' transactions | ✓ VERIFIED |
| Real devices, speech, live model, Keycloak, the operator's database, PostgreSQL, production | These hold for the operator | Not provable from code or deterministic tests. See Human Verification Required. | ? HUMAN NEEDED |

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|---|---|---|
| 1 | The analyst nominates the Requestor as owner of every risk in one step, then a different first-line person for one risk; release for response is refused while any risk has no owner, and the assigned analyst cannot be named. | ✓ VERIFIED | **Code:** `PUT /api/v1/risk_assessments/{id}/risk_owners` (`operations.ts:33`, route `csrm-assessment.ts:78-79`) → `nominateRiskOwners`: all-or-nothing batch of up to 200 pairs; 409 `OWNER_NOT_ELIGIBLE` and 409 `OWNER_IS_ASSIGNED_ANALYST` (`risk-owner-nomination.ts:97, 113`); the reinstatement path refuses the analyst too (BA-01). Readiness requires an eligible owner who is not the assigned analyst on every active risk (`response-rounds.ts:218`). **Tests:** `risk-owner-nomination.integration` "one call names Jane owner of every risk … one risk takes another owner, and Undo restores" and "the batch refuses … the assigned analyst" (re-run here, green); `response-stage.spec.ts:79` SC1 (release not offered and refused by the API with no owner; picker lists the analyst as not eligible; API refuses the analyst); `risk-owner-journey.spec.ts` PD17-05 (`mode: 'every'`) and PD17-06. |
| 2 | The Requestor and that risk owner see the whole of UAT-A's assessment after release for response, and nothing before; the owner finds it in "My risk assessments" marked with their part, responds only on their own risk, and, once released, prints and exports it as the Requestor can. | ✓ VERIFIED | **Code:** the participant predicate in SQL and in records (`assessment-participation.ts:261-290`), the gate read from the never-cleared pair; My risk assessments over the participant SQL with part, stage and round (`assessment-participation-repository.ts`); `mayRespondOn` (`assessment-participation.ts:97`). **Tests:** `participant-read.integration` (11 tests, re-run here, green: "participants read the whole assessment from the gate on … and nobody else does", "My risk assessments lists every participation with its part …"); PD17-04 and PD17-06b (nothing before, UI and API), PD17-09 (`Risk owner · 2 risks`, `Your part: Risk owner`, `Your risk`, no response area on Jane's risks), PD17-10b (403 `RESPONSE_NOT_PERMITTED` on Jane's risk); `response-stage.spec.ts:319` "after release Riley prints and exports". |
| 3 | The Requestor adds two mitigating controls to a risk, naming a control owner found by name, and submits; the analyst accepts one and rejects one with a reason. The people search needs two characters, returns no email and no service identity, and logs each search. | ✓ VERIFIED | **Code:** `searchActiveUsers` (`csrm-risk/controllers/csrm-risk.ts:249-265`): closed query, 2 to 100 characters (`assessment-scope.ts:960-985`), `{ documentId, displayName }` only (`:917-919`), agent holders and registered source services excluded before the 20-person limit (`eligible-person.ts:87-102`), one `people.search` line per handled request, searched or refused (`security-event-log.ts:342-356`); the service identity is refused by policy (`csrm-authorization.ts:255, 265, 274`). Decisions through `decideResponseItems` (`response-decisions.ts:557`). **Tests:** `people-search.integration` (5) and `people-search.unit` (9), re-run here, green; `response-decisions.integration` (10), green; PD17-11 (two controls, owners found by `Ja` and `Ri`), PD17-14 (Add to … from the library, Reject with a reason, `From Jane Doe's response, round 1` after reload). |
| 4 | "Reassess residual risk" proposes new residual values citing the accepted controls, and the analyst accepts them per field. | ✓ VERIFIED | **Code:** the residual run on Phase 16's job family (`residual-reassessment.ts`): context of each risk's control implementations under short keys, server-resolved `citedControls` (execution amendment, `8aba5978`), ratings derived by CSRM, scores above inherent dropped; two units per risk decided one at a time through `risk-proposal-decisions.ts` (`OPERATIONS` includes `residual-reassessment`, `:63`); stale units refused 409 `AI_PROPOSAL_STALE` (BR-01). No path releases: the units only change the risk after the analyst confirms. **Tests:** `residual-reassessment.integration` (11), re-run here, green; PD17-15 (`Sources for Residual rating rationale …` lists the planned control, each unit confirmed on its own). |
| 5 | An unrelated Requestor gets the refusal a missing record gets for the assessment, its risks, control implementations and responses, at every stage, in the API and the UI; each participant is told in the app when the response waits or arrives. | ✓ VERIFIED | **Code:** one read predicate for detail, risks, controls, rounds and my_response; refusals are 404 with the missing record's body; the page maps refusal to `notFound()`. Notifications: `response-requested` to the Requestor and current owners (`notification-kinds.ts:121-129`), `response-submitted` to the assigned analyst (`:131-135`). **Tests:** `journey-guards.ts:189-229` `expectApiRefusals` compares each of Maya's five GETs with a fabricated id's body (TE-11), and `expectNotFoundFor` (`:86-128`) checks the page, the report, My list, Home, notifications and quick find, called after every stage change (not shared, released for response before and after submit, with the Security Analyst; released in `response-stage.spec.ts:319`); `responses.integration` "the four response routes answer the missing record's 404 …" and "a failed response-submitted notification write fails the submission …" (re-run here, green); PD17-08 and PD17-12 open the notifications. |
| 6 | Playwright, first slice of the post-demo journey: a Requestor raises a request; the analyst assesses it, nominates a different first-line risk owner for two of its risks and releases it for response; the Requestor and that owner view it and respond; an unrelated Requestor is refused at each step, in the UI and the API. | ✓ VERIFIED | `apps/csrm/e2e/risk-owner-journey.spec.ts` runs PD17-01 to PD17-16 at 1440 by 900 and 375 by 812 (`:411`), with Riley on the two risks Phase 17.1 later uses (`ownerTreat`, `ownerAccept`) and the guards after each stage change. Recorded green in the full Playwright run at `00058ac9` (297 passed, 0 failed, 0 flaky); no product code under `apps/csrm` changed after it except the UI audit's F1 to F6 (styling and a label), covered by the web suite re-run here. |

**Score:** 6/6 truths verified (0 present, behavior-unverified).

### Plan truths

The nineteen plans hold 130 truths, 60 artifacts and 45 key links. `verify.artifacts` passes 59/60. The one miss, `people-search.integration.test.ts` "contains service-agent", is a wording miss: the file tests the service identity's 403 (`:11`, `:154`). `verify.key-links` passes 38/45. The seven misses are tool false negatives, each confirmed by hand:
- 17-01: the pattern is in `csrm-design-direction.md:448`.
- 17-02: the seed spreads `developmentFixtureSubject("riley.chen@idambox.com")` (`seed-assessment-navigation-lifecycle.ts:95, 106`).
- 17-03: `contract-catalogue.integration.test.ts:3089` reads `phase17-contract-before.json`.
- 17-04: `csrm-authorization.ts:255` holds the operation, and the matrix keys it at `authorization-matrix.ts:189`.
- 17-05: `risk-owner-nomination.ts:229` writes `source: { kind: "nomination", batchId }`.
- 17-12 and 17-15: the tool rejected the `notify\(` and `dynamic\(` patterns as regexes. The calls are at `response-rounds.ts:552` and `assessment-editor.tsx:133`.

127 non-backstop truths are verified. I read the code each criterion depends on, re-ran the nine Strapi files and the web suite, and checked the tests the security audit (56/56) and the Nyquist audit (89 automated rows) map. The 17-19 truth "the full gate passes" was met at `508d2bfb` (17-PILOT-RULINGS.md, Batch C). The final gate re-runs after this verification.

### Plan backstop truths (verification: backstop)

| Plan | Truth | Status |
|---|---|---|
| 17-16 | At 375px a response item with 2,000 characters of evidence wraps with no horizontal scroll, and compact density collapses it behind Show details | ⚠️ insufficient_spec → human check 4 (code present, no browser test seeds it) |
| 17-15 | At 375px the release-for-response sheet lists six named participants and the message field, and the actions stay reachable by keyboard | ⚠️ insufficient_spec → human check 5 |
| 17-15 | At 768 by 600px the Selected risks fieldset scrolls inside the sheet and Set risk owner stays reachable | ⚠️ insufficient_spec → human check 6 |

### Project non-negotiables touched by the phase

| Rule | Status | Evidence |
|---|---|---|
| Strapi enforces Role → Function → FunctionAPI and record-level authorisation | ✓ | Every new route carries the CSRM policies (`routes/csrm-assessment.ts:78-85`, `routes/response-rounds.ts`); participation is decided in Strapi from the resolved user; the service identity is refused by policy. |
| Navigation visibility is not authorisation | ✓ | The page, My list and Home read through Strapi; a refused read is the in-shell not-found (`[documentId]/page.tsx:47-52`). |
| A Requestor never reaches another Requestor's records | ✓ | Maya is refused at every stage in the UI and API with the missing record's body (criterion 5). |
| AI output cannot release an assessment | ✓ | Residual units are proposals the analyst confirms one at a time; stale units refused. Item 2: before release, unconfirmed assessment-level AI values are served as null to participants (`a71a8bb1`, `f479e99d`; `assessment-ai-values-after-gate.integration.test.ts`). |
| Semantic tokens; no BProton colour in feature code | ✓ | No hex, `rgb(` or `dangerouslySetInnerHTML` in any web file the phase changed (grep here, empty). `packages/design-tokens/` and `globals.css` unchanged since the base. |
| Strict TypeScript; typed API layer | ✓ | `responses-service.ts` is `server-only` with 8 `client.GET/PUT/POST` calls; actions are `'use server'` with zod schemas; no `fetch(` in any phase web file. `api:check` and `typecheck` clean here. |
| JDL terminology; contract gaps recorded, not invented | ✓ | `phase-17-response-rounds.md:387` and `phase-17-participant-read.md:192` approved by the pilot on 2026-11-06; execution amendments approved 2026-11-07 (`:428`, `:474`) and `b947e3ee`. |
| No new dependency; Keycloak paths only as ruled | ✓ | No manifest, lockfile or workspace change since the base. The only Keycloak-path changes are ruling 2's: one fixture entry (+2 −1) and one realm user (+17). |

## Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `csrm-assessment-round`, `csrm-round-response`, `csrm-response-item` content types; gate pair on `csrm-assessment` | The approved schema (D-01, D-11) | ✓ VERIFIED | Gate pair private; written once in `openResponseRound`, never cleared. |
| `services/assessment-participation.ts`, `assessment-participation-repository.ts` | Pure participation rule and its SQL twin | ✓ VERIFIED | Parts, stages, `mayRespondOn`, `whereViewerMayReadAssessment`; My list, filters, rating summary. |
| `services/risk-owner-nomination.ts` | Batch nomination, one validation for both paths | ✓ VERIFIED | Wired from the controller and `risk-workflow.ts`. |
| `services/response-rounds.ts`, `round-responses.ts`, `response-drafts.ts`, `response-decisions.ts` | Rounds, own response, decisions | ✓ VERIFIED | Readiness, open and close, carry-forward, save and submit with compare-and-set and `roundNumber`, decisions with Undo. |
| `csrm/ai/residual-reassessment/*` | Reassess residual risk | ✓ VERIFIED | Context, wire, adapter, stale rule; providers adapter. |
| People search (`assessment-scope.ts`, `eligible-person.ts`, `security-event-log.ts`) | Least-privilege search with a log line | ✓ VERIFIED | Criterion 3. |
| `apps/csrm/src/features/responses/*` | Editor sections, nomination sheet, round panel, response form, decisions | ✓ VERIFIED | Imported by `assessment-editor.tsx`, `risk-editor.tsx`, `released-assessment.tsx` and the review page. |
| `apps/csrm/app/(app)/app/assessments/**` | Participant page, report, My list | ✓ VERIFIED | Not-found on refusal; print and export once released. |
| `apps/csrm/e2e/risk-owner-journey.spec.ts`, `response-stage.spec.ts`, `helpers/journey-guards.ts` | SC6 journey and negatives | ✓ VERIFIED | Both viewports. |
| `docs/contract-gaps/phase-17-*.md` and the seven amendments | G-6 approved | ✓ VERIFIED | `17-gate-static.sh` checks every approval line (re-run here, exit 0). |

## Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| Controller | `risk-owner-nomination.ts` | `nominateRiskOwnersWorkflow` | ✓ WIRED | `csrm-assessment.ts:64, 517-525` |
| `risk-workflow.ts` | `risk-owner-nomination.ts` | `assertEligibleRiskOwner` on create and update | ✓ WIRED | `:11, :91` |
| `risk-owner-nomination.ts` | `eligible-person.ts` | `isEligiblePerson` | ✓ WIRED | `:97` |
| Every analyst mutation | `assessment-workflow.ts` | `assertAssessmentEditable` (record rules, round open, owner rule) | ✓ WIRED | `:208-236`; `ACTOR_IS_RISK_OWNER` also in request assignment and notes |
| `response-rounds.ts` | `notification-service.ts` | `notify` `response-requested` | ✓ WIRED | `:552` |
| `round-responses.ts` | `notification-service.ts` | `notify` `response-submitted`, then `readNotificationsOnActing` | ✓ WIRED | `:542-555` |
| `round-responses.ts` | `assessment-participation.ts` | `permittedRiskIdsOf` / `mayRespondOn` | ✓ WIRED | `:252, :272` |
| `risk-proposal-decisions.ts` | `residual-reassessment.ts` | `isResidualUnitStale` | ✓ WIRED | `:37` |
| People search controller | `security-event-log.ts` | `recordPeopleSearch` per handled request | ✓ WIRED | `csrm-risk.ts:256, 260` |
| `assessment-editor.tsx` | `nomination-sheet.tsx` | `dynamic()` | ✓ WIRED | `:133` |
| Participant page | `released-assessment-report.ts` | `loadRequestorReleasedAssessment`, `loadParticipantResponse` | ✓ WIRED | `page.tsx:45-53` |

## Data-Flow Trace (Level 4)

| Artifact | Data variable | Source | Produces real data | Status |
|---|---|---|---|---|
| My risk assessments rows | stage, parts, round, awaited | participant SQL over assessments, risks and rounds | Yes | ✓ FLOWING |
| Readiness card | outstanding rows | `readReleaseForResponseReadiness` from the locked records | Yes | ✓ FLOWING |
| Round panel and response form | `myResponse`, `people`, `assignedAnalystId` | `GET …/my_response` (amendment items 1 and 2) | Yes | ✓ FLOWING |
| Responses section | rounds, items, decisions, `previousOwner` | `GET …/response_rounds` and the decisions batch | Yes | ✓ FLOWING |
| Residual proposals | units, `citedControls`, `plannedControlsCounted` | the run's envelope, keys resolved by the server | Yes | ✓ FLOWING |
| People picker | `documentId`, `displayName` | `GET /api/v1/users?search=` | Yes | ✓ FLOWING |

## Behavioral Spot-Checks

Run here at HEAD `48226c7e` with Node 24.22.2. Before the Strapi run, `lsof -nP -iTCP:1337 -iTCP:3000 -sTCP:LISTEN` printed nothing. I started no server, read no `.env` file and ran no full Strapi or Playwright suite. `git status --short` afterwards showed only ` M .planning/workstreams/csrm/.verification-ledger.json`, as before; the generated types were not rewritten.

| Behavior | Command | Result | Status |
|---|---|---|---|
| Strapi: participant read, responses, people search (both), nomination, owner rules, rounds, decisions, residual reassessment | `tsc` and `tsc -p tests/tsconfig.json`, then `node --test --test-concurrency=1 … participant-read.integration responses.integration people-search.integration people-search.unit risk-owner-nomination.integration risk-owner-rules.integration response-rounds.integration response-decisions.integration residual-reassessment.integration` (log: scratchpad `17-verify-strapi.log`) | 80/80 passed, 0 failed, 0 skipped (161.7 s) | ✓ PASS |
| Web full unit suite | `pnpm --dir apps/csrm test` (log: scratchpad `17-verify-web.log`) | 266 files, 7,310/7,310 (36.3 s) | ✓ PASS |
| Contract parity and types | `pnpm --dir apps/csrm api:check && pnpm --dir apps/csrm typecheck` | clean | ✓ PASS |
| The frozen static gate | `bash 17-gate-static.sh` (approval lines, freeze, Keycloak scope, lms and iam scopes, catalogue) | exit 0 | ✓ PASS |
| Catalogue copies | `cmp docs/references/… apps/backend/src/bootstrap/…` | identical | ✓ PASS |
| Strapi full suite (recorded) | at `e201e0c6` | 3,937 tests: 3,901 passed, 0 failed, 36 skipped; the one later source change is covered by `participant-read.integration` above | ℹ recorded |
| Playwright (recorded) | full run at `00058ac9` | 297 passed, 0 failed, 0 flaky, 40 skipped; routes within budget | ℹ recorded |

## Probe Execution

No `scripts/*/tests/probe-*.sh` probe applies to this application feature phase. The phase's static gate (`17-gate-static.sh`) was run above.

## Requirements Coverage

Every plan declares the six IDs. REQUIREMENTS.md maps exactly these six to Phase 17 (traceability line 274), so no requirement is orphaned.

| Requirement | Source plans | Description | Status | Evidence |
|---|---|---|---|---|
| ASSESS-11 | 17-01 to 17-19 | Release the initial risks for a response | ✓ SATISFIED | (1) criterion 2; (2) participants write only their own response, risk mutations stay analyst-only behind the guard, and rounds close and reopen (`response-stage.spec.ts:164`, `response-rounds.integration`); (3) criterion 5. |
| ASSESS-12 | 17-01 to 17-19 | Respond with mitigating controls; the analyst decides | ✓ SATISFIED | (1) existing controls with owner and evidence, planned with owner and due date, a proposed owner with a reason (`response-drafts.ts`); (2) accept, edit-then-add with a reason, reject with a reason; accepted ones become control implementations (criterion 3); (3) `RESPONSE_NOT_PERMITTED` off the participation rule. |
| ASSESS-13 | 17-01 to 17-19 | AI proposes a residual write-up | ✓ SATISFIED | Per risk or for the assessment (whole-assessment run, UR-06, BR-07), per-unit confirm and re-run with supersession (criterion 4). The hosted model's wording is human check 9. |
| ASSESS-21 | 17-01 to 17-19 | Nominate a risk owner for every risk | ✓ SATISFIED (Phase 17's share) | (1) through the people search or one owner for every risk, with history (`nomination` source and `batchId`); (2) readiness refusal with its reason, ineligible owners refused; (3) proposed owner in the response, only an analyst changes it; (4) assigned analyst refused as owner, and owners refused every analyst mutation (`ACTOR_IS_RISK_OWNER`). The 17.1 extension is deferred by the requirement's text. |
| ASSESS-22 | 17-01 to 17-19 | Participants read the whole assessment from the first release for response | ✓ SATISFIED (Phase 17's share) | (1) never-cleared gate, legacy assessments read only by their Requestor (`participant-read.integration` "a legacy assessment (no gate) …"); (2) the stage badge and stage-bound actions (F3 for the pilot); (3) request summary without questionnaire, notes or attachments (PD17-09); (4) criterion 5; (5) My list with part, print and export once released. Executive approvers and the later stages are deferred to 17.1 and 17.2. |
| ASSESS-23 | 17-01 to 17-19 | Least-privilege people search | ✓ SATISFIED | (1) to (3) criterion 3; (4) used for planned-control owners in the response; sponsor selection untouched by the phase (no change since the base). |

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| Every `apps/`, `packages/` and `docs/contract-gaps/` file the phase added or changed (291) | — | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, `PLACEHOLDER`, "not yet implemented", "coming soon" | — | None found. |
| Phase web files | — | `dangerouslySetInnerHTML`, hex or `rgb(` colours, `fetch(` | — | None found. |
| `apps/backend/types/generated/contentTypes.d.ts` | — | Committed types lag the schema | ℹ Info | The pilot's batch A ruling: never staged; the operator regenerates (human check 8). |
| Response stage on SQLite | — | Lock order proven only as SQLite's serialised outcome (TS-07, WR-201) | ℹ Info (deferred) | Human check 10, R-08-37. |
| UI audit F3 | `released-assessment.tsx` (stepper, `Assessment status`) | Two stage readings while released for response | ℹ Info (awaiting the pilot) | 17-17 deviation 7, confirmed by the pilot; the audit sends it back. Human check 3. |

## Items that are not gaps

- **Fixed and dispositioned:** all 94 review findings (58 in code, 27 test-only, 4 documented, 2 left, 3 deferred), the pilot's ten carried items, the four-item execution amendment (`b947e3ee`) and the UI audit's F1, F2, F4, F5 and F6 (`17-REVIEW-DISPOSITION.md`, `open: 0`).
- **Left by design:** BR-06, where the Undo is unavailable after a delete, as D-39 says, and UR-22, the native select pattern. BR-04's remainder is also left: the analyst's Planned acceptance may omit a due date, as the ordinary control-implementation path allows. D-33 binds the participant's draft, not the analyst's decision.
- **Deferred with a route:** BR-10 and WD-11 go to the next change to the response modules (Phase 17.1). TE-08 goes to the next e2e maintenance. None of them has a known defect.
- **Pending the pilot's confirmation:** the 16 decisions under "Decisions pending the pilot's confirmation" in `17-REVIEW-DISPOSITION.md`, and the dated record notes marked as executor decisions (`b35aa72e`).
- **Awaiting the pilot's ruling:** UI audit F3.
- **Carried to the operator:**
  - lms's frozen conformance spec digest (`b38ae9df…`);
  - lms's count pins (settings 114 → 119, served 132 → 139, realm 7 → 8);
  - iam's one owner-test edit;
  - `playwright.config.ts`'s stale lms digest;
  - the served-operations rows.
- **Security and validation:** `17-SECURITY.md` is SECURED with 56/56 threats closed. `17-VALIDATION.md` is validated: 89 automated rows covered, and 3 manual-only rows that become human checks 7, 8 and 9.

## Human Verification Required

These are the eleven checks in `17-UAT.md` (every result `pending`).

1. **Screen reader (NVDA on Windows, VoiceOver on iPhone)** on the round panel, response form, picker, sheets, confirmations, toasts and the participants table.
2. **Real phones and touch at 375** for responding, nominating and deciding with Undo.
3. **The premium bar at 375, 768 and 1440**, including F3, the residual proposals view and the printed report.
4. **2,000 characters of evidence at 375** with compact density (17-16 backstop).
5. **Six participants in the release-for-response confirmation at 375** (17-15 backstop).
6. **The nomination sheet at 768 by 600** (17-15 backstop).
7. **A local Keycloak sign-in as Riley Chen** (D-67).
8. **The operator's development database** after the next Strapi start.
9. **The hosted model's residual write-up** on a UAT-A re-run (ASSESS-13).
10. **PostgreSQL acceptance** (R-08-37).
11. **Production schema and contract acceptance.**

## Gaps Summary

No success criterion, requirement or plan must-have fails at HEAD `48226c7e`. Each criterion has its server code, at least one Strapi test that exercises it, and a browser journey at 1440 and 375 that can fail. The unrelated Requestor's refusal is checked against a fabricated id's body after every stage change, in the API and on six UI surfaces. Nomination, release readiness, the owner rule and the people search share one eligibility rule. The residual reassessment's citations are resolved by the server from the run's own keys, and nothing it proposes changes a risk until the analyst confirms that unit.

I re-ran 80 Strapi tests in nine files at HEAD, including the two files that changed after the recorded full Strapi run and the one source change after it (UL-01). I also re-ran the full web suite (7,310/7,310), `api:check`, `typecheck` and the frozen static gate. The full Strapi and Playwright evidence is the recorded runs. The phase's final gate re-runs every suite next.

The status is `human_needed` because eleven checks cannot be proved from source or deterministic tests:
- real speech;
- real touch;
- the visual bar, with F3's ruling;
- the three backstop truths that no test seeds;
- a Keycloak sign-in;
- the operator's database;
- a live model;
- PostgreSQL;
- production.

---

_Verified: 2026-11-07T17:32:55Z (initial verification)_
_Verifier: Claude (gsd-verifier)_
