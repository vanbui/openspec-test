---
phase: 03-hardening
plan: 02
status: complete
completed: 2026-12-16
requirements: [HARD-02]
---

# Plan 03-02 summary: Next.js, sharp and the Node images

**Both web applications run on `next` 16.4.6 with `sharp` 0.35.6. The images and the setup script use Node 24.24.0.**

`next` 16.4.6 changes one answer: a Server Action id that no build knows gets 409, or 400 when the id has the wrong length. Both were 404. No application code read that status. Two CSRM browser tests did, and now send a full-length id and expect 409.

The Dockerfiles' Node version is in the commit that pins the images by digest (03-07).

## Checks

| Check | Result |
|---|---|
| Lint, typecheck and `api:check` | 15 of 15 tasks pass at concurrency 2 |
| Production builds of CSRM and LMS | pass |
| Unit tests: CSRM; LMS; web-auth; strapi-client; math-markdown | 11,144; 2,434; 104; 38; 50 pass |
| LMS sign-in, refusal, submit, frame and enrolment browser specs | 51 pass, 25 skipped |
| CSRM hardening, shell and attachment browser specs | 48 pass, 3 fail |

Two of the three failures were the status change, and pass after the test fix. The third, `request-attachments.spec.ts` at line 965 on mobile, is the intermittent failure phase 1 measured before its cleanup (6 of 60 runs). It failed 1 of 6 repeats here.

Not checked: the Docker image builds on Node 24.24.0 (plan 03-08), and both full browser suites (D-17).
