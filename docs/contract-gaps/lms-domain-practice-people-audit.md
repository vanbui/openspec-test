# LMS domain model: practice, learner profile, enrolment and event log

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

Exact schemas, rules and tests for the practice types (`lms-question-set`, `lms-question-set-item`, `lms-question-attempt`), the learner profile (`lms-learner-profile`, replacing the source person record `lmsuser`), `lms-enrolment` and the append-only `lms-event-log` (DOM-06). With these six, all 30 approved LMS types are registered. Every source attribute of `questionset`, `questionsetitem`, `questionattempt`, `lmsuser`, `enrolment` and `eventlog` is resolved below (P3-05). Conventions are those of `docs/contract-gaps/lms-domain-academic-content.md`.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None. No CSRM schema, route, seed or policy changes; standing gate unchanged. | Additive. |
| lms | Gains spaced-repetition practice with atomic mastery, the learner profile, the admin-only enrolment record and the audit stream. | New. |
| iam | **IdamBox User stays the only identity record** (D-16, ADR 0010). The learner profile is a one-to-one detail attached one-way to `api::idambox-user.idambox-user`; it stores no credential, provider id, role enum or account status. Source identity fields map to the existing platform fields (`firstName`, `lastName`, `email`, `username`, `accountStatus`); source `auth0UserId`, `betterAuthUserId`, `password` and `passwordSet` are dropped. Enrolment's `provisionedUser` relation exists but is never written in Phase 3 (the approval workflow that would provision an identity through the ADR 0002 blocking write is Phase 8). | IdamBox User schema unchanged (NO_CHANGE); the profile link table references users only. |

## Inverse landing table

| Schema | Lands in | Attributes added later |
|---|---|---|
| `apps/backend/src/api/lms-question-set/content-types/lms-question-set/schema.json` | 03-09 Task 1 | none |
| `apps/backend/src/api/lms-question-set-item/content-types/lms-question-set-item/schema.json` | 03-09 Task 1 | none |
| `apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json` | 03-09 Task 1 | none |
| `apps/backend/src/api/lms-learner-profile/content-types/lms-learner-profile/schema.json` | 03-10 Task 1 | none (adds `lms-campus.learnerProfiles` in the same task) |
| `apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json` | 03-10 Task 2 | none |
| `apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json` | 03-10 Task 2 | none |

Every landing regenerates `apps/backend/types/generated/contentTypes.d.ts` (tool output only).

## Final schemas: practice

### lms-question-set (source `questionset`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_question_sets",
  "info": { "singularName": "lms-question-set", "pluralName": "lms-question-sets", "displayName": "LMS Question Set", "description": "A Student's practice set for one subject-level" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "setKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "name": { "type": "string" },
    "owner": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "subjectLevel": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject-level.lms-subject-level", "required": true },
    "items": { "type": "relation", "relation": "oneToMany", "target": "api::lms-question-set-item.lms-question-set-item", "mappedBy": "questionSet" }
  }
}
```

Source rows: `setKey` retained (now never null); `title` renamed `name`; `owner` retargeted to IdamBox User (one-way, required); `subjectLevel` retained (required grain for set uniqueness and mastery; the draft's `subject` relation is not stored because it derives from the subject-level); `items` retained. Key: `` `${ownerDocumentId}:${subjectLevelDocumentId}` ``, derived on create, forged key refused, `owner` and `subjectLevel` immutable. Physical key `lms_question_sets_set_key_uq`. A set with zero items is valid.

### lms-question-set-item (source `questionsetitem`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_question_set_items",
  "info": { "singularName": "lms-question-set-item", "pluralName": "lms-question-set-items", "displayName": "LMS Question Set Item", "description": "A question in a practice set with its mastery state" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "itemKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "order": { "type": "integer" },
    "addedAt": { "type": "datetime" },
    "resolvedAt": { "type": "datetime" },
    "masteryStreak": { "type": "integer", "default": 0, "min": 0 },
    "nextReviewAt": { "type": "datetime" },
    "questionSet": { "type": "relation", "relation": "manyToOne", "target": "api::lms-question-set.lms-question-set", "inversedBy": "items", "required": true },
    "question": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-question.lms-online-test-question", "required": true },
    "sourceAnswer": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-answer.lms-online-test-answer" }
  }
}
```

