# Phase 12 deferred items

## Deferred Items

- `risk-register-workflow.spec.ts` (mobile project): the pinned header's end-hairline pixel check at 768 px read the row colour at `scrollLeft 7` during the full gate, and passed 2/2 when re-run alone. Timing-sensitive under load; Phase 12 changes nothing in the Risk Register. Stabilise the check (wait for the scroll to settle before sampling) or accept it as flaky with a retry.
  status: resolved
  **Found:** 12-19 gate, 2026-10-07
  **Owner:** Phase 18 (Risk table); the pilot ruled it fixed now
  **Status at the v2.0 close:** closed 2026-10-09 in `ab23681`, without a retry. The cause was data, not load. The full run's mobile pass lists 22 Risks (8 alone), so Tab's focus scroll left the register's header row under the sticky application header, and the sampled point showed that header (rgb(244, 244, 241), rgb(246, 246, 243) in every full run, reproduced at 768x450). The check now waits for the scroll to settle, brings the pinned cells into view below the application header and asserts they are what is shown before reading the colour (`12-19-SUMMARY.md`, "Phase gate addendum (2026-10-09)")

- Tab's focus scroll into a table region taller than the window does not stop at the root's scroll padding as `scrollIntoView` does (Chromium). From 768 to 1279 px a long Risk Register's column-header row therefore lands under the sticky application header: in the 2026-10-09 diagnostic the region's top sat at 39, 4 or -36 px against the header's 64. WCAG 2.4.11 (AA) still holds, since the focused region is never entirely hidden. The project's stricter "starts below the header" helper (`e2e/helpers/focus.ts`) would not pass, but its sweep runs only at 1440 and 375, where no region is focusable. A product fix, such as a scroll margin on overflowing regions, changes every DataTable region, so it is left for a design decision.
  status: acknowledged
  **Found:** flaky-check unit, 2026-10-09
  **Owner:** Phase 18 (Risk table)
  **Status at the v2.0 close:** open

- The development database check, the live UAT-A/B/C re-run on the approved provider, the production schema acceptance check and the premium-bar walkthrough at 375 and 1440 (12-19 summary, "Pending for the operator").
  status: acknowledged
  **Found:** 12-19
  **Owner:** operator and pilot walkthrough
  **Status at the v2.0 close:** partly done: the development database check passed and the premium-bar walk passed after the walk fixes (pilot, 2026-10-08, `12-UAT.md`); the live re-run (operator) and the production schema check (deployment) stay open

- The phone editing layout at 375: the Risk card sits inside another card, leaving a form column of about 229 of 360 px (pilot walk; `12-REVIEW-DISPOSITION.md`).
  status: acknowledged
  **Found:** stage B, 2026-10-08
  **Owner:** Phase 18 (ASSESS-15 criterion 3)
  **Status at the v2.0 close:** open

- The editor's length at 1440: 18,376 px tall with 457 Tab stops (pilot walk; `12-REVIEW-DISPOSITION.md`).
  status: acknowledged
  **Found:** stage B, 2026-10-08
  **Owner:** Phase 18 (ASSESS-15 criterion 3)
  **Status at the v2.0 close:** open

- AI run ownership across more than one Strapi process (WR-01's residual): a worker lease or heartbeat on each run. Until then, a dead process's run stays `running` until the next start while other processes run, and a live run held open past the AI request bound by a database stall can be interrupted by another process's start.
  status: acknowledged
  **Found:** stage B, 2026-10-08
  **Owner:** Phase 21 (R-08-36, persisted job history)
  **Status at the v2.0 close:** open

- The analyst service agent's first edit of an assessment without a reviewer can still record it as `reviewedBy` (predates Phase 12; release stays human-only; observation S20 in `12-REVIEW-DISPOSITION.md`).
  status: acknowledged
  **Found:** stage B, 2026-10-08
  **Owner:** Phase 17.1 (explicit review act) and Phase 22 (role review)
  **Status at the v2.0 close:** open
