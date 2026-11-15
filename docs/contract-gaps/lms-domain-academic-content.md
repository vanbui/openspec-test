# LMS domain model: academic structure and class content

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

Exact schemas, inverse landing, rules and tests for the nine academic types and the four class-content types (DOM-02, DOM-03): `lms-level`, `lms-subject`, `lms-subject-level`, `lms-academic-period`, `lms-campus`, `lms-strand`, `lms-knowledge-point`, `lms-class`, `lms-module`, `lms-announcement`, `lms-material`, `lms-class-recording`, `lms-homework-video`. Every source attribute of the corresponding source types (`level`, `subject`, `subject-level`, `academic-period`, `campus`, `strand`, `knowledgepoint`, `class`, `module`, `announcement`, `material`, `classrecording`, `homeworkvideo`) is resolved below (P3-05). Field-level dispositions follow `.planning/workstreams/lms/phases/03-lms-domain-model/03-SOURCE-DISPOSITIONS.md`; where this record differs, the difference is stated.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | No CSRM schema, route, policy or seed changes. The shared backend boots 13 more registered types; the CSRM authorization matrix, E2E and Phase 8 performance gate must stay green at every plan (D-21). | Additive tables only. |
| lms | Gains the academic and content model with `lms_` tables, draft and publish disabled, no routes, controllers or services. | New. |
| iam | `lms-class.students` and `lms-class.tutors` are one-way many-to-many relations to `api::idambox-user.idambox-user`: two new join tables reference IdamBox User rows, and the IdamBox User schema gains no attribute (NO_CHANGE). Identity, account status and subjects stay platform-owned. | IdamBox User deletes must keep working: join rows are removed with the user by the framework; no LMS rule blocks a user delete in Phase 3. |

## Conventions for every schema in this record

- `kind: "collectionType"`, `options.draftAndPublish: false`, `pluginOptions: {}`, UID `api::<singularName>.<singularName>`, `collectionName` `lms_<plural>`.
- Directory: only `apps/backend/src/api/<name>/content-types/<name>/schema.json`. No `routes`, `controllers`, `services` or `lifecycles.ts` file (P3-07; domain rules live in `src/lms/` and run through the registrar).
- Registered whatever `IDAMBOX_APP_LMS_ENABLED` or `IDAMBOX_SEED_LMS` say (D-02). Never unregistered once LMS rows exist.
- Media attributes are upload relations through the shared private provider registered by `registerPrivateStorage` (Phase 2) and carry `"private": true`; no public URL, no provider call, no new storage setting.
- Server-derived keys: `"type": "string"`, `"private": true`, `"maxLength": 255`, `"column": { "notNullable": true }`, hidden in the admin edit view (`pluginOptions.content-manager.visible: false`). They are never client input; the uniqueness is a physical unique index created by `ensureLmsDatabaseInvariants` (see `docs/contract-gaps/lms-domain-invariants-indexes.md`).
- `required` on a relation is declarative; the effective-relation rules below enforce it on create, partial update, parent-side edit and bulk write.

## Inverse landing table

A schema is transcribed in its landing plan with every attribute **except** the inverse attributes listed here, which the named later plan adds (so no relation ever targets an unregistered type).

| Schema | Lands in | Attributes added later |
|---|---|---|
| `apps/backend/src/api/lms-level/content-types/lms-level/schema.json` | 03-02 Task 1 | none |
| `apps/backend/src/api/lms-subject/content-types/lms-subject/schema.json` | 03-02 Task 1 | none |
| `apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json` | 03-02 Task 1 | `classes` (03-04 Task 1) |
| `apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json` | 03-03 Task 1 | `classes` (03-04 Task 1) |
| `apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json` | 03-03 Task 1 | `learnerProfiles` (03-10 Task 1) |
| `apps/backend/src/api/lms-strand/content-types/lms-strand/schema.json` | 03-03 Task 1 | none |
| `apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json` | 03-03 Task 1 | `questions` (03-07 Task 2), `answers` (03-08 Task 1) |
| `apps/backend/src/api/lms-class/content-types/lms-class/schema.json` | 03-04 Task 1 | `announcements` (03-05 Task 1) |
| `apps/backend/src/api/lms-module/content-types/lms-module/schema.json` | 03-04 Task 1 | `materials` (03-05 Task 1), `classRecordings` and `homeworkVideos` (03-05 Task 2), `writingHomeworks` (03-06 Task 1), `onlineTests` (03-07 Task 1) |
| `apps/backend/src/api/lms-announcement/content-types/lms-announcement/schema.json` | 03-05 Task 1 | none |
| `apps/backend/src/api/lms-material/content-types/lms-material/schema.json` | 03-05 Task 1 | none |
| `apps/backend/src/api/lms-class-recording/content-types/lms-class-recording/schema.json` | 03-05 Task 2 | none |
| `apps/backend/src/api/lms-homework-video/content-types/lms-homework-video/schema.json` | 03-05 Task 2 | none |

