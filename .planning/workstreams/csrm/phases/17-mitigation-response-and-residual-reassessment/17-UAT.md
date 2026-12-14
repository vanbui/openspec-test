---
status: testing
phase: 17-mitigation-response-and-residual-reassessment
source: [17-VERIFICATION.md, 17-VALIDATION.md, 17-SECURITY.md, 17-UI-REVIEW.md, 17-REVIEW-DISPOSITION.md]
started: "2026-11-08"
updated: "2026-11-08"
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-15
  gap_snapshot: "testing::scenarios=11"
---

# Phase 17 human verification

Verification found no gap. All six roadmap criteria hold in the code at HEAD `48226c7e`, and ASSESS-11, ASSESS-12, ASSESS-13, ASSESS-21, ASSESS-22 and ASSESS-23 are satisfied for Phase 17's share (`17-VERIFICATION.md`: 6/6, 0 gaps, status `human_needed`). The phase closes UAT-025 and UAT-026.

The status is `human_needed` only because eleven checks need one of these:
- a person or a real device;
- a screen reader;
- a live model or Keycloak;
- the operator's database;
- PostgreSQL;
- a deployment.

No browser walk by a person has been run for this phase, so none is recorded as passed here. The pilot rules on each check: run it, or accept it as a deferred operator follow-up, as for Phases 10 to 19.1.

Each check below names its automated backstop. The phase's final gate runs `risk-owner-journey.spec.ts` and `response-stage.spec.ts` at 1440 and 375, with axe at each PD17 step that calls `expectAccessible` and the negative guards after every stage change. The UI audit's captures are in the session scratchpad's `17D-ui/`, outside the repository. They were taken at `2b7bbb70`, before F1, F2, F4, F5 and F6, and hold no residual proposals view.

## Current Test

[awaiting the pilot's ruling on each check]

## Tests

### 1. Screen reader on the response stage (SC2, SC3)

expected: A person checks each of these with NVDA and Chrome on Windows at 1440, and with VoiceOver and Safari on an iPhone at 375:
- **Bob, as the analyst:**
  - the Participants section's table reads each person's name as its row header;
  - the nomination sheet is a dialog, and its mode, its risks and the person picker are announced, including `not eligible` on the assigned analyst;
  - Apply returns speech to the Participants heading;
  - the release-for-response confirmation and its message field are announced;
  - each Undo toast and each decision note (`Added as …`, `Rejected …`) is announced once.
- **Jane and Riley, as participants:**
  - the stage badge, `Your part: …` and the round panel are announced once;
  - at 375 the response sheet is a dialog, and nothing behind it can be reached;
  - the form's fields, the picker's options, `Saved at {time}`, the error summary and its links, and the submit confirmation are announced.

The whole path works without a mouse.
result: pending
reason: "No screen reader in this environment; DOM names, axe and focus assertions cannot establish real speech. Backstops: `participant-response.test.tsx`, `analyst-response-stage.test.tsx` and `analyst-responses.test.tsx` (focus return UR-04, UR-05, UR-06, UR-14; row headers UR-13; error summary UR-03), and axe in the journeys at 1440 and 375."

### 2. Real phones and touch at 375 (SC2, SC3)

expected: On an iPhone and an Android phone:
- Jane and Riley open a risk's response sheet from its card, choose a control owner with the on-screen keyboard after two letters, see `Saved at {time}`, and submit.
- Bob nominates through the sheet, closes the round, adds one proposal and rejects another with a reason, and taps Undo within 5 seconds.
- Every control is at least 44px (UR-17, UL-08), and nothing scrolls sideways.
result: pending
reason: "Playwright emulates 375 by 812 with a mouse. Real touch, the on-screen keyboard and safe areas are not emulated. Backstops: the 375 runs of both journeys, and the UR-17 and UL-08 unit tests."

### 3. The premium bar at 375, 768 and 1440, including F3, the residual proposals view and the printed report (G-4)

expected: For Bob, Jane, Riley and Maya, these read as one design system:
- the editor's Participants, readiness card and Responses sections;
- the participant page at each stage (released for response, with the Security Analyst, released);
- My risk assessments with its filters and empty states;
- Home's awaited figure;
- the residual reassessment's job line and its proposals with `Sources …` and `Counts these planned controls as in place: …`.

UI audit F3 is judged against the pilot's ruling. While released for response, the participant page shows the lifecycle stepper (`In review`) and `Assessment status: In review` beside the `Released for response` badge. The pilot either accepts the confirmed 17-17 deviation 7, or approves hiding the stepper and that row in the response stages.

A released assessment's print preview as Riley matches Jane's.
result: pending
reason: "Visual judgement. No Playwright project runs at 768. The audit captured no residual proposals, because the harness's AI fixture did not answer within 90s. Its captures predate F1, F2, F4, F5 and F6. F3 needs the pilot. Backstops: the journeys' visible-text assertions, `design-contract.spec.ts`, the F1 to F6 unit tests."

### 4. A response item with 2,000 characters of evidence at 375 (17-16 backstop truth)

expected: Bob opens the Responses section at 375 on a proposal carrying 2,000 characters of evidence:
- the evidence wraps with no horizontal scroll;
- compact density collapses the description and the evidence behind `Show details`.
result: pending
reason: "Plan 17-16 marks this truth verification: backstop, and no browser test seeds the evidence. The code is present: `response-items.tsx:248` (`break-words whitespace-pre-wrap`) and `:256-270` (`Show details`)."

### 5. The release-for-response confirmation at 375 with six participants (17-15 backstop truth)

expected: With six named participants, the confirmation lists all six and the `Message to participants` field, and `Cancel` and `Release for response` stay reachable by Tab.
result: pending
reason: "Plan 17-15 marks this truth verification: backstop, and no test seeds six participants. The code is present: `release-for-response-card.tsx:221`."

### 6. The nomination sheet at 768 by 600 (17-15 backstop truth)

expected: With many risks in `Selected risks` mode, the risk list scrolls inside the sheet, `Set risk owner` stays reachable by keyboard, and no focus ring is clipped.
result: pending
reason: "Plan 17-15 marks this truth verification: backstop, and no test runs at 768 by 600. The code is present: `nomination-sheet.tsx:162` (sheet body `overflow-y-auto`) and `:173` (`max-h-[min(24rem,45dvh)] overflow-y-auto`)."

### 7. A local Keycloak sign-in as Riley Chen (D-67)

expected: The operator follows `docker/README.md`:
1. Reset the Keycloak volume so that `docker/keycloak/import/idambox-realm.json` is imported again.
2. Start Keycloak.
3. Sign in as `riley.chen` with the realm's local password.

The sign-in resolves to the fixture subject `5d0f1c3a-…e03`, and My risk assessments opens.
result: pending
reason: "Keycloak is never started in this programme (POST-DEMO-BRIEF §2). Backstops: `risk-owner-persona-seed.integration.test.ts`, and the realm-order and additions-only checks in `17-gate-static.sh` (re-run by the verifier, exit 0)."

### 8. The operator's development database after the next Strapi start

expected: After the restart:
- `csrm_assessment_rounds`, `csrm_round_responses`, `csrm_response_items` and the assessment's gate columns exist (06.8-01's PRAGMA check);
- Riley is seeded;
- `GET /api/v1/me/access` lists the Phase 17 operations for the human personas and none for the Security Analyst Agent;
- the operator decides when to regenerate the committed Strapi types.
result: pending
reason: "The operator's database changes only when the operator restarts Strapi. Backstops: `response-schema.integration.test.ts` (fresh boot), `contract-catalogue.integration.test.ts`."

