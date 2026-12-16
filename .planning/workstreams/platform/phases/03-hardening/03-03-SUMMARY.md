---
phase: 03-hardening
plan: 03
status: complete
completed: 2026-12-16
requirements: [HARD-03]
---

# Plan 03-03 summary: multipart limits and the Word import

**A multipart body is refused before any parser reads it, unless its route takes files and it fits that route's limit. A Word document can no longer hang the backend with white space.**

- `global::multipart-boundary` answers 415 on a path that takes no file, 413 over the limit and 411 without a declared length. Eight route patterns take files. A test compares them with the code that reads `request.files`.
- The answer for a form posted to the unmounted `/api/upload` is now 415; it was 405. Two HTTP hardening tests changed for that. They still prove the route is unmounted and that no temporary file is left.
- A run of more than 256 white-space characters inside an XML tag is refused as `document-too-complex`. 80 KB of it used to take 4 seconds, and the time grew with the square of the length.

**Corrected in plan 03-08:** requiring a declared length broke every CSRM upload, because Next.js forwards a form without one. Since `384589310` such a body is counted as it arrives, and the guard no longer answers 411. The Media Library routes also need an administrator session before parsing (`8fb543326`).

**Still open:** a signed-out caller can still have an upload up to a route's limit parsed on the eight patterns, because parsing runs before sign-in. `/upload` keeps `strapi::body`'s 250 MB total there. The edge's own limits apply first.

## Checks

| Check | Result |
|---|---|
| Administration, attachment, evidence, risk import, LMS import, authoring, scanned exam, public and hardening tests | 319 pass, 11 skipped, 2 fail |
| The hardening file again after the two test changes, with the guard's unit tests | 15 pass |
| Word import, video upload, administration and SCIM boundary unit tests | 614 pass |

The 11 skips need PostgreSQL or an S3 store.