Every landing or inverse edit regenerates `apps/backend/types/generated/contentTypes.d.ts` with `pnpm --dir apps/backend strapi ts:generate-types` (tool output, never hand-written; if the executor cannot run it, the regeneration is handed to the orchestrator explicitly).

## Final schemas

Each block is the complete final `schema.json` (two-space indentation, LF, trailing newline).

### lms-level (source `level`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_levels",
  "info": { "singularName": "lms-level", "pluralName": "lms-levels", "displayName": "LMS Level", "description": "School grade level, for example Grade 3" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string", "required": true, "unique": true },
    "value": { "type": "integer", "required": true, "unique": true },
    "subjectLevels": { "type": "relation", "relation": "oneToMany", "target": "api::lms-subject-level.lms-subject-level", "mappedBy": "level" }
  }
}
```

Source rows: `name` retained (required, unique); `value` retained (required, unique); `subjectLevels` retained, retargeted. Physical keys: `lms_levels_name_uq`, `lms_levels_value_uq`. Identity (`name`, `value`) is immutable after create (source level lifecycle). Delete refused while subject-levels reference it.

### lms-subject (source `subject`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_subjects",
  "info": { "singularName": "lms-subject", "pluralName": "lms-subjects", "displayName": "LMS Subject", "description": "Curriculum subject, for example Maths" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string", "required": true, "unique": true },
    "displayOrder": { "type": "integer" },
    "subjectLevels": { "type": "relation", "relation": "oneToMany", "target": "api::lms-subject-level.lms-subject-level", "mappedBy": "subject" }
  }
}
```

Source rows: `name` retained; `displayOrder` retained (nullable, ordering only); `subjectLevels` retained. Physical key `lms_subjects_name_uq`. `name` immutable after create. Delete refused while subject-levels or strands reference it. Strands relate to a subject one-way, so the subject has no `strands` attribute (source semantics).

### lms-subject-level (source `subject-level`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_subject_levels",
  "info": { "singularName": "lms-subject-level", "pluralName": "lms-subject-levels", "displayName": "LMS Subject Level", "description": "A subject at one level; the grain of classes, knowledge points and practice" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "displayName": { "type": "string" },
    "uniqueKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "subject": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject.lms-subject", "inversedBy": "subjectLevels", "required": true },
    "level": { "type": "relation", "relation": "manyToOne", "target": "api::lms-level.lms-level", "inversedBy": "subjectLevels", "required": true },
    "classes": { "type": "relation", "relation": "oneToMany", "target": "api::lms-class.lms-class", "mappedBy": "subjectLevel" }
  }
}
```

Source rows: `displayName` retained (optional label, not identity); `uniqueKey` retained, now never null; `subject`, `level`, `classes` retained, retargeted. Key: `subjectLevelKey(subjectDocumentId, levelDocumentId)` returns `` `${subjectDocumentId}:${levelDocumentId}` ``, derived on create from the effective relations; a supplied value that differs is refused (`LMS_FORGED_KEY`); a missing subject or level is refused (`LMS_REQUIRED_RELATION`); changing subject or level after create is refused (`LMS_IMMUTABLE_IDENTITY`). Physical key `lms_subject_levels_unique_key_uq`. Delete refused while classes, knowledge points, entrance tests or question sets reference it.

### lms-academic-period (source `academic-period`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_academic_periods",
  "info": { "singularName": "lms-academic-period", "pluralName": "lms-academic-periods", "displayName": "LMS Academic Period", "description": "A term or holiday of a school year" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string" },
    "year": { "type": "integer", "required": true },
    "periodType": { "type": "enumeration", "enum": ["TERM", "HOLIDAY"], "required": true },
    "sequence": { "type": "integer", "required": true },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "classes": { "type": "relation", "relation": "oneToMany", "target": "api::lms-class.lms-class", "mappedBy": "academicPeriod" }
  }
}
```

