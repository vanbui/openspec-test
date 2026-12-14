---
phase: 15-fix-what-is-there-gap-closure
status: passed
verified: 2026-11-27
gaps:
  - "QA-07: the rejected-enrolment fixture is blocked. The backend has no rejection action; enrolment lifecycle is Phase 23."
---

# Phase 15 verification: Fix what is there (gap closure)

Part 1 (STU-11, STU-12, TUT-06, TUT-07, ENR-06) is in `15-PROGRESS.md`. Part 2 is in `15-P2-01..05-SUMMARY.md`. This record checks the phase's success criteria against both parts.

## Success criteria

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | A Student types, clicks any navigation link and returns: nothing is lost, and the page said "Saved" before they left | TRUE | P2-02. Autosave after 1 s, at most 5 s while typing. Links, sign-out, router pushes, Back/Forward and reload are held. E2E: autosave without a click; link departure (Keep writing, then Save and leave, with the server's stored text checked); Back held. Unit: 16 editor cases |
| 2 | Two children submitted with one parent email produce two pending enrolments | TRUE | Part 1 (ENR-06, option A), `lms-endpoints-enrolment` |
| 3 | Progress, Mastery and Insights show topic names; no raw ID appears | TRUE | Part 1 (STU-11, TUT-06) |
| 4 | No "UTC" appears on any Student or Tutor page | TRUE | P2-01. One centre formatter (Australia/Sydney); `grep` finds no visible "UTC" in `apps/lms/src` outside the generated client. The announcement E2E runs in a Los Angeles browser zone and shows Sydney time with no "UTC" |
| 5 | Scores read "n out of m" for writing and tests | TRUE | P2-03. Writing (Student and Tutor) and test results; "unavailable" when the rubric or question points can't prove a maximum |
| 6 | The Tutor dashboard's counts equal the queue's To mark and Ready to publish | TRUE | Part 1 (TUT-07) |
| 7 | Refused routes return 404 or 403 | TRUE | P2-04. `refusal-status.spec.ts`: 13 refused or missing routes are document 404s with the uniform message and no other-class content; an HTML `Accept` request is 404; admitted controls are 200. Student on `/marking` is 404 in `tutor-marking.spec.ts`. Refused sections inside admitted pages stay 200 by design (summary, "Deviations and limits") |

## Requirement checks

| Requirement | Verdict | Note |
|---|---|---|
| STU-12 practice explanation | Met | Part 1 |
| STU-15 module order, date-only values, class breadcrumbs, hidden empty descriptions | Met | P2-01 |
| STU-16 a recording that isn't ready says so | Met | P2-04 |
| STU-17 Year 3 copy, one release name per audience | Met | P2-02 (editor), P2-03 (player, results, release names) |
| QA-06 single queue-row link and product icon | Met | P2-04 |
| QA-07 UAT fixture runner | **Partly met** | Five of six states verify through the real services. Rejected enrolment is blocked: no rejection action exists (Phase 23) |

## Targeted validation (Part 2)

**Change set:** `bdd55672` (P2-05), `1bdfc3e5` (P2-01), `56da7ad1` (P2-02), `1d9e4c4c` (P2-03), `fb6dc52e` (P2-04). `apps/backend` changed only in `scripts/lms-uat-fixtures/`, two new tests and a package script. No production backend module, route, policy, grant, content type, specification or JDL changed. CSRM and shared packages are untouched.

| Area | Checks run | Result |
|---|---|---|
| Backend | Build steps of the `test` script; `lms-uat-fixtures` unit and integration | 6/6 |
| LMS static | Typecheck, lint with the semantic-style guard, and the Next build's own type check | Clean (the build check caught one E2E typing error, fixed) |
| LMS unit | `vitest related` and `vitest run` per plan (each summary lists its files) | Green after stale copy assertions were updated |
| LMS E2E, EdBright, desktop and mobile | Per-plan selections and the P2-04 union (17 specs), with reruns | Green apart from the two known cases below |
| LMS E2E, BProton, desktop and mobile | Phase union of 18 specs | 721 passed, 11 failed, 50 skipped. 8 failures were `online-test-player` refusal expectations not yet updated for the P2-04 404 (fixed; the spec then passed 76/76 in both themes). The other 3 are the pre-existing video seek |

**Known failures, not caused by this phase:**
- `video-playback.spec.ts:29` keyboard seek: pre-existing since Phase 11.
- `states.spec.ts:188` failed inside long runs and passed 3/3 alone; it is the single-use refresh-token race its own comment describes.

**Not run in full:**
- the backend suite, and the authorization-matrix and served-operations tests (no route, policy or grant changed);
- CSRM typecheck, unit and E2E, and the CSRM Phase 8 performance spec (nothing CSRM uses changed);
- the whole LMS unit and E2E suites, and the real-backend specs (`student-real-backend`, `milestone-journey`; their assertions were updated but not run);
- the LMS performance spec;
- the PostgreSQL concurrency evidence (no PostgreSQL target on this host).

Skipped E2E cases were not reconciled one by one, and skips are not counted as passes.

## Follow-ups

- **Phase 23:** a rejection action for enrolment leads, then the runner's `rejected-enrolment` scenario.
- **Documentation:** reconcile `docs/guides/lms-voice-guide.md` with centre time (rule 3) and the audience release terms.
- **Measure navigation feel (J6)** against a real backend now that the protected loading boundaries are gone.
