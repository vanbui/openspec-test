# lms: Phase 20 AI on minors' work and guardian consent (decision 5)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 20). **Decided by the operator on 2026-11-28: option A, existing learners default to "not given"** (see "Operator decision").
**Affected workstreams:** `lms` (owner: consent records, the AI request check, the marking workspace). `csrm` shares the AI provider layer (D-14) but its own AI features are unchanged. The check sits in LMS code in the shared backend, so `csrm` is named under the shared-backend rules. `iam`: no change.
**Roadmap decision:** §9 decision 5 (REPORT.md §7, decision 5), "AI on minors' work and parental consent". Requirement FAM-04; finding LUAT-001; capability K15. Carry-in 7.7 (AI suggestion quality with the configured provider) is noted below.
**Context:** `.planning/workstreams/lms/phases/20-parents-families-and-consent/20-CONTEXT.md`, P20-10 to P20-14. Datamodel and operations: `docs/contract-gaps/lms-phase-20-families-consent.md`, items 2, 9, 10 and 12.

## Gap

"Request AI suggestions" (`POST /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs`) is offered on every submission. No consent is recorded anywhere (LmsLearnerProfile, LmsEnrolment), and the enrolment form carries no consent or privacy notice (LUAT-001).

## Options

| | What | Effect |
|---|---|---|
| **A** | Consent per learner, per kind (AI-assisted marking, media, communication), captured at family enrolment and changeable by a linked Parent or by centre staff. AI requests are refused for a learner without AI consent. | FAM-04 as written; success criterion 4 is testable |
| B | A centre-level privacy notice only; AI stays available for every learner. | FAM-04 and success criterion 4 are not met; would need a requirement change |

## Recommendation: option A, with this default for existing learners

1. **Kinds.** `AI_MARKING`, `MEDIA`, `COMMUNICATION`. Only `AI_MARKING` is enforced in this phase. `MEDIA` and `COMMUNICATION` are recorded and shown, and are enforced by the phases that use them: Phase 21 notifications read `COMMUNICATION`, and recordings and photos read `MEDIA` when they gain a use that needs it.
2. **Default for existing learners: not given.** A learner with no recorded AI consent can't have AI suggestions requested. This fails closed. Tutors lose AI suggestions on existing learners until a guardian or the centre records consent. The development and UAT seeds record consent for the seeded Students, so the existing AI journeys keep working there. The alternative (treat existing learners as consented until a guardian says otherwise) is set out for the operator, and is not recommended because it presumes consent nobody gave.
3. **Who records it.** A linked Parent in the web app (per child, per kind, with a plain-language explanation), the family enrolment form (each child's choices, stored on approval), or centre staff in Strapi admin from a paper form. The current value is one row per learner and kind; every change appends a `CONSENT_RECORDED` event with who, when, via what and the old and new value, so the history is kept.
4. **Enforcement in Strapi, not the page.** The AI request checks consent inside the same transaction that enqueues the job, and refuses with 409 `AI_CONSENT_REQUIRED` (the Tutor is already admitted to the submission, so naming the reason leaks nothing). The job runner checks again before calling the provider and discards the job if consent was withdrawn meanwhile. Drafts already produced stay as advisory text for the Tutor: they never released anything, and deleting a Tutor's working text is not what withdrawal asks for.
5. **What the Tutor sees.** The Tutor submission read gains `aiConsent` (`GIVEN` or `NOT_GIVEN`; additive). With `NOT_GIVEN`, the marking workspace shows "AI suggestions are off for this learner: no guardian consent" in place of the request button. Marking by hand is unchanged.
6. **Adults.** No separate adult self-consent in this phase: centre staff record consent for adult learners. Self-consent for learners aged 18 and over can follow under its own record.
7. **Carry-in 7.7.** Quality of suggestions from a configured provider is not judged here: build and test use the deterministic provider (`ClaudeCodexPrompt.LMS.md`, "Keep the AI provider deterministic"). The operator's own run with a configured provider stays a UAT item.
8. **Carry-in D4 (correctness flags, `phases/09-hardening-and-uat/09-UAT.md`).** DOCX import enrichment sends only `{ order, body }` of authored questions to a provider today. That is Tutor-authored content, not a learner's work, so learner consent doesn't govern it. Recommended: correctness flags never leave the system (keep the current payload), recorded here so it is settled before any real provider is configured. The operator may instead allow them, under its own record.

**Reversibility:** reversible (the check and default can be relaxed later); the consent rows and events are kept.

## Operator decision

Operator decision: option A — vanbui — 2026-11-28 — item 2's default "not given" for existing learners; item 4 as written (drafts already produced stay advisory); item 8 as written (correctness flags never leave the system).
