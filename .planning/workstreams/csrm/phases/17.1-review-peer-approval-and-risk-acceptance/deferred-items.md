# Phase 17.1 deferred items

- **17.1-18 (2026-11-15), resolved by WD-01 (`9a561b84`, 2026-11-15):** `review-domain.ts`'s `notEligibleBecause` compares `viewer?.documentId`, which the analyst page passes empty (`app/(app)/app/review/assessments/[documentId]/page.tsx`, since Phase 16). A named colleague the served `approve-as-peer` act refuses `PEER_APPROVER_NOT_ELIGIBLE` because they are assigned to the request or reviewed it would read the `take part in it as a risk owner or executive approver` reason. Out of 17.1-18's scope (no flow reaches it); the round panel and the peer section already follow the served acts (`bd2ae8d3`).
  - **Resolved:** the analyst page now passes the viewer's IdamBox User documentId as Strapi resolved it (the request read's served `viewer`), or null when no read served it, never `''`; `notEligibleBecause` gives no reason for a viewer it cannot name by id. Code review WD-01 (with WA-01, WL-05, TE-02), commit `9a561b84`.
  status: acknowledged
