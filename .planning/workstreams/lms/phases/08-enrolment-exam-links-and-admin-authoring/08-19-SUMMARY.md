---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "19"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-04", "ENR-05"]
---

# 08-19 Summary: 4 MiB authoring saves; DOCX enrichment sends only order and body

Closes review B-WR-05 and B-WR-09.

## What changed

- `lms/authoring/service.ts`: `AUTHORING_PAYLOAD_LIMIT_BYTES = 4 * 1024 * 1024`, used by `validateTree` (one shared constant).
- New `src/middlewares/lms-authoring-body.ts` (`global::lms-authoring-body`, directly after `global::lms-public-body`): acts only with LMS on, POST or PUT, a path matching `^/lms/online-tests(?:/[a-z0-9]{24}(?:/reset)?)?$` (lower-cased, trailing slashes removed), `application/json` and an `Authorization` header. A declared Content-Length over the limit gets 413. Otherwise it reads the stream with the bounded `readable` loop from `lms-public-body.ts` (never more than the limit retained; 413 past it), parses UTF-8 JSON (failure: a 400 `ValidationError` envelope that never echoes the body), and hands `strapi::body` an empty replay with no content type or length. It never logs the body.
- Deviation from the plan, which assumed `strapi::body` would leave a pre-set `ctx.request.body` alone: koa-body 6.0.1 assigns `ctx.request.body = {}` when the media type matches no parser (`patchNodeAndKoa`). A second middleware, `global::lms-authoring-body-restore` (new `src/middlewares/lms-authoring-body-restore.ts`), sits directly after `strapi::body` and puts back the parsed body and the original request (headers included) from a `ctx.state` symbol that only the first middleware sets. `strapi::body` and its config object are byte-identical; every other request passes both middlewares untouched.
- `admin/lms/authoring/state.ts` `saveProblem`: a draft whose `JSON.stringify` is over 4 MiB in UTF-8 bytes is refused before any request: "This test is larger than 4 MiB. Split it into smaller tests before saving. Your draft is retained." The client copy of the constant is pinned equal to the server's by a unit test.
- DOCX enrichment: `docxSuggestions` projects each question to `{ order, body }` before `JSON.stringify`, and `importDocx` passes the projected list (plus an optional transport, for tests). The system prompt, schema, limits and deterministic default are unchanged.

## Validation (targeted)

| Check | Result |
|---|---|
| `lms-authoring-provider.unit` + `lms-docx-import.unit` + `lms-authoring-import.unit` | 590/590 (prompt keys exactly order and body; no option text, isCorrect, explanation or points; deterministic makes no call; `importDocx` projects) |
| `lms-authoring-routes` + `lms-authoring-admin-state.unit` + `lms-endpoints-public` + `lms-admin-extensions` + `authorization-matrix` (CSRM) + `lms-authorization-matrix` + `http-hardening` integration | 927 passed, 0 failed, 2 skipped; the 2 were the PostgreSQL limiter cases, then 2/2 on the disposable PostgreSQL gate |
| new HTTP case: 2.5 MiB POST and PUT saved (250 questions); 4 MiB + 1 byte declared and chunked 413 with no write; malformed JSON 400 with no echo; `text/plain` falls through (not saved); 2.5 MiB JSON to `/lms/test-assignments`, `/api/v1/csrm/assessments` and to the authoring path without Authorization all 413 from the shared parser | pass |
| LMS-off authoring routes 404 (existing case) | pass |
| admin production build | pass |
| gate: `'global::lms-authoring-body'` entry | 1 |
| `pnpm-lock.yaml` | unchanged |

08-20 re-runs the CSRM Phase 8 performance spec on a quiet machine, because the new middleware runs on every request, CSRM included.
