# lms: Phase 19 timetable and attendance (sessions, attendance, week view, roll)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 19). **Approved as written by the operator on 2026-11-28** (see "Operator decision").
**Affected workstreams:** `lms` reads every type and operation below. `csrm` reads none of them, but the change adds content types to the shared backend (`apps/backend`), entities to the shared JDL (`docs/references/idambox-datamodel.jdl`), operations to the shared contract (`docs/references/specification.json`) and LMS-gated pages to the shared Strapi admin entry, so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam` and `demo`: no change.
**Roadmap:** Phase 19 "Contract and datamodel": new content types session and attendance, FunctionAPIs and grants, a record naming `csrm` and `lms`, with operator approval. Requirements SCH-01 to SCH-05; findings LUAT-040, LUAT-041; capabilities K4, K5.
**Context:** `.planning/workstreams/lms/phases/19-timetable-and-attendance/19-CONTEXT.md`, P19-01 to P19-22. Migration decisions D-01 to D-30 stay fixed. Who generates and changes sessions is decision 2, recorded separately in `docs/contract-gaps/lms-phase-19-schedule-maintenance.md`; this record holds under each of its options (option B would add three Tutor writes as an amendment).

## Summary

| # | Change | Kind | Requirement |
|---|---|---|---|
| 1 | New content type `lms-session` (`lms_sessions`) | Datamodel, JDL | SCH-01, SCH-02 |
| 2 | New content type `lms-attendance` (`lms_attendances`) | Datamodel, JDL | SCH-04, SCH-05 |
| 3 | New `GET /api/v1/lms/sessions` (`lms/list-sessions`) | Student and Tutor read | SCH-03, SCH-02 |
| 4 | New `GET /api/v1/lms/sessions/{sessionId}/roll` (`lms/get-session-roll`) | Tutor read | SCH-04 |
| 5 | New `PUT /api/v1/lms/sessions/{sessionId}/roll` (`lms/record-session-roll`) | Tutor write | SCH-04 |
| 6 | New `GET /api/v1/lms/attendance` (`lms/list-own-attendance`) | Student read | SCH-05 |
| 7 | Catalogue: functions `function.timetable.sessions`, `function.attendance.roll`, `function.attendance.own` | Grants | all |
| 8 | Strapi admin generator and change actions (decision 2 option A) | Admin, LMS-gated | SCH-01, SCH-02 |

**Unchanged:** every existing content type, field and relation, including `LmsClass.classDayTime` and `LmsClass.zoomLink`; every existing operation ID, path and response; every CSRM and IAM grant. Served paths include `/api`; specification paths omit it. The JSON below is proposed schema, not an edit to the specification.

## 1. `lms-session`

`apps/backend/src/api/lms-session/content-types/lms-session/schema.json` (new):

```json
{
  "kind": "collectionType",
  "collectionName": "lms_sessions",
  "info": { "singularName": "lms-session", "pluralName": "lms-sessions", "displayName": "LMS Session", "description": "One dated meeting of a class" },
  "options": { "draftAndPublish": false },
  "attributes": {
    "lmsClass": { "type": "relation", "relation": "manyToOne", "target": "api::lms-class.lms-class", "inversedBy": "sessions", "required": true },
    "startsAt": { "type": "datetime", "required": true },
    "endsAt": { "type": "datetime", "required": true },
    "campus": { "type": "relation", "relation": "manyToOne", "target": "api::lms-campus.lms-campus" },
    "room": { "type": "string", "maxLength": 100 },
    "onlineLink": { "type": "string", "maxLength": 500, "private": true },
    "status": { "type": "enumeration", "enum": ["SCHEDULED", "CANCELLED"], "default": "SCHEDULED", "required": true },
    "kind": { "type": "enumeration", "enum": ["REGULAR", "MAKE_UP"], "default": "REGULAR", "required": true },
    "makeUpFor": { "type": "relation", "relation": "manyToOne", "target": "api::lms-session.lms-session" },
    "originalStartsAt": { "type": "datetime" },
    "changeNote": { "type": "string", "maxLength": 200 },
    "attendances": { "type": "relation", "relation": "oneToMany", "target": "api::lms-attendance.lms-attendance", "mappedBy": "session" }
  }
}
```

`lms-class` gains the inverse side only: `"sessions": { "type": "relation", "relation": "oneToMany", "target": "api::lms-session.lms-session", "mappedBy": "lmsClass" }`. No column changes on `lms_classes`.

**Invariants (lifecycle and service, not the UI):** `endsAt` after `startsAt`, at most 8 hours apart; campus or `onlineLink` present; `onlineLink` is `https:`; `room` only with a campus; `kind` `MAKE_UP` if and only if `makeUpFor` is set, and `makeUpFor` is a session of the same class; `originalStartsAt` set only by a move and kept on later moves; one session per class per `startsAt` (unique index `lms_sessions_class_starts_at`, created by the Postgres index bootstrap, D-24, and checked in the service on SQLite).

## 2. `lms-attendance`

`apps/backend/src/api/lms-attendance/content-types/lms-attendance/schema.json` (new):

```json
{
  "kind": "collectionType",
  "collectionName": "lms_attendances",
  "info": { "singularName": "lms-attendance", "pluralName": "lms-attendances", "displayName": "LMS Attendance", "description": "A Student's attendance at one session" },
  "options": { "draftAndPublish": false },
  "attributes": {
    "session": { "type": "relation", "relation": "manyToOne", "target": "api::lms-session.lms-session", "inversedBy": "attendances", "required": true },
    "student": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "status": { "type": "enumeration", "enum": ["PRESENT", "LATE", "ABSENT", "EXCUSED"], "required": true },
    "absenceReason": { "type": "enumeration", "enum": ["SICK", "FAMILY", "APPOINTMENT", "TRAVEL", "OTHER"] },
    "note": { "type": "string", "maxLength": 200, "private": true },
    "recordedBy": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "private": true },
    "recordedAt": { "type": "datetime", "required": true }
  }
}
```

**Invariants:** one record per session and Student (unique index `lms_attendances_session_student`); `absenceReason` required for `ABSENT` and `EXCUSED`, refused for `PRESENT` and `LATE`; the Student is in the session's class `students` at the time of recording; `recordedBy` is a Tutor of the class and not the Student.

## JDL (`docs/references/idambox-datamodel.jdl`)

```
enum LmsSessionStatus { SCHEDULED, CANCELLED }
enum LmsSessionKind { REGULAR, MAKE_UP }
enum LmsAttendanceStatus { PRESENT, LATE, ABSENT, EXCUSED }
enum LmsAbsenceReason { SICK, FAMILY, APPOINTMENT, TRAVEL, OTHER }

