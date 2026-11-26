---
phase: 10-role-correct-journeys-and-error-recovery
plan: "03"
status: complete
requirements: ["UIX-08"]
commits: ["55a98901", "c081ac7e"]
---

# 10-03 summary: shared PublicFrame

## What changed

- `components/shell/public-frame.tsx`: skip link, header lockup with "IdamBox LMS", one `main#main-content` (tabIndex -1), compact (420px), form (640px) and reading (72rem) widths on the page gutter. No session or access reads.
- Sign-in (compact; the in-card lockup and eyebrow moved to the frame header), `(public)/layout.tsx` (form, enrol), `exam/layout.tsx` (reading).
- Panel padding is 24px below 640px and 32px above.
- Tests: `public-frame.test.tsx`, `e2e/public-frame.spec.ts` (sign-in, enrol, exam, not-found: one main, one h1, skip link moves focus, axe, no overflow at 375/768/1440).

## Validation

Targeted checks for the whole phase are in `10-VERIFICATION.md`.

## Deviations and gaps

None.