Source rows: `displayName` renamed `name` and server-derived (`"<year> Term <sequence>"` for TERM, `"<year> Holiday <sequence>"` for HOLIDAY; a supplied differing value is refused with `LMS_FORGED_KEY`); `year`, `sequence` retained; `type` renamed `periodType` with translation `Term`→`TERM`, `Holiday`→`HOLIDAY`; `startDate`, `endDate` retained as datetime (the draft's LocalDate narrowing is declined, flagged F-04); `classes` retained. Identity (`year`, `periodType`, `sequence`) is immutable after create and unique on both engines (`lms_academic_periods_identity_uq` on the metadata-resolved `year`, `period_type`, `sequence` columns). Delete refused while classes reference it.

### lms-campus (source `campus`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_campuses",
  "info": { "singularName": "lms-campus", "pluralName": "lms-campuses", "displayName": "LMS Campus", "description": "Teaching campus" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string", "required": true },
    "code": { "type": "string", "maxLength": 32 },
    "learnerProfiles": { "type": "relation", "relation": "oneToMany", "target": "api::lms-learner-profile.lms-learner-profile", "mappedBy": "campus" }
  }
}
```

Source rows: `name` retained (required; the draft's uniqueness is declined, F-04); `code` retained as an optional stable reference key: trimmed, unique when present (`lms_campuses_code_uq`; null allowed many times on both engines), immutable once set; the source auto-assignment and login-id prefix generator are dropped (they served the obsolete identity scheme, P3-09); source `lmsUsers` inverse replaced by `learnerProfiles` (inverse of the learner profile's campus). Enrolment's campus relation is one-way and adds no attribute here. Delete refused while learner profiles or enrolments reference it.

### lms-strand (source `strand`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_strands",
  "info": { "singularName": "lms-strand", "pluralName": "lms-strands", "displayName": "LMS Strand", "description": "Curriculum strand within a subject" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string", "required": true, "maxLength": 200, "column": { "notNullable": true } },
    "uniqueKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "subject": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject.lms-subject", "required": true }
  }
}
```

Source rows: all three retained. Key: `strandKey(subjectDocumentId, name)` returns `` `${subjectDocumentId}:${normaliseStrandName(name)}` `` where normalisation is NFC, trim, collapse internal whitespace to one space, lower-case, and refuses an empty result; the key is at most 255 characters. Ported by intent with the source test vectors (`$LMS_SOURCE/apps/backend/src/services/strand-unique-key.ts`). Recomputed when `name` changes; `subject` is immutable after create; a supplied differing key is refused. Physical key `lms_strands_unique_key_uq`. Delete refused while knowledge points reference it.

### lms-knowledge-point (source `knowledgepoint`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_knowledge_points",
  "info": { "singularName": "lms-knowledge-point", "pluralName": "lms-knowledge-points", "displayName": "LMS Knowledge Point", "description": "Curriculum knowledge point with a canonical code" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "description": { "type": "text" },
    "code": { "type": "string", "required": true, "maxLength": 40, "column": { "notNullable": true } },
    "subjectLevel": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject-level.lms-subject-level", "required": true },
    "strand": { "type": "relation", "relation": "manyToOne", "target": "api::lms-strand.lms-strand", "required": true },
    "questions": { "type": "relation", "relation": "manyToMany", "target": "api::lms-online-test-question.lms-online-test-question", "mappedBy": "knowledgePoints" },
    "answers": { "type": "relation", "relation": "manyToMany", "target": "api::lms-online-test-answer.lms-online-test-answer", "mappedBy": "knowledgePoints" }
  }
}
```

Source rows: all seven retained (the draft's description-only shape is declined: `title` is the curriculum label). Code rule, ported by intent with the source vectors (`$LMS_SOURCE/apps/backend/src/services/knowledge-point-code.ts` and `.vectors.ts`): trim and collapse ASCII whitespace only, refuse any character outside `[A-Za-z0-9-]` before upper-casing, then upper-case; a create must be a business code `^G[0-9]+-[A-Z]+-[0-9]+$`; the grade in the code equals the effective subject-level's level `value`. There is no legacy data, so the source's `LEGACY-` form is not accepted. `code` and `subjectLevel` are immutable after create; `strand` may change only within the subject of the subject-level. A strand whose subject differs from the subject-level's subject is refused with `LMS_RELATION_MISMATCH`, evaluated on the effective state (a partial update of either side loads the other). Missing subject-level or strand is refused. Physical key `lms_knowledge_points_code_uq`. Delete refused while questions, answers or question attempts reference it.

### lms-class (source `class`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_classes",
  "info": { "singularName": "lms-class", "pluralName": "lms-classes", "displayName": "LMS Class", "description": "A class of one subject-level in one academic period" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "className": { "type": "string", "required": true },
    "description": { "type": "string" },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "zoomLink": { "type": "string", "private": true },
    "classDayTime": { "type": "string" },
    "coverImage": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["images", "files"], "private": true },
    "subjectLevel": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject-level.lms-subject-level", "inversedBy": "classes", "required": true },
    "academicPeriod": { "type": "relation", "relation": "manyToOne", "target": "api::lms-academic-period.lms-academic-period", "inversedBy": "classes", "required": true },
    "students": { "type": "relation", "relation": "manyToMany", "target": "api::idambox-user.idambox-user" },
    "tutors": { "type": "relation", "relation": "manyToMany", "target": "api::idambox-user.idambox-user" },
    "modules": { "type": "relation", "relation": "oneToMany", "target": "api::lms-module.lms-module", "mappedBy": "lmsClass" },
    "announcements": { "type": "relation", "relation": "manyToMany", "target": "api::lms-announcement.lms-announcement", "mappedBy": "classes" }
  }
}
```

