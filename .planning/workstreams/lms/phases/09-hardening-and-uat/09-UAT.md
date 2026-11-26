---
status: partial
accepted_by: vanbui
accepted_on: 2026-11-19
acceptance: deferred-run
phase: 09-hardening-and-uat
source: [09-01-SUMMARY.md, 09-02-SUMMARY.md, 09-03-SUMMARY.md, 09-04-SUMMARY.md, 09-05-SUMMARY.md, 09-06-SUMMARY.md, 09-07-SUMMARY.md, 09-08-SUMMARY.md]
started: 2026-11-18
updated: 2026-11-19
audit_acknowledged:
  milestone: v1.0
  at: 2026-11-19
  gap_snapshot: "partial::scenarios=18"
---

# Phase 9 - UAT: IdamBox LMS v1.0 acceptance

This is the one script that covers everything still owed before the LMS v1.0 milestone closes. It holds the v1.0 journeys, the open Phase 7 and Phase 8 tests, and the decisions only the operator can make. Each test lists the automated evidence that already passed. The acceptance is the operator's (an operator gate): record a result for each test and a line for each decision, with your name and the date. The milestone audit (`/gsd-audit-milestone --ws lms`) runs only after that.

## Operator acceptance

Accepted — vanbui — 2026-11-19.

The operator accepts this UAT script so that the LMS v1.0 milestone can close. The 18 tests have **not** been run yet; the operator will run them after the close and report the results here. Each `result:` stays `pending` so the work still owed stays visible to `/gsd-audit-uat` and the milestone audit. Any issue found then becomes a gap-closure plan or an item for the next milestone. Decisions D1 to D8 were not decided by this acceptance (see "Decisions for the operator").

## Current Test

Deferred: the operator will run the tests after the milestone closes.

## Setup

1. In the git-ignored `apps/backend/.env`, set `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_SEED_LMS=true` and `IDAMBOX_SEED_LMS_UAT=true`. Leave every `LMS_AI_*` setting unset, so the deterministic provider is used and nothing leaves the machine.
2. Start Strapi (`pnpm develop` in `apps/backend`) and the LMS app (`pnpm dev` in `apps/lms`, development sign-in). For tests 6.x (exam links) also start Mailpit, as for Phase 8.
3. People: lms.student.one (Student), lms.tutor (Tutor), the development admin for Strapi admin. Seed content is described in `07-UAT.md` ("Setup").

## Tests: the v1.0 journeys

### J1. A Student completes homework and sees a released mark
expected: As lms.student.one, open a writing homework, write and submit. The submission shows no mark or feedback. After J2's publish, the same page shows the Tutor's feedback and score.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: `apps/lms/e2e/milestone-journey.spec.ts` test 1 on real Strapi, 1440 and 375 (09-EVIDENCE § QA-01); the release gate is asserted on Strapi's responses.

### J2. A Tutor marks with AI assistance and publishes
expected: As lms.tutor, open the submission from /marking, request AI suggestions, adopt and edit them, save, then Review and publish. Before publish the Student sees nothing advisory.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: milestone journey test 1; `tutor-real-backend.spec.ts` 4/4.

### J3. A Student takes a test and sees only the released result
expected: Start a test, answer, reload (the answer is kept), submit. No correct answer shows before submit; the result and analysis show after.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: milestone journey test 2.

### J4. One person, two applications, no crossing
expected: A person with CSRM and LMS access signs in to each app separately. Neither app accepts the other's session, and neither API accepts the other's token.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: milestone journey test 3; `scope-isolation.spec.ts` 18/18; the authorization matrices (876/876 after 09-04).

### J5. Every page is accessible in both themes
expected: Spot-check pages with a screen reader or keyboard in EdBright and BProton, at phone and desktop width.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: 09-EVIDENCE § QA-02: the axe sweep of all 27 routes, 352 + 12 per theme, both widths.

### J6. It feels fast
expected: Pages open without waiting at desktop width on a normal laptop.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
evidence: `docs/performance/lms-phase-09-baseline.md`: 11 routes within CSRM's budgets (LCP 140–156 ms on this host).

