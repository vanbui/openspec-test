---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "16"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-01"]
---

# 08-16 Summary: classes linked to campuses; /enrol shows a campus's classes

Implements `docs/contract-gaps/lms-class-campus.md` (approved by vanbui, 2026-11-18). Closes review C-WR-01 (success criterion 1).

## What changed

- Schemas: `lms-class.campus` (manyToOne to `api::lms-campus.lms-campus`, inversedBy `classes`) and `lms-campus.classes` (oneToMany, mappedBy `campus`), exactly as the record says; nothing else changes. `types/generated/contentTypes.d.ts` gains exactly the two attributes, in the generator's sorted order. The test boots did not regenerate the file, so it was edited by hand in the generator's format.
- JDL: one line, `LmsCampus{classes} to LmsClass{campus}`, after `LmsCampus{learnerProfiles} to LmsLearnerProfile{campus}`. `lms-domain-model.unit` composes the approved section plus the requestKey amendment plus exactly this line, and names the record.
- `public-selection.ts`: classes are read with `populate: { campus: { select: ["documentId"] } }` and the stable order, and filtered by `campus.documentId` when the query has `campus`. A linked row is `{ documentId, className, campus }`, an unlinked one `{ documentId, className }`. The campus branch, limiter, validation and app gate are unchanged, and so are `specification.json` and both generated clients.
- `seedLmsUatEnrolment` (UAT seed only): links LMS Development Class A to UAT-NORTH and Class B to UAT-SOUTH through the Document Service, only when the class has no campus. It reports the number of links in its info line and returns `links`.
- `apps/lms`: `publicClassesSchema` has no array ceiling. `choices()` keeps at most `MAX_PUBLIC_CLASSES = 1000` rows in server order and reports `classesTruncated`. With a campus chosen and truncation on, the classes region adds "Some classes are not listed here. The centre places you in a class after reviewing your enrolment."

## Validation (targeted)

| Check | Result |
|---|---|
| `lms-domain-model.unit` + `lms-endpoints-public` + `lms-domain-boot` + `lms-domain-people` + `lms-authorization-matrix` + CSRM `authorization-matrix`, both engines (disposable PostgreSQL gate, `LMS_PG_GATE_REQUIRED=true`) | 980/981; the one failure was the new case's PostgreSQL boot refusing a database label over 24 characters, fixed |
| after the fix: campus cases + UAT scenario + no-UAT case, SQLite and PostgreSQL | 10/10 |
| `lms-domain-development-people.integration`, both engines | pass |
| `pnpm --dir apps/csrm api:check`, `pnpm --dir apps/lms api:check` | clean |
| `apps/lms` typecheck, lint (0 violations), `vitest run src/features/enrolment` | pass, 11/11 |
| `e2e/enrol.spec.ts` edbright / bproton | 12/12, 12/12 |
| gates: JDL line 1; schema node check; `.max(1000)` 0; spec, generated clients, lockfile unchanged | hold |

The real-backend check that a seeded campus shows its class on /enrol runs live in 08-20. Not run: CSRM web tests and the CSRM performance spec (no CSRM content type, route or grant change), the full backend suite.