Source rows: `className`, `description`, `startDate`, `endDate`, `classDayTime`, `coverImage`, `subjectLevel`, `academicPeriod`, `modules`, `announcements` retained; `zoomLink` retained and marked private (member-only; the projection in `docs/contract-gaps/lms-domain-record-scope.md` is the control); the mixed `lmsUsers` membership is **replaced** by `students` and `tutors`, both one-way many-to-many to IdamBox User, with no membership entity (P3-06). Rules: required effective `subjectLevel` and `academicPeriod` on create and every update; `startDate` must not be after `endDate` when both are set; the same IdamBox User may not be in both `students` and `tutors` of one class (`LMS_MEMBERSHIP_CONFLICT`), evaluated on the effective sets after `connect`, `disconnect` and `set`; delete refused while modules exist. Membership confers no operation: operations come only from Role grants (D-25, D-26). The two join tables are read from `strapi.db.metadata`, never guessed.

### lms-module (source `module`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_modules",
  "info": { "singularName": "lms-module", "pluralName": "lms-modules", "displayName": "LMS Module", "description": "A lesson or test module of a class" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "description": { "type": "string" },
    "moduleType": { "type": "enumeration", "enum": ["LESSON", "TEST"], "default": "LESSON", "required": true, "column": { "notNullable": true } },
    "assessmentType": { "type": "enumeration", "enum": ["PRACTICE", "TERM", "MOCK"] },
    "orderIndex": { "type": "integer", "required": true },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "lmsClass": { "type": "relation", "relation": "manyToOne", "target": "api::lms-class.lms-class", "inversedBy": "modules", "required": true },
    "classRecordings": { "type": "relation", "relation": "oneToMany", "target": "api::lms-class-recording.lms-class-recording", "mappedBy": "module" },
    "materials": { "type": "relation", "relation": "oneToMany", "target": "api::lms-material.lms-material", "mappedBy": "module" },
    "writingHomeworks": { "type": "relation", "relation": "oneToMany", "target": "api::lms-writing-homework.lms-writing-homework", "mappedBy": "module" },
    "homeworkVideos": { "type": "relation", "relation": "oneToMany", "target": "api::lms-homework-video.lms-homework-video", "mappedBy": "module" },
    "onlineTests": { "type": "relation", "relation": "oneToMany", "target": "api::lms-online-test.lms-online-test", "mappedBy": "module" }
  }
}
```

Source rows: `title`, `description`, `orderIndex`, `startDate`, `endDate` and the five content inverses retained; `type` renamed `moduleType` (`lesson`/`test` to `LESSON`/`TEST`, default `LESSON`); `assessmentType` translated; `class` renamed `lmsClass` (required parent). Rules: required effective `lmsClass`; `assessmentType` must be null unless `moduleType` is `TEST` (`LMS_FIELD_INVALID`); `startDate` not after `endDate`; delete refused while any content, homework or test references it.

### lms-announcement (source `announcement`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_announcements",
  "info": { "singularName": "lms-announcement", "pluralName": "lms-announcements", "displayName": "LMS Announcement", "description": "Class announcement for an audience and time window" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "body": { "type": "text" },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "targetAudience": { "type": "enumeration", "enum": ["STUDENTS", "TUTORS", "ALL"], "required": true },
    "image": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["images"], "private": true },
    "classes": { "type": "relation", "relation": "manyToMany", "target": "api::lms-class.lms-class", "inversedBy": "announcements" }
  }
}
```