entity LmsSession {
  startsAt Instant required,
  endsAt Instant required,
  room String maxlength(100),
  onlineLink String maxlength(500),
  status LmsSessionStatus required,
  kind LmsSessionKind required,
  originalStartsAt Instant,
  changeNote String maxlength(200)
}

entity LmsAttendance {
  status LmsAttendanceStatus required,
  absenceReason LmsAbsenceReason,
  note String maxlength(200),
  recordedAt Instant required
}

relationship ManyToOne {
  LmsSession{lmsClass required} to LmsClass{sessions},
  LmsSession{campus} to LmsCampus,
  LmsSession{makeUpFor} to LmsSession,
  LmsAttendance{session required} to LmsSession{attendances},
  LmsAttendance{student required} to IdamBoxUser,
  LmsAttendance{recordedBy} to IdamBoxUser
}
```

The same entries go into `docs/migration/lms/lms-datamodel.draft.jdl`.

## Shared admission rules (items 3 to 6)

Keycloak strategy; `global::idambox-app-enabled` (`lms`); `global::idambox-function-api` with the item's operation; `global::lms-record-scope` with the item's descriptor. Strict query and body validation (unknown parameters refused). Unknown, foreign or malformed identifiers get the uniform 404 with no record data (QA-06). Responses are private and no-store. A CSRM token is refused (D-06). A dual Tutor/Student token takes the Tutor branch on Tutor-only operations and the Student branch on Student-only ones; on item 3 it receives the union of both, each row once.

## 3. `GET /api/v1/lms/sessions` (`lms/list-sessions`)

Query: `from`, `to` (required, `YYYY-MM-DD` centre calendar days, `to` on or after `from`, at most 42 days apart), optional `classId` (24-character documentId; must be a class in the caller's scope, otherwise 404). Branches: Student (sessions of classes whose `students` include the caller) and Tutor (classes whose `tutors` include the caller). Rows ordered by `startsAt`, then documentId. No pagination: the 42-day bound caps the size.

```json
{
  "type": "object", "additionalProperties": false, "required": ["data"],
  "properties": { "data": { "type": "array", "items": {
    "type": "object", "additionalProperties": false,
    "required": ["documentId", "class", "startsAt", "endsAt", "status", "kind", "campus", "room", "onlineLink", "makeUpForStartsAt", "originalStartsAt", "changeNote"],
    "properties": {
      "documentId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
      "class": { "type": "object", "additionalProperties": false, "required": ["documentId", "name", "subjectLevelName"],
        "properties": { "documentId": { "type": "string" }, "name": { "type": "string" }, "subjectLevelName": { "type": ["string", "null"] } } },
      "startsAt": { "type": "string", "format": "date-time" },
      "endsAt": { "type": "string", "format": "date-time" },
      "status": { "enum": ["SCHEDULED", "CANCELLED"] },
      "kind": { "enum": ["REGULAR", "MAKE_UP"] },
      "campus": { "oneOf": [{ "type": "null" }, { "type": "object", "additionalProperties": false, "required": ["documentId", "name"],
        "properties": { "documentId": { "type": "string" }, "name": { "type": "string" } } }] },
      "room": { "type": ["string", "null"] },
      "onlineLink": { "type": ["string", "null"], "description": "Only on SCHEDULED sessions; null on CANCELLED" },
      "makeUpForStartsAt": { "type": ["string", "null"], "format": "date-time" },
      "originalStartsAt": { "type": ["string", "null"], "format": "date-time" },
      "changeNote": { "type": ["string", "null"] }
    } } } }
}
```

No attendance, Student list or Tutor note is in this read.

## 4. `GET /api/v1/lms/sessions/{sessionId}/roll` (`lms/get-session-roll`)

Tutor-only descriptor (no Student branch): the caller is in the session's class `tutors`. Returns the session (as an item 3 row), `rollOpen` (boolean, P19-15), `updatedAt` (the latest `recordedAt` of the roll, or null), and one entry per current class Student ordered by display name, then documentId:

```json
{ "type": "object", "additionalProperties": false, "required": ["student", "attendance"],
  "properties": {
    "student": { "$ref": "#/components/schemas/LmsPersonSafe" },
    "attendance": { "oneOf": [{ "type": "null" }, { "type": "object", "additionalProperties": false,
      "required": ["status", "absenceReason", "note", "recordedAt"],
      "properties": {
        "status": { "enum": ["PRESENT", "LATE", "ABSENT", "EXCUSED"] },
        "absenceReason": { "enum": ["SICK", "FAMILY", "APPOINTMENT", "TRAVEL", "OTHER", null] },
        "note": { "type": ["string", "null"] },
        "recordedAt": { "type": "string", "format": "date-time" } } }] } } }