Source rows: all retained; `questionset` renamed `questionSet`. Key: `` `${questionSetDocumentId}:${questionDocumentId}` ``; forged key refused; `questionSet` and `question` immutable. Physical key `lms_question_set_items_item_key_uq`; two items for the same set and question collide (one row, the second write receives `LMS_DUPLICATE_KEY` on both engines). `sourceAnswer`, when set, belongs to an attempt owned by the set's owner and answers the same question. Items read in ascending `order`, ties broken by ascending `id`. A new item's `masteryStreak` is 0.

### lms-question-attempt (source `questionattempt`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_question_attempts",
  "info": { "singularName": "lms-question-attempt", "pluralName": "lms-question-attempts", "displayName": "LMS Question Attempt", "description": "One practice answer by a Student" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "selectedOptionIndices": { "type": "json" },
    "selectedOptionTexts": { "type": "json" },
    "isCorrect": { "type": "boolean" },
    "attemptedAt": { "type": "datetime", "required": true },
    "masteryAppliedAt": { "type": "datetime", "private": true, "pluginOptions": { "content-manager": { "visible": false } } },
    "student": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "question": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-question.lms-online-test-question", "required": true },
    "questionSet": { "type": "relation", "relation": "manyToOne", "target": "api::lms-question-set.lms-question-set" },
    "questionSetItem": { "type": "relation", "relation": "manyToOne", "target": "api::lms-question-set-item.lms-question-set-item" },
    "knowledgePoints": { "type": "relation", "relation": "manyToMany", "target": "api::lms-knowledge-point.lms-knowledge-point" }
  }
}
```

Source rows: `selectedOptionIndices`, `selectedOptionTexts`, `isCorrect`, `question`, `knowledgePoints` (one-way) retained; `attemptedAt` now required and set by the server to the create time (a supplied value is refused with `LMS_SERVER_OWNED_FIELD`); `student` retargeted to IdamBox User (one-way, required); `questionset` renamed `questionSet` (optional). Additions: `questionSetItem` (the draft's relation, optional here because practice outside a set is valid) and **`masteryAppliedAt`** (flagged F-09: absent from source and draft; private and server-owned; it records that this attempt's mastery update was applied, which makes a replay idempotent).

Chain rule: `questionSet` and `questionSetItem` are both present or both absent; when present, `student` equals the set's owner, the item belongs to the set and the item's question equals `question`. An attempt without a set is accepted only when student and question are set (the question exists). The relation fields are immutable after create.

### Mastery, transaction and serialization (P3-09)

- `apps/backend/src/lms/practice/mastery.ts` exports `computeMasteryUpdate(input)`, a pure port (no framework import) of the source helper: a correct attempt raises `masteryStreak` by one and sets `nextReviewAt` to `attemptedAt` plus the box interval (box = min(streak, 5); days 1→7, 2→14, 3→30, 4→60, 5→90); a wrong attempt resets the streak to 0, sets `nextReviewAt` to `attemptedAt` (immediate review) and clears `resolvedAt`; the item is resolved exactly when the streak reaches 2 (`resolvedAt` keeps an earlier value, else `attemptedAt`); a missing prior state starts from 0. The source test vectors are ported by intent.
- `apps/backend/src/lms/model/practice.ts` runs the attempt create and the item update in **one** `strapi.db.transaction`. Inside it: load the item row with a row lock (`SELECT ... FOR UPDATE` on PostgreSQL; SQLite serializes writers), refuse when the attempt's `masteryAppliedAt` is already set (replay is a no-op), apply `computeMasteryUpdate`, write the item and set `masteryAppliedAt`. Any failure rolls back both: no attempt row persists with an unapplied or half-applied update. The source's swallowed best-effort hook is not inherited. Two concurrent attempts on one item both apply in commit order (no lost update).

## Final schemas: people and audit

### lms-learner-profile (source `lmsuser`, identity removed)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_learner_profiles",
  "info": { "singularName": "lms-learner-profile", "pluralName": "lms-learner-profiles", "displayName": "LMS Learner Profile", "description": "Learner details of one IdamBox User; never an identity record" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "idamboxUser": { "type": "relation", "relation": "oneToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "contactPhone": { "type": "string", "private": true },
    "guardianName": { "type": "string", "private": true },
    "guardianEmail": { "type": "string", "private": true },
    "guardianPhone": { "type": "string", "private": true },
    "gender": { "type": "enumeration", "enum": ["MALE", "FEMALE", "NON_BINARY", "PREFER_NOT_TO_SAY"], "private": true },
    "dateOfBirth": { "type": "date", "private": true },
    "homeAddress": { "type": "text", "private": true },
    "daySchool": { "type": "string", "private": true },
    "daySchoolLevel": { "type": "enumeration", "enum": ["Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9", "Y10", "Y11", "Y12"] },
    "points": { "type": "integer", "default": 0, "min": 0 },
    "enrolmentSource": { "type": "enumeration", "enum": ["ENROL", "MANUAL"], "default": "MANUAL" },
    "campus": { "type": "relation", "relation": "manyToOne", "target": "api::lms-campus.lms-campus", "inversedBy": "learnerProfiles" }
  }
}
```

