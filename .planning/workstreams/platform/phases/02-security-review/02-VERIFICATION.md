---
phase: 02-security-review
workstream: platform
status: passed
verified: 2026-12-16
open_items:
  - "Check whether the running Demo has a Strapi administrator"
---

# Phase 2 verification

**The goal is met: the operator has one list of code weaknesses and one of dependency weaknesses, with what was not reviewed.** Nothing is fixed yet.

## Success criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every weakness has a CWE, severity, location, exploit and fix | Met: 1 High, 2 Medium, 4 Low | `SECURITY_TASK.md` |
| 2 | Critical, High and Medium findings traced and read twice | Met. There is no Critical code finding | `02-COVERAGE.md`, "Second reading" |
| 3 | Advisories, images, provider and actions recorded with exposure and fix | Met, with gaps named: some images and the provider were not matched to advisories | `docs/security/dependency-audit-platform-phase-02.md`, "Not Verified" |
| 4 | Accepted risks checked | Met | `02-COVERAGE.md`, "Accepted risks" |
| 5 | Coverage says what was read, searched, sampled or left out | Met | `02-COVERAGE.md` |
| 6 | No product code changed | Met | the phase's commits touch only `SECURITY_TASK.md`, `docs/security/` and `.planning/` |

No code review was run, because the phase changed no source file. No test was run.

## For Phase 3, in order

1. The first Strapi administrator on the Demo (High, `demo`).
2. `next` 16.4.5 or later with the `sharp` override raised, then Node 24.24.0.
3. Multipart limits (Medium, `platform` with `demo`).
4. Keycloak 26.8.3, with brute-force protection and a password policy (Medium, `iam`). Keep password reset off until the upgrade.
5. The white-space limit in the Word import, and the `@strapi/*` upgrade, which replaces most overrides.
6. The four Low findings.
7. An audit step in CI, and the accepted-risk rows R-08-02, R-08-04, R-08-37, R-08-39 and R-08-44.
