---
phase: 10-role-correct-journeys-and-error-recovery
plan: "04"
status: complete
requirements: ["UIX-03", "UIX-08"]
commits: ["55a98901", "c081ac7e"]
---

# 10-04 summary: branded not-found and error boundaries

## What changed

- `app/not-found.tsx`: branded root not-found ("Page not found", Go to sign in), HTTP 404, noindex.
- `app/global-error.tsx`: its own html/body with the compiled theme, fonts and styles, no provider dependency, no error text.
- `app/sign-in/error.tsx`, `app/(public)/error.tsx`, `app/exam/[token]/error.tsx` (Try again: answers are autosaved), `app/exam/[token]/loading.tsx`.

## Validation

Targeted checks for the whole phase are in `10-VERIFICATION.md`.

## Deviations and gaps

`global-error` is checked by build, typecheck and code review only: no test triggers a root-layout failure in a production build. Recorded as a gap in `10-VERIFICATION.md`.
