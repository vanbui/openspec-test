---
phase: "09"
slug: "hardening-and-uat"
workstream: lms
status: complete
audited: "2026-11-18"
baseline: 05-UI-SPEC.md (approved 2026-11-09), 05-UI-REVIEW.md (2026-11-12), ADR 0009, docs/design/csrm-design-direction.md
overall_score: 20
max_score: 24
scores:
  copywriting: 3
  visuals: 3
  color: 3
  typography: 3
  spacing: 4
  experience_design: 4
blockers: 0
warnings: 0
---

# Phase 9 - UI Review (v1.0)

**Audited:** 2026-11-18, single-agent session (`/gsd-ui-review 9 --ws lms`, P9-09).
**Screenshots:** 704 final-state captures (352 per theme, desktop 1440 and mobile 375) from the journey-mode sweep re-run with screenshots on (scratch config under the git-ignored `apps/lms/.tmp/capture/`). A sample was reviewed by eye in both themes: dashboard reflow and preference cells, the Tutor marking workspace, and the online-test player. Every capture's page also passed axe in the same run.
**Pass bar (P9-09):** no pillar below 3 of 4; every WCAG 2.2 AA, colour-only or reduced-motion finding fixed.

## Phase 5 findings: where they stand

| Phase 5 finding (05-UI-REVIEW) | Pillar | Now |
|---|---|---|
| No brand lockup on sign-in; no BProton logo in the shell | Visuals | Fixed earlier: `BrandLockup` renders on sign-in and in the shell, with the BProton mark in that theme (seen in both themes' captures) |
| dt/dd look the same | Visuals, Typography | Fixed earlier: metadata lists use `lms-metadata` |
| Confirmed-Tutor empty copy missing | Copywriting, Experience | **Fixed in 09-07:** a Tutor with no classes sees "No assigned classes yet"; others keep the enrolment copy (`classesAudience`, unit test) |
| Route loading shows nav skeleton rows in the content area | Experience | **Fixed in 09-07:** content placeholders (`Skeleton`) inside `main` |
| One destructive tone for every alert | Color, Experience | **Fixed in 09-07:** `Alert` has `tone`; rate-limited waits and the access refusal use the warning tone, load failures keep the error tone (unit test; axe clean in both themes) |
| Sign-in pending icon is a text glyph | Experience | **Fixed in 09-07:** Lucide `ExternalLink`, `aria-hidden` |
| Dashboard intro and "View profile" touch | Spacing | **Fixed in 09-07:** `grid gap-2` header |
| BProton lockup geometry | Spacing | Fixed earlier with the lockup |
| Class-detail failure copy names "classes" | Copywriting | Open, low: kept as a v2 polish item (the copy is accurate enough to recover with) |
| Unstyled status paragraphs on sign-in | Color | Open, low: v2 polish |

## New findings in this review

- **Fixed:** the test page rendered a plain "Return to assigned tests" link under the player as well as the player's own exit button. The link bypassed the player's save-before-leave guard, and the action appeared twice. The link now renders only inside the intro's pre-start and terminal views (`test-intro.tsx`).
- **Not changed:** the timer uses a monospaced face in both themes. That is deliberate, so the digits don't jitter while counting down.

## Pillar scores

| Pillar | Score | Reason |
|---|---|---|
| Copywriting | 3 | Audience-specific empty states now exist. Two low-severity copy items remain (above) |
| Visuals | 3 | Both themes carry their lockup; cards, controls and hierarchy are consistent in the captures. Up from 2 |
| Color | 3 | Recoverable states no longer look like hard failures; status and marks carry text labels (for example "Answered · Current"), never colour alone. One low item remains |
| Typography | 3 | Clear heading scale in both themes; metadata labels are distinct |
| Spacing | 4 | Consistent rhythm at 375 and 1440 in the captures; the Phase 5 spacing findings are closed |
| Experience design | 4 | Loading, empty, error, refusal and rate-limit states are deliberate and distinct; the player's exit is single and guarded. Up from 2 |

Accessibility: the journey-mode sweep after these fixes is 352 passed in each theme (axe WCAG 2.2 AA at both widths, reflow and preference cells included), and the enrol sweep is unchanged (no enrolment code touched).

## Not covered

- The Strapi admin extensions (authoring, offline import, assignments) were not captured. B-WR-07 (MathInput) is verified by build and code review only; its live check joins the operator's open Phase 8 UAT test 7 (DOCX authoring), which uses that editor.