Source rows: `title`, `startDate`, `endDate`, `image`, `classes` retained; `bodyText` renamed `body`; `targetAudience` translated (`STUDENTS_ONLY`→`STUDENTS`, `TUTOR_ONLY`→`TUTORS`, `EVERYONE`→`ALL`). Rules: `startDate` not after `endDate` when both are set; `targetAudience` accepts only the three stored values. An announcement with no class is **accepted** (source semantics) and is reachable by no human caller, because record scope requires class membership.

### lms-material (source `material`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_materials",
  "info": { "singularName": "lms-material", "pluralName": "lms-materials", "displayName": "LMS Material", "description": "PDF material of a module" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "description": { "type": "string" },
    "pdf": { "type": "media", "multiple": false, "required": true, "allowedTypes": ["files"], "private": true },
    "module": { "type": "relation", "relation": "manyToOne", "target": "api::lms-module.lms-module", "inversedBy": "materials", "required": true }
  }
}
```

Source rows: `description`, `pdf`, `module` retained; `title` is the draft addition (required; no imported rows need a backfill). Rule: required effective module.

### lms-class-recording (source `classrecording`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_class_recordings",
  "info": { "singularName": "lms-class-recording", "pluralName": "lms-class-recordings", "displayName": "LMS Class Recording", "description": "Recorded class video of a module" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "description": { "type": "text" },
    "videoFile": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["videos"], "private": true },
    "videoProviderId": { "type": "string" },
    "videoEmbedUrl": { "type": "string" },
    "videoThumbnailUrl": { "type": "string" },
    "videoDuration": { "type": "integer" },
    "uploadDate": { "type": "datetime" },
    "uploadStatus": { "type": "enumeration", "enum": ["PENDING", "UPLOADING", "READY", "FAILED"] },
    "module": { "type": "relation", "relation": "manyToOne", "target": "api::lms-module.lms-module", "inversedBy": "classRecordings", "required": true }
  }
}
```

