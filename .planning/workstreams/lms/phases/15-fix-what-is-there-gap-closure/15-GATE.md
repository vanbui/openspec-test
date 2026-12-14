# Phase 15 operator gate: decisions 3 and 9

**Date:** 2026-11-26
**Status:** Cleared 2026-11-26. The operator approved record 1 as written and chose option A for record 2.

`ROADMAP.md` lists Phase 15's "Decisions first" as §9 decision 3 (the shared-contract batch) and decision 9 (the enrolment duplicate rule). Both were still Open at the start of this session, and both are operator decisions. Each touches the shared backend, so each also needs an approved `docs/contract-gaps/` record naming `csrm` and `lms` before the change.

The records, with the exact proposed change, options and recommendation, are:

1. `docs/contract-gaps/lms-phase-15-response-shapes.md` (decision 3, Phase 15 part only): knowledge-point names in `progress/mastery` and `kp_cohort`, the explanation in the practice attempt response, and split marking counts (`toMark`, `readyToPublish`). All additive; no content-type change.
2. `docs/contract-gaps/lms-phase-15-enrolment-duplicate-rule.md` (decision 9): recommends option A, learner name + contact email per campus, as a service change only, moving to name + date of birth when Phase 20 adds date of birth.

## What the operator needs to do

- Record approval (or amendments) in the "Operator decision" section of record 1.
- Record the chosen option (A, B or C) in the "Operator decision" section of record 2. Option B needs a content-type change and a further contract-gap approval.
- Mark decisions 3 and 9 in `ROADMAP.md` ("Operator decisions to settle first").
- Optionally approve the v2.0 roadmap itself (`STATE.md`, "Operator Next Steps").

Then resume with `/gsd-discuss-phase 15 --ws lms`.

## Not blocked, but held

The `apps/lms`-only parts of Phase 15 (STU-10 autosave, STU-13 local time, STU-14 "n out of m", STU-15, STU-16, STU-17, QA-06, QA-07) do not depend on either decision. They are held so that the phase is discussed, specified (UI-SPEC) and planned once, with the backend shapes known, rather than split across two contexts.
