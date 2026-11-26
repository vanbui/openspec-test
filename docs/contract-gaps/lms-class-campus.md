# lms-class-campus: link each class to a campus

Phase 8 gap closure (ENR-01, criterion 1), workstream `lms`. Raised by the 2026-11-17 live check and code review finding C-WR-01 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-REVIEW.md`). Operator decision 2026-11-18: "add a class-to-campus link".

Operator approval: approved — vanbui — 2026-11-18

Affected workstreams: csrm, lms

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None. No CSRM content type, route, grant, projection or generated type changes. The shared JDL gains one LMS relationship. | Unchanged. |
| lms | `lms-class` gains an optional `campus` relation; the public class list returns it and honours its existing `campus` filter; `/enrol` then shows a campus's classes. | Additive. |

## Why

`/enrol` lists a campus's classes so a visitor can see what the centre offers. The approved public contract (`GET /api/v1/lms/public/classes`, `lms-public-enrolment-api.md` and `lms-endpoint-contract.md` row 45) already declares an optional `campus` on each class and a `campus` query filter. But the Phase 3 class model has no campus relation, so the controller (`apps/backend/src/api/lms-campus/controllers/public-selection.ts`) returns no campus and answers any campus filter with an empty list. The page drops every class and tells each campus it has no open classes, which is false.

## Proposed change

### Schema (`apps/backend/src/api/lms-class/content-types/lms-class/schema.json`)

Add one attribute:

```json
"campus": { "type": "relation", "relation": "manyToOne", "target": "api::lms-campus.lms-campus", "inversedBy": "classes" }
```

and on `apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json`:

```json
"classes": { "type": "relation", "relation": "oneToMany", "target": "api::lms-class.lms-class", "mappedBy": "campus" }
```

The relation is optional: a class with no campus stays valid and is simply not offered under any campus. A class belongs to at most one campus. No other field changes. Both types stay registered whether LMS is on or off (D-02).

### JDL (`docs/references/idambox-datamodel.jdl`)

In the LMS `relationship OneToMany` block, add `LmsCampus{classes} to LmsClass{campus}`.

### Public projection (`public-selection.ts`)

- Without a filter: every class with `documentId`, `className` and, when linked, `campus` (the campus `documentId`). Classes without a campus are returned without the field, as today's schema allows.
- With `campus=<documentId>`: only that campus's classes. An unknown campus returns an empty list, as today. No new field, operation or parameter: `specification.json` and both generated clients are unchanged.
- Read access, rate limiting, the app-enabled gate and selection-labels-only output are unchanged.

### Web (`apps/lms`)

No contract change. `features/enrolment/enrolment-service.ts` already keeps classes whose `campus` matches a listed campus. The review's related notes are fixed with it: the `.max(1000)` ceiling no longer fails the whole page (it pages or truncates with a note), and the E2E fixture keeps sending `campus` as the real backend now does.

### Seeds (only with `IDAMBOX_SEED_LMS` / `IDAMBOX_SEED_LMS_UAT`)

LMS Development Class A is linked to UAT-NORTH and Class B to UAT-SOUTH when those campuses exist. Idempotent; an operator's later edit is not overwritten.

### Authorization and record scope

The new relation is not exposed through any bearer projection that does not already return class data, and no Student, Tutor or CSRM grant changes. Strapi admin edits the link through the Content Manager under the existing content-manager permissions.

## Tests

- `lms-endpoints-*` public selection integration (SQLite and PostgreSQL): classes carry their campus; the campus filter returns only that campus's classes; unknown campus empty; a class without a campus has no `campus` field; no contact or private field leaks.
- The Phase 3 domain model and JDL checks updated for exactly this relation (and nothing else).
- `lms-authorization-matrix` and the unchanged CSRM `authorization-matrix`; `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check` clean (no contract delta).
- `apps/lms` enrolment unit and `e2e/enrol.spec.ts` per theme; a real-backend check that a seeded campus shows its class.

## Rollback

Remove the two attributes and the JDL line, and restore the controller's empty-list behaviour for a campus filter. Strapi drops the link table on the next schema sync, which loses only class-campus links; no class, campus or enrolment row is affected. Export the links first if they need to be restored.