## Tests carried in from Phase 7 (`07-UAT.md`, deferred by the operator 2026-11-15)

Run them as written in `07-UAT.md`; record results here.

### 7.1 Marking queue and counts (TUT-01)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.2 Manual marking workspace (TUT-02)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.3 Request AI suggestions (TUT-03)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.4 Adopt, undo and save suggestions (TUT-03, TUT-02)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.5 Publish is the only release; reset clears it (TUT-04)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.6 Test preview and insights (TUT-05)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 7.7 Suggestion quality (human judgement)
result: pending — accepted for a deferred run (vanbui, 2026-11-19) (needs a named Tutor reviewer for the 24 corpus records; see decision D3)
### 7.8 Look and feel in both themes (human judgement)
result: pending — accepted for a deferred run (vanbui, 2026-11-19)

## Tests carried in from Phase 8 (`08-UAT.md`, tests 6 to 9)

### 8.6 Exam link: assign, send, sit, and nothing else opens
expected: as in `08-UAT.md`. New in Phase 9: a link sent before the test opens states "Opens: …" in the email; a test with images cannot be sent and the admin sees why.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 8.7 Online test authoring and DOCX import
expected: as in `08-UAT.md`. New in Phase 9: the Delivery select (online or offline paper); an offline test stays saveable after adding or removing a question; option images survive a DOCX with one unreadable image. Please also check B-WR-07: after "Use explanation" or "Reset to imported draft", Ctrl+Z in a math field does not restore other text, and review ticks are not cleared by those buttons alone.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 8.8 Offline exam (OMR) import
expected: as in `08-UAT.md`. New in Phase 9: the exam date defaults to today's local date.
result: pending — accepted for a deferred run (vanbui, 2026-11-19)
### 8.9 LMS off: no admin extensions
result: pending — accepted for a deferred run (vanbui, 2026-11-19)

## Decisions for the operator

Still open after the 2026-11-19 acceptance; none of them was decided by it.

- **D1. `OMML2MML.XSL` licence** (08-08): the Microsoft stylesheet states no licence. Confirm redistribution terms, alongside the SaxonJS notice.
- **D2. Accepted risks the plans recorded** (09-SECURITY): T-03-32 (development realm fixture credentials, development realm only) and T-08-37 (schema-sync rollback drops only a link table). Accept or ask for mitigation.
- **D3. Phase 7 evaluation gaps** (`07-EVAL-REVIEW.md`, 59.76/100): name a Tutor reviewer for the 24 corpus semantic records; the five critical gaps stay deferred while no live provider is chosen.
- **D4. B-WR-09 before any real provider**: DOCX enrichment sends only `{ order, body }` today. Decide whether correctness flags may ever leave the system before configuring a provider.
- **D5. Accessible media alternatives** (open since Phase 7): captions and transcripts for class recordings and homework videos.
- **D6. Exam links and images** (09-05): images cannot be shown through exam links, and the taker cannot be warned before Start without a contract change. Today the send is refused for such tests. Choose: keep it, or approve a v2 contract record for token-scoped images.
- **D7. Handoffs**: to `csrm`, the optional `passwordSetup` field in its regenerated client and info A-IN-05; to `demo`, `${LMS_PUBLIC_URL}/sign-in` in the showcase realm's redirect URIs.

- **D8. CSRM E2E at milestone close** (09-EVIDENCE, "Milestone gate"): 17 CSRM E2E failures (19 when run alone) follow 114 `csrm` commits made after CSRM's last passing gate; Phase 9 changed no CSRM code. Decide whether the LMS milestone may close with CSRM's own gate still pending, or must wait for the `csrm` workstream to run it green.

## Summary

total: 18 tests (6 journeys, 8 from Phase 7, 4 from Phase 8) and 8 decisions
passed: 0
issues: 0
pending: 18 (accepted for a deferred run, 2026-11-19)
skipped: 0

## Gaps

None found by the automated evidence. Any issue the operator records becomes a gap-closure plan.
