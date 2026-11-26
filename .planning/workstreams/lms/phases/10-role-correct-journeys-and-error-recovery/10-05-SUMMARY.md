---
phase: 10-role-correct-journeys-and-error-recovery
plan: "05"
status: complete
requirements: ["UIX-03"]
commits: ["c081ac7e"]
---

# 10-05 summary: exam link states under the uniform-refusal contract

## What changed

- `features/exam/exam-link-state.tsx` and `examLinkStates`: "This test link is not valid" (malformed token or extra query input, decided in the server page before any request) and "This test link can't be used" (every well-formed unusable link, listing the possible causes and the next step, with no Retry and an optional sign-in link, P10-16).
- In the visit: submission still ends at "Test submitted"; a closed attempt says "This test is closed to changes".
- `e2e/exam-link.spec.ts` updated: the malformed link makes no request; unknown, expired and submitted links share the neutral state; the exam flow still has no signed-in navigation (in-page skip links are allowed, and terminal states allow only `/sign-in`).

## Validation

Targeted checks for the whole phase are in `10-VERIFICATION.md`.

## Deviations and gaps

Token shape is validated in the server page, not in a client gate (`10-PLAN-CHECK.md`, revision 1). A link that expires during the visit still shows the existing "no longer valid" player message, because the session response carries no reason.
