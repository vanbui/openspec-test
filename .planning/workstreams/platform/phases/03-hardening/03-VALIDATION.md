---
phase: 3
slug: hardening
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-17
---

# Phase 3 - Validation

| Plan | Requirement | Automated check |
|---|---|---|
| 03-01 | HARD-01 | `docker/showcase/tests/edge.container.mjs`, `infra/demo/tests/*.test.mjs`, `iam-demo-bootstrap.unit.test.ts` |
| 03-02 | HARD-02 | the web suites, `docker/tests/images.test.mjs` |
| 03-03 | HARD-03 | `multipart-boundary.unit.test.ts`, `http-hardening.integration.test.ts`, `lms-docx-xml-limits.unit.test.ts`, the CSRM upload browser specs |
| 03-04 | HARD-04 | `database-transaction.unit.test.ts`, `media-library-upload.integration.test.ts`, the full backend suite |
| 03-05 | HARD-05 | the journey, showcase and image script tests |
| 03-06 | HARD-06 | `lms-public-limiter-postgres.integration.test.ts` (needs PostgreSQL) |
| 03-07 | HARD-07 | `scripts/check-audit.test.mjs`, `docker/tests/images.test.mjs` |
| 03-08 | HARD-08 | the full suites on the last code commit |

Manual-only: Keycloak's lockout and password policy (probed live in 03-05), the metadata guard on Amazon Linux, the Demo's deploy, and the first CI run.
