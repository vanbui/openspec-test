---
phase: 11-design-system-foundation
reviewed: 2026-11-26
scope: 981e27c2^..HEAD, apps/lms/src and packages/eslint-config
status: clean_with_notes
---

# Phase 11 Code Review

Single-session review of every diff in the phase before it was committed, then of the phase as a whole. No blocker or high finding is open.

## Fixed during review

| ID | Severity | Finding | Fix |
|---|---|---|---|
| R-01 | High | Moving `LiveMessage` and the server-safe states into `state-panel.tsx` pulled the account menu's `server-only` auth actions into every page that shows a state, and made `account-menu` and `state-panel` import each other. | Server-safe members moved to `features/shell/states.tsx`; `state-panel.tsx` re-exports them (`8a54df84`). |
| R-02 | Medium | Converting role-bearing paragraphs to Alert-based states would have changed polite announcements to assertive ones (`enrol.spec.ts` asserts the enrolment wait notices are status, not alert). | `announce` prop keeps each state's original role (`8a54df84`). |
| R-03 | Medium | Joining a state's two sentences into one paragraph changed copy and broke exact-text tests. | `detail` prop keeps the second sentence as its own paragraph (`8a54df84`). |
| R-04 | Medium | BProton form controls were 36px at 768px and up, below the 44px in success criterion 3. | `--lms-field-height` floors controls, select items and choice rows at 44px (`c408cde4`). |
| R-05 | Low | The Tutor test preview set `role` through a conditional expression, which a literal grep would miss. | The guard folds the expression; the preview uses `LiveMessage` (`2a99f425`, `8a54df84`). |
| R-06 | Low | `sed` rewrote `e2e/states.spec.ts` from CRLF to LF, so the commit touched every line. | Original endings restored (`fb7914fd`). |

## Notes (accepted, not defects)

- **Native choice inputs.** Practice, the marking rubric and the test and exam player keep native radio and checkbox inputs, on the RadioGroup row contract (11-03 summary). Moving them onto Radix `RadioGroup` would re-plumb answer locking, autosave and the rubric focus target; it belongs with Phase 12 (the workspace) or a dedicated player change, with its own journeys.
- **Guard reach for states.** The state-owner check is role-based (any `role="alert"` or `role="status"` outside the family, Field and the primitives). A plain paragraph that reads like an empty note, with no role, is not detected; this phase converted every such note it found (`c408cde4`). `writing-view.tsx` still styles the homework criteria `<details>` disclosure with `.lms-state-panel`; it is content, not a state.
- **Named exceptions.** `MembershipNotice` (shell banner) and the enrolment confirmation (a success message that takes focus) keep their own roles and are listed in the guard with reasons.
- **Visual deltas, as the contract intends.** Failure, unavailable and empty states now carry their family tone and icon where some were neutral panels; the profile and card label/value lists use the shared `dt` style (muted metadata); progress section retries use the outline button.
