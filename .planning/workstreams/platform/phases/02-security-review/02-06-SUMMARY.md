---
phase: 02-security-review
plan: 06
subsystem: security
requirements-completed: []
completed: 2026-12-16
---

# Plan 02-06 summary: dependencies and images

- 168 distinct npm advisories: 7 critical, 61 high, 87 moderate, 13 low. The record is `docs/security/dependency-audit-platform-phase-02.md`.
- The one a signed-out caller can reach today is the `next` denial of service through Server Actions. The critical image flaw in the same package has no path that was found, and none was ruled out.
- The `sharp`, `nodemailer` and `tar` overrides now hold vulnerable versions, so R-08-39 no longer holds.
- Keycloak 26.6.1 has a critical account takeover that the realm's `resetPasswordAllowed: false` blocks.

## Validation

- No test was run: the change is documents only. One throwaway probe, not committed, timed the XML library.
