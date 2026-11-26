---
phase: 12-marking-workspace-redesign
reviewed: 2026-11-26
scope: add5bc98^..acb22af4, apps/lms
status: clean_with_notes
---

# Phase 12 Code Review

Single-session review of every 12-0N diff before it was committed (12-03 and 12-04 fixes are listed in their summaries), then of the phase as a whole. No blocker or high finding is open.

Checked as a whole: one form, one essay panel, one `FeedbackControls` owner, one poller and one action bar in every layout; the coordinator keeps every effect, ref, epoch and in-flight guard, and the layout component owns only geometry and tab selection; `openPublishReview` rechecks the blocking reason against the current state and in-flight flag before opening review, and `mutate()` keeps its own recheck; access loss clears protected content from every mounted panel rather than hiding it; no new dependency, no raw fetch, no backend or contract change, semantic tokens only.

## Fixed during review

| ID | Severity | Finding | Fix |
|---|---|---|---|
| R-01 | Medium | In masked recovery the bar kept "Save before closing or reloading." while Save was unavailable, telling a Tutor who has lost access to do something they cannot. | Masked recovery reads "Unsaved changes. Copy them before closing or reloading." (`acb22af4`, P12-21); unit and browser assertions added. |
| R-02 | Medium | The bar read "Publishing is not available to you." until the capability read returned (handoff item 1). | "Checking publishing access…" while pending; still blocked (`a6b4e5b0`, P12-20). |
| R-03 | Low | At 1440 the sticky essay slid 8px under the topbar at the end of the document: a sticky item cannot leave its grid's content box. | Essay max-height also leaves room for the page block (`a6b4e5b0`); SC2 browser check. |
| R-04 | Low | `.lms-marking-columns` padded by the bar height although the bar follows it in flow, leaving blank space on phones (handoff item 3). | Padding removed (`a6b4e5b0`). |

## Notes (not changed)

| ID | Severity | Note |
|---|---|---|
| N-01 | Low | `StatusIcon` in `marking-header.tsx` picks its icon by matching the status copy. It is decorative (`aria-hidden`), so a copy change can only pick the wrong icon, never wrong text. A status kind from `workspaceStatus` would remove the coupling; left for a later change. |
| N-02 | Low | The bar's `section` has `tabIndex={0}` at every height, which adds one tab stop. It is needed when the bar becomes its own scroll area at short heights (`height < 480px`); limiting it to that case would need a height listener. Kept. |
| N-03 | Info | The first viewport capture shows "Checking publishing access…" because it is taken as soon as the heading appears; the reason settles once the controls read returns. |
