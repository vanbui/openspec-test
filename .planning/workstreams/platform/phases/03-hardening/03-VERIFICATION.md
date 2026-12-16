---
phase: 03-hardening
workstream: platform
status: passed
verified: 2026-12-17
open_items:
  - "Deploy the Demo, and until then check that the running one has a Strapi administrator"
  - "The CI half of HARD-07 is unproven until GitHub runs jobs again (01-CONTEXT D-16)"
---

# Phase 3 verification

**The goal is met in the code. Nothing is deployed, so the running Demo still has the old edge, and CI has not run.**

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every finding ticked or accepted | Met: 7 of 7 fixed | `SECURITY_TASK.md` |
| 2 | The Demo edge refuses registration and SCIM, and gates the `master` realm | Met in a local container | 03-01, `edge.container.mjs` |
| 3 | No critical or high advisory that production code reaches; the rest accepted by name | Met: 0 critical, 23 high accepted by id | 03-07, `scripts/audit-accepted.json` |
| 4 | Uploads refused before they reach the disk; a Word part can't hang the backend | Met for paths that take no file. Routes that take one still parse up to their limit before sign-in (R-08-04) | 03-03, 03-08 |
| 5 | Sign-in, realm import and provisioning on the upgraded Keycloak | Met locally | 03-05, the showcase run in 03-08 |
| 6 | CI pinned with an audit step; risk records match | Met in the files. The workflows have not run | 03-07, 03-08 |
| 7 | Full suites once on the final code commit | Met | below |

| Suite, on `384589310` | Result | Phase 1 |
|---|---|---|
| Backend | 9,661 pass, 0 fail, 109 skipped | 9,645 pass, 107 skipped |
| CSRM E2E | 410 pass, 1 fail, 40 skipped | the same |
| LMS E2E, all five parts | 2,234 pass, 1 fail, 493 skipped | the same |

Both failures are intermittent tests recorded before this phase: `request-attachments.spec.ts` line 965 on mobile, and `video-playback.spec.ts` line 42.
