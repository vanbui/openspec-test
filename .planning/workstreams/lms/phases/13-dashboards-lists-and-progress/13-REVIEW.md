# Phase 13 code review

Scope: `git diff ca6ac8a2..ebbe78d4 -- apps/lms`. Reviewed for authorization and release, correctness, accessibility and the design contract. **Verdict: clean, with notes.** No change is needed before closing the phase.

## Authorization and release

- Every new read goes through an existing typed service with that service's own gate: `getHomeworkListPage`, `getTestList`, `createAnnouncementService().list`, `getMarkingCounts`, `getClasses`. Each source is also skipped unless the actor holds its route capability (`studentCapabilityEligible` / `hasCapability`). Strapi still decides every read, and no raw `fetch` or facade was added.
- The Next up model carries only titles, links, dates and a status label. The own-submission schema gained `releasedAt`, a timestamp Strapi supplies only after publish. No score, feedback, correction or AI field enters the dashboard (unit test "carries no mark, feedback or correction text").
- To mark leaves out classes whose count read is refused, so an enrolled Tutor's own classes are never shown as a failure, and nothing is counted that Strapi refused.
- The stat tile filter only links to the queue the Tutor already reaches. The queue's `queue=awaiting-marking` request is unchanged.

## Notes (no action needed in this phase)

- **R-01 (low):** an expired session during `getNextUp`'s homework read redirects with `returnTo=/homework` (the service's own redirect), not `/dashboard`. The user is still sent to sign in; the only effect is where they land afterwards. Change it with Phase 14's navigation work if it matters.
- **R-02 (low):** the dashboard streams "To mark" and "Next up" in their own Suspense boundaries, so a Student briefly sees a "Loading marking counts" skeleton that then renders nothing. The capability check could move ahead of the boundary. This is cosmetic, and the existing loading assertions pass.
- **R-03 (info):** the dashboard reads the first 6 classes for announcements and counts, matching the class cards. A Student with more classes sees new announcements only from those six (P13-02 says so).
- **R-04 (info):** progress tables keep their exact UTC timestamps (`2026-11-12 09:00:00.000 UTC`). Local times and plain dates are part of Phase 14's copy pass (UIX-15).

## Design contract

- Semantic tokens only: the guard reports 0 violations, with weights 400/500 and the alias sizes.
- Badge always has text, so status is never colour-only.
- Each list item has one link, with a stretched hit area and a visible focus ring on the card.
- Tables scroll inside named, focusable regions.
