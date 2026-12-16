---
phase: 03-hardening
status: resolved
reviewed: 2026-12-17
scope: production code, configuration and scripts in c5881f5b8..384589310
findings: { critical: 0, high: 1, medium: 1, low: 1 }
---

# Phase 3 code review

Read once by the author of the changes, without an independent reader. Test files were not reviewed line by line.

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | Medium | The multipart guard let a signed-out caller send the Media Library routes up to 501 MiB, which was parsed to disk before the sign-in check | Fixed in `8fb543326`: 401 before parsing without an active administrator session |
| 2 | Low | `docker/showcase/verify.mjs` looked for "My Classes", and the LMS now writes "My classes", so `verify` failed for every persona | Fixed in `85c239086`. It predates the phase |
| 3 | High | The multipart guard (`073ffd236`) required a declared length. Next.js forwards a form as a stream without one, so every CSRM upload answered 411. The review missed it, and so did the backend tests, which send a length. The full CSRM browser suite found it | Fixed in `384589310`: such a body is counted as it arrives. An integration test now sends a stream, within the limit and over it |

**Left as it is:** the other routes that take a file are still parsed before sign-in is checked, up to their own limits (R-08-04).
