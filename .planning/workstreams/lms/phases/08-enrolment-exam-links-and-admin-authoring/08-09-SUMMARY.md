---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "09"
subsystem: lms-admin-authoring
tags: [strapi, omr, offline-exam, admin]
requires: [08-03, 08-07]
provides: [offline-exam-import]
affects: [08-10, 08-11]
requirements-completed: [ENR-04, ENR-05]
tech-stack:
  added: []
  patterns: [signed-review-proof, server-recomputed-review-flags, strict-provider-settings]
key-files:
  created:
    - apps/backend/src/lms/omr/pdf.ts
    - apps/backend/src/lms/omr/target.ts
    - apps/backend/src/lms/omr/review-flags.ts
    - apps/backend/src/lms/omr/run-proof.ts
    - apps/backend/src/lms/omr/recognize.ts
    - apps/backend/src/lms/omr/materialize.ts
    - apps/backend/src/lms/omr/routes.ts
    - apps/backend/src/admin/lms/offline-exams/page.tsx
    - apps/backend/src/admin/lms/offline-exams/state.ts
    - apps/backend/tests/lms-omr-import.unit.test.ts
    - apps/backend/tests/lms-omr-admin-state.unit.test.ts
    - apps/backend/tests/lms-omr-routes.integration.test.ts
    - apps/backend/tests/helpers/omr-pdf-fixture.ts
  modified:
    - apps/backend/src/lms/ai/authoring-config.ts
    - apps/backend/config/ai.ts
    - apps/backend/.env.example
    - apps/backend/src/lms/admin/extensions.ts
    - apps/backend/src/admin/lms/pages.tsx
    - apps/backend/tests/lms-admin-extensions.integration.test.ts