```

## 5. `PUT /api/v1/lms/sessions/{sessionId}/roll` (`lms/record-session-roll`)

Tutor-only, same descriptor as item 4. Body: `{ "expectedUpdatedAt": string|null, "entries": [{ "studentId", "status", "absenceReason"?, "note"? }] }`, 1 to 200 entries, each Student at most once and each a current Student of the class (otherwise 422 naming no other record). Saves all entries in one transaction (upsert per session and Student; entries not sent are left as they are). Refusals: the session is `CANCELLED` or outside the roll window (from 30 minutes before `startsAt` to 14 days after `endsAt`) → 409 with the uniform message; `expectedUpdatedAt` not equal to the roll's current `updatedAt` → 409 `ROLL_CHANGED`; the caller is a Student of the class → 404. Returns the item 4 response. Writes one `ROLL_RECORDED` audit event with the counts per status.

## 6. `GET /api/v1/lms/attendance` (`lms/list-own-attendance`)

Student-only descriptor: records whose `student` is the caller. Query: `page` (1+), `pageSize` (1..100, default 25), optional `classId` (must be one of the caller's classes, otherwise 404). Newest session first. Each row: session `documentId`, `startsAt`, `endsAt`, class (`documentId`, `name`), `status`, `absenceReason`. Never `note` or `recordedBy`. `meta` is the pagination meta the existing LMS lists return (`page`, `pageSize`, `pageCount`, `total`) plus `counts` (`present`, `late`, `absent`, `excused`, `notRecorded`) for the filtered set, where `notRecorded` counts the caller's class sessions that are `SCHEDULED`, ended, and have no record for them.

## 7. Grants (`docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` and the generated LMS grants)

| Function | Menu path | Roles | Operations |
|---|---|---|---|
| `function.timetable.sessions` | `Timetable:My Week` | Student (birthright), Tutor | `lms/list-sessions` |
| `function.attendance.roll` | `Timetable:Roll` | Tutor | `lms/get-session-roll`, `lms/record-session-roll` |
| `function.attendance.own` | `Timetable:My Attendance` | Student (birthright) | `lms/list-own-attendance` |

LMS-only. The CSRM catalogue (`docs/references/idambox-csrm-role-function-api-catalogue.json`) and every CSRM and IAM grant are unchanged.

## 8. Strapi admin (decision 2 option A; LMS-gated)

Two admin actions, `admin::lms.sessions.generate` and `admin::lms.sessions.change`, registered only when LMS is enabled, with admin routes `POST /admin/lms/classes/:classId/sessions/generate` (with a `preview: true` dry run) and `POST /admin/lms/sessions/:sessionId/{cancel|move|make-up}`, gated by `global::idambox-app-enabled`. Content-manager writes to `status`, `startsAt`, `endsAt`, `originalStartsAt`, `kind` and `makeUpFor` on existing sessions are refused by a lifecycle guard so every change goes through an action and leaves an audit event (`SESSION_CANCELLED`, `SESSION_MOVED`, `SESSION_MAKE_UP`). Generation and moves use centre local time (`Australia/Sydney`). If the operator chooses option C in the schedule-maintenance record, the change routes are left out; under option B, Tutor writes are added by amendment.

## Seeds

With `IDAMBOX_SEED_LMS` set only: the UAT2 term seed (`apps/backend/src/bootstrap/seed-lms-uat2-term.ts`) generates a term of sessions per class, cancels one, moves one, books one make-up, and records attendance for past sessions of Student One; one class gets twenty seeded Students for the roll timing check. No seed data without the flag.

## Compatibility

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | No CSRM type, route, grant, projection or generated type changes. Admin users load LMS session pages only when LMS is enabled and they hold the actions. The shared JDL and specification gain LMS entries only. `pnpm --dir apps/csrm api:check` must stay clean. | Unchanged |
| lms | Two types, four operations, three functions, admin generator. LMS regenerates its own client. | Additive |
| iam | None | NO_CHANGE |

LMS types stay registered when LMS is off (D-02); the new routes refuse through `idambox-app-enabled`.

## Tests the change brings

Backend unit and integration tests for both types' invariants, each operation's Student, Tutor, dual-token, foreign-class, cross-application and malformed-identifier cases, the roll window and conflict, the attendance-note withholding, and generation across a daylight-saving change; the authorization-matrix test and the served-operations test; LMS unit tests for the week grouping and the roll form; E2E for the week view, cancellation, make-up, the roll at 375 px (twenty Students, under a minute) and the Student's attendance history.

## Operator decision

Operator approval: approved — vanbui — 2026-11-28 — as written

Decision 2 option A applies (`lms-phase-19-schedule-maintenance.md`), so item 8 is built with both the generator and the change actions, and no Tutor session writes.
