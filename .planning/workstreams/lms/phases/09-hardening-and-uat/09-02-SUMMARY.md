---
phase: 09-hardening-and-uat
plan: "02"
status: complete
completed: 2026-11-18
commits: [7ce8b013, a0085a3d]
requirements: [QA-02]
---

# 09-02 Summary: route inventory and accessibility sweep

- `apps/lms/e2e/route-inventory.ts` (`LMS_ROUTE_INVENTORY`, `LmsRouteEntry`, `LMS_RUN_MODE_ENV`, `routeOfPage`) and `route-inventory.test.ts`; `apps/lms/vitest.config.ts` now runs `e2e/**/*.test.ts` and still excludes Playwright specs.
- Sweep: journey mode 352/352 and enrol mode 12/12, in edbright and bproton, both widths, nothing skipped. No axe violation was found, so no page changed.
- Deviation from P9-04: no new sweep spec. The covering specs are inventoried and enforced, because each owns its screen's fixture API (`09-EVIDENCE.md` § QA-02).

Checks: `apps/lms` typecheck and lint, the inventory test, the four sweep runs.