key-decisions:
  - Recognition is unavailable for every provider setting, because the shared compatible client sends a text-only prompt; the page offers manual entry. Rendering, pixel (CV) and vision (VLM) recognition are not ported, so no canvas dependency is added and unpdf only counts pages.
  - A sheet's student number is the Student's IdamBox User username when it is exactly eight ASCII digits (the source matched its lmsuser username the same way). No model change.
  - Paper attempts use attemptSource OMR (the approved enum is ONLINE | OMR; the plan's "OFFLINE" wording predates it).
  - A re-run for a Student who already has an OMR attempt corrects that attempt in place; an ONLINE attempt or an active assignment blocks the sheet.
duration: one session
completed: 2026-11-15
coverage:
  - deliverable: OMR services and LMS_AI_OMR settings
    verification:
      - kind: test
        ref: apps/backend/tests/lms-omr-import.unit.test.ts
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-omr-contract.unit.test.ts
        status: pass
    human_judgment: false
  - deliverable: Offline exam admin routes (LMS-gated, exact action, idempotent materialisation)
    verification:
      - kind: test
        ref: apps/backend/tests/lms-omr-routes.integration.test.ts
        status: pass
    human_judgment: false
  - deliverable: Offline exam import page
    verification:
      - kind: command
        ref: pnpm --dir apps/backend build
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-omr-admin-state.unit.test.ts
        status: pass
      - kind: browser
        ref: Strapi develop with LMS on, 1440 and 375
        status: pass
    human_judgment: true
---

# 08-09 Summary — Offline exam (OMR) import

## What landed

- `9c3813f1` feat(lms): OMR services and `LMS_AI_OMR_*` settings.
- `a5d470d1` feat(lms): offline exam admin routes and the import page.
- `4881762c` fix(lms): pluralise the attempt count.

**Services (`apps/backend/src/lms/omr/`).**
- `pdf.ts` counts pages with unpdf: font loading off, stop at errors, nothing rendered. Limits come from the record (50 MiB, 200 pages), plus ten sheets per batch, the approved confirm grammar's maximum.
- `target.ts` resolves the target. It must be a MODULE + OFFLINE test with a confirmed answer key and 1–60 contiguous questions of 2–5 options. The target carries a fingerprint over its scored definition. The same module provides the roster, the existing-attempt lookup by `studentTestKey`, and the active-assignment lookup.
- `run-proof.ts` signs the review projection with HMAC under `admin.auth.secret`, with a two-hour lifetime. The proof holds page indexes and flag identities only.
- `review-flags.ts` holds the recognition flags and the server-recomputed confirm flags (the source's #885 rules).
- `recognize.ts` reports availability and builds the review batch.
- `materialize.ts` revalidates the batch, then writes it all or nothing inside the definition lock. Each paper attempt is born SUBMITTED and scored by `@idambox/online-test-grading`, its answers go through the Document Service, and the attempt is recorded in the event log.

**Settings.** `LMS_AI_OMR_*` are parsed by the same strict parser as `LMS_AI_DOCX_*` (shared `parseAuthoringAiConfig`; DOCX behaviour unchanged). The deterministic default and the `.env.example` placeholders are in place.

**Routes.** These are registered only with LMS enabled, behind `admin::lms.offline-exam.import`. An early path boundary answers 404 while LMS is off.
- `GET /lms/offline-exams/assignment-state` returns the roster with eight-digit student numbers, attempt and assignment state, and each question's grid shape (no correctness).
- `POST /lms/offline-exams/recognize` takes one PDF and returns `{ unavailable, batch }`.
- `POST /lms/offline-exams/confirm` takes the closed 08-03 grammar. Errors carry `details.code`.

**Page.** The page shows upload, the unavailable notice, and per-sheet review: Student chooser, ID check, answer grid with `aria-pressed`, flag acknowledgements, and exclusion with a reason. It also has an exam date, the client-side guidance (the server stays the authority), a confirmation dialog, and the result summary.

## Decisions and deviations

1. **Recognition is unavailable on every path.** The plan's P8-17 condition holds for every configuration: the shared compatible client takes a text-only `userPrompt`, so no configured provider can read sheet images. The page says so and offers manual entry. Supporting vision recognition would mean adding an image option to the shared client (with CSRM's AI suites re-run), a rasteriser (`@napi-rs/canvas`, already in the lockfile as unpdf's optional peer) and a vision provider. Sending Student answer sheets to a provider is an operator decision (T-08-19). The `SheetRecognizer` seam and the recognition flags are in place, and a fixture recogniser covers them in tests.
2. **Student number.** The LMS model has no student-number field. The source matched exactly eight ASCII digits against `lmsuser.username`, so this port matches against IdamBox User `username`. Students whose username is not eight digits are listed as "cannot be matched", and their sheets stay blocked (`invalid-id` / `unmatched-id`). The seeded development people (`lms.student.one`, …) therefore cannot be matched. **Operator note:** if school student numbers should live elsewhere (for example on the Learner profile), that is a content-type change and needs a contract-gap record.
3. **`attemptSource: "OMR"`.** The approved model enum is ONLINE | OMR.
4. **No new dependency.** unpdf covers PDF parsing. Nothing was added to the lockfile. `pnpm install --frozen-lockfile` had to run once because the 08-08 pins (`fast-xml-parser`, `mathml-to-latex`, …) were missing from `node_modules` on this host.

## Validation (targeted)

Change set: `apps/backend/src/lms/omr/**`, `src/lms/ai/authoring-config.ts`, `config/ai.ts`, `.env.example`, `src/lms/admin/extensions.ts`, `src/admin/lms/**`, the tests above.

| Selection | Why | Result |
|---|---|---|
| `lms-omr-import`, `lms-omr-contract`, `lms-authoring-provider` unit | OMR services; shared settings parser (DOCX) | 30/30 |
| `lms-omr-routes` integration, `lms-omr-admin-state` unit | Routes, LMS off/on, grants, materialisation, page state | 11/11 |
| `lms-admin-extensions`, `lms-authoring-routes` integration, `lms-admin-ui` unit, `authorization-matrix` and `lms-authorization-matrix` integration | `extensions.ts` registration; new admin routes and an every-request middleware | 901/901 |
| Backend `tsc` (server and tests), admin `tsc` (only the pre-existing `vite.config.example.ts` error), `pnpm --dir apps/backend build` | Whole package | pass |

**Not run in full:** the full backend suite, CSRM unit/E2E (no CSRM code, shared package or content-API contract changed), LMS web suites (`apps/lms` untouched) and PostgreSQL runs of the new integration file. The new `/lms/offline-exams` boundary is a second anchored-regex middleware on every request, next to 08-08's. The CSRM Phase 8 performance re-run that 08-11 owns must cover it.

## Browser verification (2026-11-15)

This ran on Strapi develop with LMS on and throwaway development secrets generated at launch (the local env file was not used), in the built-in browser at 1440 and 375.

- **Fixture:** an offline module test "Paper quiz (OMR check)" (3 questions) in LMS Development Class A, created and answer-key-confirmed through the authoring routes. Student One's username was set to `20250001` for the check and restored afterwards.
- **Flow:** Load test, then upload a two-page PDF. The unavailable notice and two blank sheets appear, both "Needs review". Sheet 1 got Student One, the ID check, and Q1 B, Q2 A+C, Q3 A ("Ready"). Sheet 2 was excluded with "Spoilt sheet". The confirm dialog said "Record 1 sheet for 2026-11-15". The success alert read "1 recorded. Excluded sheets: 2". The roster count updated to one attempt.
- **Stored:** attempt `OMR`, `SUBMITTED`, score 100, three answers, submitted 2026-11-15T12:00Z.
- **Checks:** no console errors, no horizontal overflow at 375, and the answer grid wraps. Unauthenticated calls to the three routes answer 401/405, and `/admin/lms/...` is only the admin SPA (the routes live at `/lms/...`).
- **Left in the local development database:** the fixture test and its OMR attempt.
- **Not done:** an axe run (the page uses Strapi design-system primitives, labelled controls and `aria-pressed` toggles) and a dark-theme pass.

## Follow-ups (not blocking)

- The test is chosen by typing its document ID; a picker of offline tests would need a listing the record does not name (or the author action's list).
- The page and the services carry forward the 08-08 polish items (native file input; Phase 9 UI review).
