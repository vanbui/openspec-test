---
phase: 03-hardening
plan: 08
status: complete
completed: 2026-12-17
requirements: [HARD-08]
---

# Plan 03-08 summary: accepted risks, full suites and phase close

**Every finding is fixed, and the accepted-risk records match the code. The full suites give the Phase 1 results.**

The first CSRM run failed 35 tests. The guard from 03-03 refused every upload the web application sent, because Next.js forwards a form without a declared length. `384589310` fixes it, and all suites ran again on that commit.

| Suite, on `384589310` | Result | Phase 1 |
|---|---|---|
| Backend | 9,661 pass, 0 fail, 109 skipped | 9,645 pass, 107 skipped |
| CSRM E2E | 410 pass, 1 fail, 40 skipped | the same |
| LMS E2E, all five parts | 2,234 pass, 1 fail, 493 skipped | the same |

Both failures are intermittent tests recorded before this phase: `request-attachments.spec.ts` line 965 on mobile, and `video-playback.spec.ts` line 42.

- **Accepted risks:** R-08-02, R-08-04, R-08-37 and R-08-44 are rewritten, R-08-22 is narrowed, and R-08-21, R-08-23 and R-08-39 are closed.
- **Review:** `03-REVIEW.md`. One High, one Medium and one Low finding, all fixed.
- **C3 is deferred (D-16).** It needs a green backend suite to compare against, and there was none on the upgraded code when this plan started. There is one now: 9,770 tests in 1 h 50 min. No other workstream has an open phase that touches the harness, the seed bootstrap or a schema.

## Live showcase stack

Images built on Node 24.24.0, and `bootstrap` passed twice: it created the Strapi administrator once. `verify` passed for all four personas after its label fix. Without a session, the edge answered 401 on `/upload/files` and 415 for a form sent to a path that takes no file.

This ran on `8fb543326`, before the upload fix, and no file was uploaded on it. The stack and its data are removed.

## Seen once

`exports-and-imports.spec.ts` line 572 failed a colour-contrast check on mobile in a targeted run. It passed in the full run and in 10 repeats.

## Not checked

AWS, the systemd unit on Amazon Linux, the admin panel in a browser, the live midPoint journey, Windows, and the GitHub workflows.