Source row dispositions (all 24 `lmsuser` attributes):

| Source | Target | Disposition |
|---|---|---|
| `firstName`, `lastName`, `email`, `username` | IdamBox User `firstName`, `lastName`, `email`, `username` | Replaced by the existing platform fields; no source campus-prefixed username generator |
| `active` | IdamBox User `accountStatus` | Replaced (ACTIVE or INACTIVE) |
| `role` | Student birthright and explicit Tutor Role | Replaced by Role grants |
| `auth0UserId`, `betterAuthUserId`, `password`, `passwordSet` | none | Dropped: provider ids and credentials belong to the identity platform (ADR 0002, 0004) |
| `classes` | `lms-class.students`, `lms-class.tutors` | Replaced by the two class relations |
| `writingHomeworkSubmissions` | `lms-writing-submission.student` | Replaced; the owner relation is one-way from the submission |
| `contactNumber` | `contactPhone` | Moved and renamed; private |
| `guardianName`, `guardianEmail` | same | Moved; private |
| `guardianContactNumber` | `guardianPhone` | Moved and renamed; private |
| `campus` | `campus` | Moved; inverse `lms-campus.learnerProfiles` |
| `source` | `enrolmentSource` | Moved, renamed, translated (`enrol`/`manual`→`ENROL`/`MANUAL`), default `MANUAL` |
| `gender` | `gender` | Moved, translated (`male`, `female`, `non-binary`, `prefer not to say` → `MALE`, `FEMALE`, `NON_BINARY`, `PREFER_NOT_TO_SAY`); nullable; private |
| `dateOfBirth`, `homeAddress`, `daySchool` | same | Moved; private personal data |
| `daySchoolLevel` | same | Moved; values unchanged |
| `points` | same | Moved; default 0, minimum 0 |

Rules (`apps/backend/src/lms/model/people.ts`): `idamboxUser` is required on create and immutable; one profile per user, refused through the Document Service and, physically on both engines, by the unique index `lms_learner_profiles_user_uq` on the metadata-resolved user column of the one-to-one link table; two concurrent creates leave one profile. `points` below 0 refused; enumerations accept only the stored values. The schema has no attribute named `password`, `passwordSet`, `auth0UserId`, `betterAuthUserId`, `accountStatus` or `role` (pinned statically by `apps/backend/tests/lms-domain-model.unit.test.ts`). Users under test are always created through the existing identity write path, never by raw insert.

### lms-enrolment (source `enrolment`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_enrolments",
  "info": { "singularName": "lms-enrolment", "pluralName": "lms-enrolments", "displayName": "LMS Enrolment", "description": "Enrolment application; administrator only" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "firstName": { "type": "string", "required": true, "private": true },
    "lastName": { "type": "string", "required": true, "private": true },
    "contactEmail": { "type": "email", "required": true, "private": true },
    "contactPhone": { "type": "string", "private": true },
    "guardianName": { "type": "string", "private": true },
    "guardianEmail": { "type": "string", "private": true },
    "guardianPhone": { "type": "string", "private": true },
    "enrolmentStatus": { "type": "enumeration", "enum": ["PENDING", "APPROVED", "REJECTED"], "default": "PENDING", "required": true },
    "campus": { "type": "relation", "relation": "manyToOne", "target": "api::lms-campus.lms-campus" },
    "provisionedUser": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "private": true }
  }
}
```

Source rows: `firstName`, `lastName`, `guardianName`, `guardianEmail` retained (the draft's single `studentName` is not stored; it derives from the two names); `email` renamed `contactEmail` with email validation; `contactNumber` renamed `contactPhone`; `guardianContactNumber` renamed `guardianPhone`; `status` renamed `enrolmentStatus` and translated, default `PENDING`. Additions: `campus` (one-way) and `provisionedUser` (one-way). Rule: any create or update that sets `enrolmentStatus` other than `PENDING`, or links `provisionedUser`, is refused with `LMS_ENROLMENT_TRANSITION_FORBIDDEN`; there is no approval handler and no identity provisioning in Phase 3 (Phase 8, D-17). Administrator-only: no human LMS operation reads or writes it.

### lms-event-log (source `eventlog`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_event_logs",
  "info": { "singularName": "lms-event-log", "pluralName": "lms-event-logs", "displayName": "LMS Event Log", "description": "Append-only LMS audit events" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "eventType": { "type": "string", "required": true },
    "occurredAt": { "type": "datetime", "required": true },
    "userId": { "type": "integer", "required": true },
    "userDocumentId": { "type": "string", "required": true, "private": true },
    "actor": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "private": true },
    "actorRole": { "type": "string" },
    "sourceType": { "type": "string", "required": true },
    "sourceId": { "type": "integer" },
    "sourceDocumentId": { "type": "string" },
    "dedupeKey": { "type": "string", "required": true, "maxLength": 255, "column": { "notNullable": true } },
    "payload": { "type": "json", "required": true, "default": {} },
    "schemaVersion": { "type": "integer", "default": 1, "min": 1 }
  }
}
```

