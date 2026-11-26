# LMS whole-application UI review: re-run after Phase 14

**Workstream:** `lms` · **Date:** 2026-11-26 · **Compared with:** `audits/2026-11-25-ui-review/UI-REVIEW.md` (15/24, three High findings).

**Reviewer:** this single-agent session, the same session that implemented Phase 14 (P14-08). That is a limit of this review, so its score is a self-assessment. An independent re-run (`/gsd-ui-review --ws lms` by another reviewer, or the operator's deferred UAT) should confirm it before the milestone audit relies on it.

**Method:**
1. **Automated live pass on the journey fixture, in both themes.** `e2e/inventory-gate.ts` drives every rendered route in `e2e/route-inventory.ts` at 320, 375, 768 and 1440. On each it runs axe with the WCAG 2.2 AA tags, checks for page overflow, checks that targets are at least 24px and form fields at least 44px. The phase's E2E selection adds keyboard, forced-colours, reduced-motion and focus checks.
2. **Screenshot review:** `screenshots-after/` holds the Student dashboard, classes, class, homework detail, PDF material and profile, in both themes at 375, 768 and 1440.
3. **Code audit** of the Phase 10 to 14 changes against the 2026-11-25 findings.

**Not covered live:** the same gaps the 2026-11-25 review listed. These are a real exam token, the AI-suggestion round-trip, live video, and the real backend. The Tutor pages were covered by the fixture specs, not by screenshots.

## Scores

| Pillar | 2026-11-25 | Now | Reason |
|---|---|---|---|
| Copywriting | 2 | 3 | The system terms are gone (Keycloak, "authorization service", "best effort", "Session name", "Saved state", UTC milliseconds), and a test guards them. Dates are in the viewer's local time, and a voice guide exists. Still open: the online-test introduction and exam-link expiry rows are still labelled UTC strings, and some copy reads as system-voiced ("No module description has been provided."). |
| Visuals | 3 | 3 | There is one PageHeader with a serif h1 and a breadcrumb on every detail route, plus one list pattern with type icons and status Badges, and class cards with a single title link. Detail pages are still mostly stacked text, with little visual hierarchy beyond the header. |
| Color | 3 | 4 | Semantic tokens only, and the guard is clean. axe colour contrast passes on every route in both themes at four widths. Forced colours are checked, and status is never shown by colour alone. |
| Typography | 2 | 4 | The four-size, two-weight contract is enforced by lint (UIX-17), and the marking h1 matches the rest of the app (Phase 12). The gate found no typography drift. |
| Spacing | 3 | 3 | The 4/8 rhythm is consistent. Targets are at least 24px everywhere and form fields are 44px, as the gate enforces. The doubled gap under detail-page h1s was fixed in this phase. The "Writing criteria" disclosure card still has uneven inner spacing, and the marking queue's pagination links use their own utility classes rather than the shared link style. |
| Experience design | 2 | 4 | All three High findings are closed: Tutor dead ends (UX-01, Phase 10), bare error and exam-link pages (UX-02, Phase 10), and the marking layout (UX-05, Phase 12). Dashboards show the next action (Phase 13). Below 1024px the drawer gives tablets the full content width, focus lands on the new page's heading after navigation, and the PDF toolbar fits in two rows on a phone with one refresh action. |
| **Overall** | **15/24** | **21/24** | |

## High findings

None open. All three 2026-11-25 High findings (UX-01, UX-02, UX-05) are closed by Phases 10 and 12, and no new High finding was found.

## Open findings (Medium and Low)

| ID | Severity | Finding | Where |
|---|---|---|---|
| RR-01 | Low | Online-test introduction and exam-link "Link valid until" rows are labelled UTC strings | `features/tests/test-schema.ts` `introMetadata`, `features/exam/exam-schema.ts` |
| RR-02 | Low | The breadcrumb's class crumb reads "Class", not the class name | P14-02; needs a class-name read on content pages |
| RR-03 | Low | System-voiced empty copy ("No module description has been provided.", "This material has no PDF available.") | class modules, material page |
| RR-04 | Low | The "Writing criteria" disclosure card has uneven inner spacing on phones | `features/writing/writing-view.tsx` |
| RR-05 | Medium (test) | `video-playback` keyboard seek and `tutor-marking:563` focus-above-bar are intermittent. Both predate this phase (14-REVIEW R-07; 13-VERIFICATION) | E2E stability |

## Comparison with the 2026-11-25 findings

| Finding | Status |
|---|---|
| UX-01, UX-02, UX-08, UX-12 | Closed in Phase 10 and 11 |
| UX-03, UX-04, UX-14 | Closed in Phase 11 |
| UX-05 | Closed in Phase 12 |
| UX-06, UX-07 | Closed in Phase 13 (two narrower readings accepted by the operator) |
| UX-09 | Closed: the drawer below 1024px and breadcrumbs on every detail route (the open test player excepted, by design) |
| UX-10 | Mostly closed: see RR-01 and RR-03 |
| UX-11 | Closed: compact toolbar, page indicator, zoom in a menu below 640px, Page text in a disclosure, one refresh action |
| UX-13 | Closed: single-link class cards and the full-inventory target gate |
| UX-15 | Closed by decision: ADR 0012 (light-only; dark mode is an optional later phase) |