### lms-homework-video (source `homeworkvideo`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_homework_videos",
  "info": { "singularName": "lms-homework-video", "pluralName": "lms-homework-videos", "displayName": "LMS Homework Video", "description": "Homework walkthrough video of a module" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "description": { "type": "text" },
    "videoFile": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["videos"], "private": true },
    "videoProviderId": { "type": "string" },
    "videoEmbedUrl": { "type": "string" },
    "videoThumbnailUrl": { "type": "string" },
    "videoDuration": { "type": "integer" },
    "uploadDate": { "type": "datetime" },
    "uploadStatus": { "type": "enumeration", "enum": ["PENDING", "UPLOADING", "READY", "FAILED"] },
    "module": { "type": "relation", "relation": "manyToOne", "target": "api::lms-module.lms-module", "inversedBy": "homeworkVideos", "required": true }
  }
}
```

Video source rows (both types): `title`, `description`, `videoFile`, `videoDuration`, `uploadDate`, `module` retained; `vimeoVideoId`, `vimeoEmbedUrl`, `vimeoThumbnailUrl` renamed provider-neutral `videoProviderId`, `videoEmbedUrl`, `videoThumbnailUrl`; `uploadStatus` translated (`COMPLETED`→`READY`). No upload subscriber, provider adapter, signed URL or video operation exists in this phase (Phase 4, D-19). Rule: required effective module.

## Rules and their modules

| Module | Plan | Rules |
|---|---|---|
| `apps/backend/src/lms/model/reference.ts` | 03-02, 03-03 | `subjectLevelKey()`, strand key, KP code canonicalisation, derived academic period name; identity immutability for level, subject, subject-level, academic period, strand subject, KP code and subject-level; same-subject KP guard; campus code uniqueness and immutability; dependant-delete guards for level, subject, subject-level, strand, academic period and campus |
| `apps/backend/src/lms/model/class.ts` | 03-04 | Required class and module parents; parent-side guards on `lms-subject-level.classes`, `lms-academic-period.classes` and `lms-class.modules`; membership conflict; module assessment type; date windows; class delete guard |
| `apps/backend/src/lms/model/effective-relations.ts` | 03-04 | `effectiveRelationIds(current, input)`: omitted keeps the current set; `null` or `[]` empties it; an array of documentId strings or `{ documentId }` objects replaces it; `{ set }` replaces; `{ connect, disconnect }` applies both (connecting a present id and disconnecting an absent id are no-ops); numeric ids and unknown shapes are refused with `LMS_RELATION_INPUT_INVALID`. Pure; no Strapi import |
| `apps/backend/src/lms/model/content.ts` | 03-05 | Required module for material, recording and video (create, partial update and parent-side `module.materials`, `module.classRecordings`, `module.homeworkVideos` edits); announcement window and audience; module delete guard extension. No video, mail or storage side effect |

Parent-side guard: an update of a parent that would leave a child without its required parent (setting `classes` to `[]`, disconnecting a class, setting `modules` to `[]`) is refused with `LMS_REQUIRED_RELATION`, whichever side of the relation the write names. Bulk writes are refused through database lifecycle guards (`beforeCreateMany`, `beforeUpdateMany`, `beforeDeleteMany`) on every UID in this record. Error codes and the registrar are defined in `docs/contract-gaps/lms-domain-invariants-indexes.md`.

## Source lifecycles covered here (P3-09)

| Source lifecycle | Retained | Dropped or deferred |
|---|---|---|
| `level` | Immutable identity, dependant-delete and bulk guards | Legacy data repair |
| `subject` | Immutable name, dependant-delete and bulk guards | Legacy data repair |
| `subject-level` | Derived key, effective parents, immutable identity, inverse unlink and delete guards | Null-key backfill and legacy repair |
| `strand` | Derived key, immutable subject, delete guard | Reserved-id migration (seed uses deterministic keys instead) |
| `knowledgepoint` | Code canonicalisation, immutability, same-subject and grade-in-code rules, delete and bulk guards | `LEGACY-` codes, legacy backfills |
| `campus` | Code uniqueness and immutability | Code auto-assignment and login-id prefix |
| Document middleware `required-relation-middleware` | Required-relation guard for the LMS UIDs above, on 5.51 input shapes | Any global bypass flag |

## Record scope summary

Reference types (level, subject, subject-level, academic period, strand, knowledge point, campus) are readable by any admitted active LMS caller through safe reference fields. Class, module, material, recording, video and announcement access requires class membership through `lms-class.students` (Student branch) or `lms-class.tutors` plus an explicit Tutor Role (Tutor branch); announcements also need a matching audience and an open window; `zoomLink` only for members. Exact operations, filters, predicates and projections are in `docs/contract-gaps/lms-domain-record-scope.md`. No operation exists in this phase: no route, controller or service is added for any type here.

## Compatibility, restart and rollback

- Compatibility: new tables only; CSRM and IAM tables, routes and seeds unchanged. IdamBox User gains two join tables pointing at it and no attribute.
- Restart: each landing plan needs one backend restart (schema sync creates the tables and join tables). A second boot changes nothing.
- Rollback: before LMS rows exist, revert the plan's commit and restart; schema sync then drops the empty tables. After LMS rows exist, types are never unregistered (D-02): fixes go forward through a new reviewed batch.

## Tests that prove this record

| Test file | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-reference.integration.test.ts` | 03-02, 03-03 | Reference types registered with LMS on and off; derived keys; forged key, missing parent and identity change refused; CSRM write passes the registrar untouched; no LMS route; datetime round-trip |
| `apps/backend/tests/lms-domain-reference.unit.test.ts` | 03-03 | Pure key, code and same-subject rules with the ported vectors |
| `apps/backend/tests/lms-domain-class.integration.test.ts` | 03-04 | Separate students and tutors; required parents; IdamBox User schema unchanged; parent-side unlink refused on real documents |
| `apps/backend/tests/lms-domain-relations.unit.test.ts` | 03-04 | Every relation input shape against `effectiveRelationIds` |
| `apps/backend/tests/lms-domain-content.integration.test.ts` | 03-05 | Content types registered on and off; announcement on two classes; private media through the local private provider; provider-neutral video fields; `COMPLETED` refused |
| `apps/backend/tests/lms-domain-content.unit.test.ts` | 03-05 | Required module, audience values, window order |
| `apps/backend/tests/lms-domain-model.unit.test.ts` | 03-02..03-10 | Static schema invariants over every present schema |
| `apps/backend/tests/lms-domain-invariants.integration.test.ts` | 03-02, 03-03 | Physical keys on both engines, duplicate boot refused, race-safe creates |