Source rows: all retained except `actorId`, which is replaced by the draft's one-way `actor` relation to IdamBox User. `userId`, `userDocumentId`, `sourceId` and `sourceDocumentId` are server-derived target ids (never source ids); `actorRole` is an audit snapshot, never authority. Rules: rows are created only by `appendLmsEvent(strapi, event)` in `apps/backend/src/lms/audit/event-log.ts`, which validates the event shape (`eventType` and `sourceType` non-empty strings of at most 120 characters, `occurredAt` a valid instant, `dedupeKey` 1 to 255 characters, `payload` a JSON object, `schemaVersion` a positive integer), derives the user and actor fields from trusted server values, creates the row through the Document Service inside a scoped trusted context (a module-private `AsyncLocalStorage` marker that callers cannot supply), and on a duplicate `dedupeKey` returns the existing row (lookup, then create; a unique violation from a concurrent append re-reads and returns the winner). A direct Document Service create outside `appendLmsEvent`, any update or delete, and any database lifecycle write (single or bulk) are refused with `LMS_EVENT_LOG_APPEND_ONLY`. Physical key `lms_event_logs_dedupe_key_uq`. No HTTP capture or analytics endpoint exists (Phase 4).

## Source lifecycles covered here (P3-09)

| Source lifecycle | Retained | Dropped or deferred |
|---|---|---|
| `questionset` | Derived key, immutable owner and subject-level, bulk guards | Materialisation endpoint (Phase 4) |
| `questionsetitem` | Derived key, immutable parents, sourceAnswer chain, bulk guards | none |
| `questionattempt` | Mastery update, now transactional, idempotent and race-safe | The swallowed best-effort hook; the practice endpoint (Phase 4) |
| `lmsuser` | Learner field validation only | All identity synchronisation (Auth0, Better Auth), password handling, login-id generation, account activation side effects |
| `eventlog` | Append-only refusal of ORM and admin writes; idempotent append | Raw insert bypass replaced by the scoped trusted context; HTTP capture (Phase 4) |

## Record scope summary

Practice sets, items and attempts: owner Student only; no Tutor access (none is catalogued). Learner profile: the owner (own read and own update of safe fields), and Tutors of a class the owner is enrolled in, through a safe projection only. Enrolment and event log: no human access at all. Details: `docs/contract-gaps/lms-domain-record-scope.md`.

## Compatibility, restart and rollback

- Compatibility: new tables and link tables only; IdamBox User rows are referenced, never altered by these rules.
- Restart: one backend restart per landing plan.
- Rollback: before LMS rows exist, revert and restart. After rows exist, types are never unregistered (D-02). The event log is append-only by design; no rollback deletes audit rows.

## Tests that prove this record

| Test file | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-practice.integration.test.ts` | 03-09 | Keys derive from relations; cross-owner attempt and foreign sourceAnswer refused; empty set valid; stable item order; atomic, idempotent, lost-update-free mastery on both engines |
| `apps/backend/tests/lms-domain-practice.unit.test.ts` | 03-09 | `computeMasteryUpdate` behaviour and ported vectors; no framework import |
| `apps/backend/tests/lms-domain-people.integration.test.ts` | 03-10 | One profile per IdamBox User; immutable user; IdamBox User schema unchanged; enrolment defaults to PENDING; idempotent append; all 30 types present |
| `apps/backend/tests/lms-domain-people.unit.test.ts` | 03-10 | Profile, enrolment-transition and append-only rules |
| `apps/backend/tests/lms-domain-invariants.integration.test.ts` | 03-09, 03-10 | Set, item, profile-user and dedupe keys on both engines; collision and race cases |