### 9. The hosted model's residual write-up on a UAT-A re-run (ASSESS-13)

expected: The operator re-runs `Reassess residual risk` on UAT-A with the hosted provider:
- the proposed residual likelihood and consequence are plausible;
- the rationale cites the accepted controls in plain words;
- a planned control is counted as in place and named.

Bob confirms or rejects each unit on its own.
result: pending
reason: "No live model runs in any suite (Phase 12 D-31). Backstops: `residual-reassessment.integration.test.ts`, `ai-provider-residual.unit.test.ts` with its wire fixture, and PD17-15."

### 10. PostgreSQL acceptance before any PostgreSQL deployment (R-08-37)

expected: The Phase 17 Strapi files pass on PostgreSQL. These behave as on SQLite:
- the participant SQL predicate;
- the people search's raw SQL with `ESCAPE '!'`;
- the request and assessment locks;
- the concurrent save, submit and open outcomes (TS-07).
result: pending
reason: "No PostgreSQL run exists (the pg driver is not installed). TS-07 proves only SQLite's serialised outcome, not the lock order (WR-201)."

### 11. Production schema and contract acceptance

expected: The deployment accepts all of these:
- the three new content types and the private gate pair;
- the additive operations;
- the catalogue grants, with both copies byte-identical;
- the service identity's refusals, for example `CSRM people search is refused to automation identities.`.
result: pending
reason: "Needs a deployment against the production schema and catalogue. Backstops: the `PHASE17_CONTRACT_DELTA` digest test, `served-operations.json`, `cmp` of the catalogue copies, the G-6 approval lines and execution amendments."

## Summary

total: 11
passed: 0
issues: 0
pending: 11
skipped: 0

## Gaps

[none: verification found no gap]

## Deferred Follow-Ups

[none yet: the pilot rules on each check]
