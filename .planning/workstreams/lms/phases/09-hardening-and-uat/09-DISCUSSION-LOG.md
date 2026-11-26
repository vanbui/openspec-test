# Phase 9: Hardening and UAT - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in `09-CONTEXT.md`; this log records the alternatives considered.

**Date:** 2026-11-18
**Phase:** 09-hardening-and-uat
**Method:** Unattended session. Each area was decided by the pilot under the run instructions; no operator questions were asked. The recommended option was taken each time.

| Area | Options considered | Chosen | Why |
|---|---|---|---|
| Journeys (QA-01) | Rely on the existing journey specs / one chained milestone journey on the real backend | Chained milestone journey that reuses the existing actions (P9-01..03) | Criterion 1 is one end-to-end story; the existing specs prove the pieces separately, and two of them skip without special fixtures |
| Axe sweep (QA-02) | Extend each spec / one route inventory with a completeness test | Inventory plus completeness test (P9-04, P9-05) | "Every LMS page" needs a check that cannot silently miss a page |
| Performance (QA-03) | Import from CSRM / extract a package / port into `apps/lms` | Port with its unit tests (P9-06) | No app-to-app import, and no CSRM change for no CSRM gain |
| Security (QA-04) | Audit Phase 9 plans only / consolidate the Phase 1-8 threat models | Consolidated LMS register (P9-07) | The criterion is the LMS threat model, which lives in 111 plan files |
| Deferred Phase 8 warnings | Defer to v2 / fix in Phase 9 | Fix in Phase 9, contract-needing fixes batched or deferred with reasons (P9-08) | Hardening is the phase's purpose; each warning is a defect in shipped work |
| UI review bar | Score only / score plus mandatory fixes | No pillar below 3/4; accessibility and colour-only findings always fixed (P9-09) | The UI review must "pass" (criterion 4) |
| Exit gate | Targeted only / full suites once at the end | Full gate once against the final commit (P9-10) | Milestone close is "Validation scope" item 6 |
| UAT and audit | Audit before UAT / UAT stop, audit after acceptance | UAT script, operator stop, audit on resume (P9-13, P9-14) | UAT acceptance is an operator gate; the audit needs it |
| REA parity | Run / skip | Skip (P9-15) | Optional under D-08, v2 requirement, usage budget |

## Deferred Ideas

- Shared `packages/performance-metrics` (v2).
- REA parity capture (D-08, DEP-02 in v2).
- Phase 8 infos not raised again by the reviews (v2 backlog).
- Live AI provider and the Phase 7 eval's critical gaps (operator decision).
