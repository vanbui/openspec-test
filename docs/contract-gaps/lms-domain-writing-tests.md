# LMS domain model: writing homework, online tests, components and text custom fields

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

Exact schemas, components, custom-field registration, rules and tests for the four writing types and the seven online-test types (DOM-04, DOM-05): `lms-writing-homework`, `lms-criterion`, `lms-writing-submission`, `lms-writing-ai-settings` (single type), `lms-online-test`, `lms-online-test-passage`, `lms-online-test-question`, `lms-online-test-attempt`, `lms-online-test-answer`, `lms-online-test-assignment`, `lms-exam-attempt-token`; the components `lms.rubric-tier` and `lms.test-option`; and the two storage custom fields `global::math-markdown` and `global::math-markdown-inline`. Every source attribute of `writinghomework`, `criterion`, `writinghomeworksubmission`, `writinghomeworkai`, `onlinetest`, `onlinetestpassage`, `onlinetestquestion`, `onlinetestsubmission`, `onlinetestanswer`, `onlinetestassignment` and the components `rubric.tier` and `onlinetest.option` is resolved below (P3-05).

Conventions are those of `docs/contract-gaps/lms-domain-academic-content.md` (lms_ collections, draft and publish off, schema-only directories, private media, server-derived keys, registered regardless of flags, never unregistered once rows exist).

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | No CSRM change. Two server-side custom fields are registered in the shared backend's `register()`; they add no admin input component and no package, and CSRM schemas do not use them. The CSRM authorization matrix, E2E and Phase 8 performance gate stay green at every plan. | Additive. |
| lms | Gains the writing and online-test model, both components and text storage for math-markdown content. No mark can be released, no exam token issued or redeemed, no grading or marking job dispatched in this phase. | New. |
| iam | Submissions, attempts, assignments, practice owners and release actors relate one-way to `api::idambox-user.idambox-user`; the IdamBox User schema is unchanged. `aiDraftJob` relates one-way to the platform job `api::idambox-job.idambox-job`, whose schema is unchanged (NO_CHANGE) and whose worker registry is not extended (the writing feedback handler is Phase 7). | Join tables point at platform rows only. |

## Text custom fields: the D-18 reconciliation (flagged decision F-01)

The source registers two custom fields and uses them on question body, explanation, passage body and option text: `{ name: 'math-markdown', type: 'text' }` and `{ name: 'math-markdown-inline', type: 'text' }`. The installed framework refuses to boot a schema that references an unregistered custom field (`Could not find Custom Field`). D-18 places the authoring and import UI in a later phase, so Phase 3 registers the **smallest storage-compatible form**:

```ts
strapi.customFields.register([
  { name: 'math-markdown', type: 'text' },
  { name: 'math-markdown-inline', type: 'text' },
]);
```

- Registered in `apps/backend/src/lms/register.ts` by `registerLmsModel(strapi)`, as its first statement, unconditionally (never behind `IDAMBOX_APP_LMS_ENABLED` or `IDAMBOX_SEED_LMS`), in `register()` of the backend before content types are validated. Plan 03-07 Task 1 adds it.
- Server-side definitions only: no `plugin`, no admin `inputSize`/component registration, no editor, renderer, parser, DOCX extension or new dependency. The admin shows the field with the framework's fallback for a custom field without an input component; authoring the content is deferred.
- Storage is `text`: content round-trips byte-identical (tested with a long multi-line body).
- The operator must approve this reading of D-18 explicitly: storage registered now, unconditionally; the admin input arrives with the authoring phase.

## Inverse landing table

| Schema or component | Lands in | Attributes added later |
|---|---|---|
| `apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json` | 03-06 Task 1 | `criteria` (03-06 Task 2) |
| `apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json` | 03-06 Task 1 | none |
| `apps/backend/src/components/lms/rubric-tier.json` | 03-06 Task 2 | none |
| `apps/backend/src/api/lms-criterion/content-types/lms-criterion/schema.json` | 03-06 Task 2 | none |
| `apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json` | 03-06 Task 2 | none |
| `apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json` | 03-07 Task 1 | `questions` (03-07 Task 2), `attempts` (03-08 Task 1) |
| `apps/backend/src/api/lms-online-test-passage/content-types/lms-online-test-passage/schema.json` | 03-07 Task 1 | none |
| `apps/backend/src/components/lms/test-option.json` | 03-07 Task 2 | none |
| `apps/backend/src/api/lms-online-test-question/content-types/lms-online-test-question/schema.json` | 03-07 Task 2 | none |
| `apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json` | 03-08 Task 1 | none |
| `apps/backend/src/api/lms-online-test-answer/content-types/lms-online-test-answer/schema.json` | 03-08 Task 1 | none |
| `apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json` | 03-08 Task 2 | none |
| `apps/backend/src/api/lms-exam-attempt-token/content-types/lms-exam-attempt-token/schema.json` | 03-08 Task 2 | none |

Inverses these plans add to schemas of the academic record: `lms-module.writingHomeworks` (03-06 Task 1), `lms-module.onlineTests` (03-07 Task 1), `lms-knowledge-point.questions` (03-07 Task 2), `lms-knowledge-point.answers` (03-08 Task 1). Every landing regenerates `apps/backend/types/generated/contentTypes.d.ts`, and component landings also `apps/backend/types/generated/components.d.ts` (tool output only).

## Components

### lms.rubric-tier (source `rubric.tier`)

`apps/backend/src/components/lms/rubric-tier.json`:

```json
{
  "collectionName": "components_lms_rubric_tiers",
  "info": { "displayName": "Rubric tier", "description": "One scored level of a writing criterion" },
  "options": {},
  "attributes": {
    "points": { "type": "integer", "required": true },
    "description": { "type": "text", "required": true }
  }
}
```

### lms.test-option (source `onlinetest.option`)

`apps/backend/src/components/lms/test-option.json`:

```json
{
  "collectionName": "components_lms_test_options",
  "info": { "displayName": "Test option", "description": "One answer option of an online test question" },
  "options": {},
  "attributes": {
    "text": { "type": "customField", "customField": "global::math-markdown-inline", "required": false },
    "image": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["images"], "private": true },
    "isCorrect": { "type": "boolean", "default": false, "private": true }
  }
}
```

Source rows: `points`, `description` (tier) and `text`, `image`, `isCorrect` (option) retained; the option text keeps the inline math-markdown field (the draft's plain text narrowing is declined, F-04); `isCorrect` is the answer key and is private (never in a Student pre-submit projection).

## Final schemas: writing

### lms-writing-homework (source `writinghomework`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_writing_homeworks",
  "info": { "singularName": "lms-writing-homework", "pluralName": "lms-writing-homeworks", "displayName": "LMS Writing Homework", "description": "Writing task of a module" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string", "required": true },
    "writingType": { "type": "string" },
    "promptText": { "type": "text", "required": true },
    "promptImage": { "type": "media", "multiple": false, "required": false, "allowedTypes": ["images"], "private": true },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "dueDate": { "type": "datetime" },
    "criteria": { "type": "relation", "relation": "manyToMany", "target": "api::lms-criterion.lms-criterion", "inversedBy": "writingHomeworks" },
    "module": { "type": "relation", "relation": "manyToOne", "target": "api::lms-module.lms-module", "inversedBy": "writingHomeworks", "required": true },
    "submissions": { "type": "relation", "relation": "oneToMany", "target": "api::lms-writing-submission.lms-writing-submission", "mappedBy": "writingHomework" }
  }
}
```

Source rows: `title`, `promptText`, `promptImage`, `startDate`, `endDate` (access-window end, distinct from `dueDate`), `dueDate`, `criteria`, `module` retained; `writingHomeworkSubmissions` renamed `submissions` (inverse only); `writingType` is the draft addition (free string, no invented enum). Rules: required effective module; `startDate` not after `endDate`; delete refused while submissions exist.

### lms-criterion (source `criterion`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_criteria",
  "info": { "singularName": "lms-criterion", "pluralName": "lms-criteria", "displayName": "LMS Criterion", "description": "Writing rubric criterion with scored tiers" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "name": { "type": "string", "required": true },
    "description": { "type": "text" },
    "tiers": { "type": "component", "component": "lms.rubric-tier", "repeatable": true, "required": true },
    "writingHomeworks": { "type": "relation", "relation": "manyToMany", "target": "api::lms-writing-homework.lms-writing-homework", "mappedBy": "criteria" }
  }
}
```

Source rows: `name`, `tiers` (retargeted `rubric.tier`→`lms.rubric-tier`), `writingHomeworks` retained; `description` is the draft addition. Rule: at least one tier, and every tier has `points` and `description`, checked on the full effective component list on create and update.

### lms-writing-submission (source `writinghomeworksubmission`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_writing_submissions",
  "info": { "singularName": "lms-writing-submission", "pluralName": "lms-writing-submissions", "displayName": "LMS Writing Submission", "description": "A Student's writing for a homework, with advisory drafts and Tutor marking" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "submissionText": { "type": "text", "required": true },
    "submissionStatus": { "type": "enumeration", "enum": ["DRAFT", "SUBMITTED"], "default": "DRAFT", "required": true },
    "submittedAt": { "type": "datetime" },
    "aiDraftFeedback": { "type": "text", "private": true },
    "aiDraftCorrection": { "type": "text", "private": true },
    "aiDraftRubric": { "type": "text", "private": true },
    "aiRequestedAt": { "type": "datetime", "private": true },
    "aiDraftJob": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-job.idambox-job", "private": true },
    "tutorFeedback": { "type": "text", "private": true },
    "tutorCorrection": { "type": "text", "private": true },
    "tutorRubric": { "type": "text", "private": true },
    "finalScore": { "type": "integer", "min": 0, "private": true },
    "markedAt": { "type": "datetime" },
    "published": { "type": "boolean", "default": false, "required": true },
    "releasedAt": { "type": "datetime" },
    "publishedBy": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "private": true },
    "writingHomework": { "type": "relation", "relation": "manyToOne", "target": "api::lms-writing-homework.lms-writing-homework", "inversedBy": "submissions", "required": true },
    "student": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true }
  }
}
```

Source rows: `submissionText`, `submittedAt`, `tutorFeedback`, `tutorCorrection`, `tutorRubric`, `finalScore`, `markedAt`, `aiRequestedAt`, `writingHomework`, `student` (retargeted to IdamBox User, one-way), `published` retained; `status` renamed `submissionStatus` (`draft`/`submitted`→`DRAFT`/`SUBMITTED`); `aiFeedback`, `aiCorrection`, `aiRubric` renamed `aiDraftFeedback`, `aiDraftCorrection`, `aiDraftRubric` (advisory drafts only); `aiJobStatus` and `aiCronAttempts` **dropped**, replaced by the platform job's `status` and `attempts` through `aiDraftJob`; `publishedAt` **replaced** by `releasedAt` because the framework writes `publishedAt` on every row (P3-15, F-02). Additions: `releasedAt`, `publishedBy`, `aiDraftJob`.

Rules (`apps/backend/src/lms/model/writing.ts`):

1. **Release guard (no exception in Phase 3).** A Document Service create or update is refused with `LMS_RELEASE_WRITE_FORBIDDEN` when, after the write, `published` would not be false, `releasedAt` would not be null, or `publishedBy` would not be empty, evaluated on the effective state (so an administrator form that restates `published: false`, `releasedAt: null` and a no-op `publishedBy` is accepted). Database lifecycle guards (`beforeCreate`, `beforeUpdate`, `beforeCreateMany`, `beforeUpdateMany`) refuse any data that sets `published` true, `releasedAt` non-null or links `publishedBy`. The guard has no role or caller test and no trusted bypass or publish helper exists: no code path, admin edit or AI output can release a mark in this phase (D-14).
2. `student` and `writingHomework` are required on create and immutable afterwards.
3. `submissionStatus` `SUBMITTED` requires `submittedAt`; `DRAFT` requires `submittedAt` null.
4. `finalScore`, when set, is an integer of at least 0 (no upper bound: rubric totals vary).
5. Unrelated administrator edits (for example `tutorFeedback`) are accepted and leave release fields untouched.
6. No queue scan, cron, dispatch or worker registration is added (P3-09); `aiDraftJob` is a pointer the Phase 7 handler will set.

### lms-writing-ai-settings (source `writinghomeworkai`, single type)

```json
{
  "kind": "singleType",
  "collectionName": "lms_writing_ai_settings",
  "info": { "singularName": "lms-writing-ai-settings", "pluralName": "lms-writing-ai-settings-entries", "displayName": "LMS Writing AI Settings", "description": "Prompt templates for advisory writing feedback drafts" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "feedbackPrompt": { "type": "text" },
    "rubricPrompt": { "type": "text" },
    "correctionPrompt": { "type": "text" }
  }
}
```

Source rows: all three prompts retained. Placeholders `{writingType}`, `{level}` and `{studentSubmission}` are content and are kept verbatim. Model, temperature and provider come from configuration and are not stored here. Admin-only: no human LMS projection exists.

## Final schemas: online tests

### lms-online-test (source `onlinetest`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_tests",
  "info": { "singularName": "lms-online-test", "pluralName": "lms-online-tests", "displayName": "LMS Online Test", "description": "Module test or entrance test" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "title": { "type": "string" },
    "testType": { "type": "enumeration", "enum": ["MODULE", "ENTRANCE"], "default": "MODULE", "required": true, "column": { "notNullable": true } },
    "deliveryMode": { "type": "enumeration", "enum": ["ONLINE", "OFFLINE"], "default": "ONLINE", "required": true, "column": { "notNullable": true } },
    "answerKeyConfirmedAt": { "type": "datetime", "private": true },
    "durationSeconds": { "type": "integer", "min": 60 },
    "startDate": { "type": "datetime" },
    "endDate": { "type": "datetime" },
    "dueDate": { "type": "datetime" },
    "module": { "type": "relation", "relation": "manyToOne", "target": "api::lms-module.lms-module", "inversedBy": "onlineTests" },
    "subjectLevel": { "type": "relation", "relation": "manyToOne", "target": "api::lms-subject-level.lms-subject-level" },
    "passages": { "type": "relation", "relation": "oneToMany", "target": "api::lms-online-test-passage.lms-online-test-passage", "mappedBy": "onlineTest" },
    "questions": { "type": "relation", "relation": "oneToMany", "target": "api::lms-online-test-question.lms-online-test-question", "mappedBy": "onlineTest" },
    "attempts": { "type": "relation", "relation": "oneToMany", "target": "api::lms-online-test-attempt.lms-online-test-attempt", "mappedBy": "onlineTest" }
  }
}
```

Source rows: `title` (optional, source semantics), `answerKeyConfirmedAt` (protected review marker), `durationSeconds`, `startDate`, `endDate`, `dueDate`, `module`, `subjectLevel` (entrance parent, one-way), `passages`, `questions` retained; `type` renamed `testType`; `deliveryMode` translated; the source inverse `submissions` is renamed `attempts` to follow the attempt type's name. Rules (`apps/backend/src/lms/model/online-test.ts`): a `MODULE` test needs an effective module and no subject-level; an `ENTRANCE` test needs an effective subject-level and no module; `durationSeconds` is null (deliberately untimed, including due-date-only tests) or a positive multiple of 60 (source predicate retained; 0 and negatives refused); `testType` and `deliveryMode` cannot change once the test has questions or attempts; delete refused while questions, passages, attempts or assignments exist.

### lms-online-test-passage (source `onlinetestpassage`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_test_passages",
  "info": { "singularName": "lms-online-test-passage", "pluralName": "lms-online-test-passages", "displayName": "LMS Online Test Passage", "description": "Reading passage shared by questions of one test" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "body": { "type": "customField", "customField": "global::math-markdown" },
    "images": { "type": "media", "multiple": true, "required": false, "allowedTypes": ["images"], "private": true },
    "onlineTest": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test.lms-online-test", "inversedBy": "passages", "required": true }
  }
}
```

Source rows: `body` retained (math-markdown, text storage); `images` retained **multiple** (the draft's single image is declined, F-04); `onlinetest` renamed `onlineTest` (required parent). Rule: required effective test; delete refused while a question references the passage.

### lms-online-test-question (source `onlinetestquestion`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_test_questions",
  "info": { "singularName": "lms-online-test-question", "pluralName": "lms-online-test-questions", "displayName": "LMS Online Test Question", "description": "Single or multiple choice question with options" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "body": { "type": "customField", "customField": "global::math-markdown" },
    "images": { "type": "media", "multiple": true, "required": false, "allowedTypes": ["images"], "private": true },
    "explanation": { "type": "customField", "customField": "global::math-markdown", "private": true },
    "points": { "type": "integer", "default": 1 },
    "answerMode": { "type": "enumeration", "enum": ["SINGLE", "MULTIPLE"], "default": "SINGLE", "required": true },
    "difficulty": { "type": "integer", "min": 1, "max": 5 },
    "order": { "type": "integer" },
    "options": { "type": "component", "component": "lms.test-option", "repeatable": true },
    "onlineTest": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test.lms-online-test", "inversedBy": "questions", "required": true },
    "passage": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-passage.lms-online-test-passage" },
    "knowledgePoints": { "type": "relation", "relation": "manyToMany", "target": "api::lms-knowledge-point.lms-knowledge-point", "inversedBy": "questions" }
  }
}
```

Source rows: `body` (optional; the draft's required is declined, F-04), `images` (multiple), `explanation` (private until result disclosure), `points`, `difficulty`, `order`, `options` (retargeted `onlinetest.option`→`lms.test-option`), `passage`, `knowledgePoints` retained; `questionType` renamed `answerMode` (`single`/`multiple`→`SINGLE`/`MULTIPLE`); `onlinetest` renamed `onlineTest`. Rules: option rules run on the **full effective option list** in a Document Service middleware (database lifecycles see bare component pivots, so they are not used for this): a `SINGLE` question has exactly one correct option, a `MULTIPLE` question at least one, so an empty option list is invalid for both; a partial update that changes only `answerMode` or only `options` is checked against the persisted other side; option order is the stored component order. A question's passage belongs to the same test; every knowledge point belongs to the test's effective subject-level (module test: the module's class subject-level; entrance test: the test's subject-level). `onlineTest` is immutable after create. Delete refused while attempts' answers, set items or practice attempts reference it.

### lms-online-test-attempt (source `onlinetestsubmission`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_test_attempts",
  "info": { "singularName": "lms-online-test-attempt", "pluralName": "lms-online-test-attempts", "displayName": "LMS Online Test Attempt", "description": "One Student's attempt at one online test" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "attemptStatus": { "type": "enumeration", "enum": ["IN_PROGRESS", "SUBMITTED"], "default": "IN_PROGRESS", "required": true },
    "studentTestKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "attemptSource": { "type": "enumeration", "enum": ["ONLINE", "OMR"], "default": "ONLINE", "required": true, "column": { "notNullable": true } },
    "score": { "type": "decimal" },
    "startedAt": { "type": "datetime" },
    "elapsedSeconds": { "type": "integer", "default": 0, "min": 0 },
    "lastResumedAt": { "type": "datetime" },
    "submittedAt": { "type": "datetime" },
    "student": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "onlineTest": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test.lms-online-test", "inversedBy": "attempts", "required": true },
    "answers": { "type": "relation", "relation": "oneToMany", "target": "api::lms-online-test-answer.lms-online-test-answer", "mappedBy": "attempt" }
  }
}
```

Source rows: `score` retained as **decimal** (the draft's Integer is declined, F-04), `startedAt`, `elapsedSeconds` and `lastResumedAt` (pause/resume state, no handler now), `submittedAt`, `student` (retargeted to IdamBox User, one-way), `answers` retained; `status` renamed `attemptStatus`; `submissionSource` renamed `attemptSource` (immutable after create; no Phase 3 path creates OMR attempts); `onlinetest` renamed `onlineTest`; `studentTestKey` retained and now never null (the source nullable hole is closed). Key: `studentTestKey(studentDocumentId, testDocumentId)` returns `` `${studentDocumentId}:${testDocumentId}` ``, derived on create; a supplied differing value is refused (`LMS_FORGED_KEY`); `student` and `onlineTest` are immutable. Physical key `lms_online_test_attempts_student_test_key_uq`; concurrent duplicate starts leave one row and the loser receives `LMS_DUPLICATE_KEY`. No start, resume, submit or grading handler exists in this phase.

### lms-online-test-answer (source `onlinetestanswer`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_test_answers",
  "info": { "singularName": "lms-online-test-answer", "pluralName": "lms-online-test-answers", "displayName": "LMS Online Test Answer", "description": "Answer to one question within one attempt" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "answerKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "selectedOptionIndices": { "type": "json" },
    "selectedOptionTexts": { "type": "json" },
    "correctOptionIndices": { "type": "json", "private": true },
    "correctOptionTexts": { "type": "json", "private": true },
    "isCorrect": { "type": "boolean", "private": true },
    "pointsAwarded": { "type": "integer", "private": true },
    "attempt": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-attempt.lms-online-test-attempt", "inversedBy": "answers", "required": true },
    "question": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-question.lms-online-test-question", "required": true },
    "knowledgePoints": { "type": "relation", "relation": "manyToMany", "target": "api::lms-knowledge-point.lms-knowledge-point", "inversedBy": "answers" }
  }
}
```

Source rows: all retained; `submission` renamed `attempt`; the four JSON snapshots retained (the draft's lossy `selectedOptions` blob is declined); `correctOptionIndices`, `correctOptionTexts`, `isCorrect` and `pointsAwarded` are private and excluded from pre-submit projections. Key: `answerKey(attemptDocumentId, questionDocumentId)` returns `` `${attemptDocumentId}:${questionDocumentId}` ``; forged key refused; `attempt` and `question` immutable; the question must belong to the attempt's test (`LMS_RELATION_MISMATCH`). Physical key `lms_online_test_answers_answer_key_uq`; concurrent duplicate answers leave one row.

### lms-online-test-assignment (source `onlinetestassignment`)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_online_test_assignments",
  "info": { "singularName": "lms-online-test-assignment", "pluralName": "lms-online-test-assignments", "displayName": "LMS Online Test Assignment", "description": "Assignment of an online test to one Student" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "studentTestKey": { "type": "string", "private": true, "maxLength": 255, "column": { "notNullable": true }, "pluginOptions": { "content-manager": { "visible": false } } },
    "assignedAt": { "type": "datetime", "column": { "notNullable": true } },
    "sentAt": { "type": "datetime" },
    "sendCount": { "type": "integer", "default": 0, "min": 0 },
    "lastSentBy": { "type": "integer", "private": true },
    "revokedAt": { "type": "datetime" },
    "revokedBy": { "type": "integer", "private": true },
    "student": { "type": "relation", "relation": "manyToOne", "target": "api::idambox-user.idambox-user", "required": true },
    "onlineTest": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test.lms-online-test", "required": true }
  }
}
```

Source rows: `studentTestKey`, `assignedAt`, `sendCount`, `revokedAt`, `student` (retargeted, one-way), `onlinetest` (renamed `onlineTest`, one-way) retained; `examLinkSentAt` renamed `sentAt`; `lastSentBy` and `revokedBy` retained as server-derived numeric IdamBox User id snapshots (never source ids); `examLinkTokenIdentifier` **dropped** and replaced by the separate hashed token type below. Rules: key derived like the attempt key, forged key refused, physical key `lms_online_test_assignments_student_test_key_uq`; `student` and `onlineTest` immutable; `assignedAt` is set by the server to the create time and a supplied value is refused; `sentAt`, `sendCount`, `lastSentBy`, `revokedAt` and `revokedBy` are server-owned delivery bookkeeping and are refused on Document Service input (`LMS_SERVER_OWNED_FIELD`) because no send or revoke workflow exists yet (Phase 8).

### lms-exam-attempt-token (new; replaces the source exam-link session)

```json
{
  "kind": "collectionType",
  "collectionName": "lms_exam_attempt_tokens",
  "info": { "singularName": "lms-exam-attempt-token", "pluralName": "lms-exam-attempt-tokens", "displayName": "LMS Exam Attempt Token", "description": "Hashed single-test expiring attempt token; never a login session" },
  "options": { "draftAndPublish": false },
  "pluginOptions": {},
  "attributes": {
    "tokenHash": { "type": "string", "required": true, "unique": true, "private": true, "minLength": 64, "maxLength": 64, "column": { "notNullable": true } },
    "expiresAt": { "type": "datetime", "required": true, "column": { "notNullable": true } },
    "usedAt": { "type": "datetime" },
    "assignment": { "type": "relation", "relation": "manyToOne", "target": "api::lms-online-test-assignment.lms-online-test-assignment", "required": true }
  }
}
```

Only these four attributes exist: there is no attribute able to hold a plaintext token, and the token is never a login session (D-17). `tokenHash` is 64 lowercase hexadecimal characters. Physical key `lms_exam_attempt_tokens_token_hash_uq`. **Every** Document Service create, update and delete and every database lifecycle write (single and bulk) on this UID is refused with `LMS_EXAM_TOKEN_WRITE_FORBIDDEN`: no issue, revoke or redemption path exists in Phase 3. Tests insert rows with a raw database fixture only.

## Rules and their modules

| Module | Plan | Rules |
|---|---|---|
| `apps/backend/src/lms/register.ts` | 03-06, 03-07, 03-08 | Registers the two text custom fields first (03-07 Task 1); wires the writing, online-test and attempt rule modules, the release, token and bulk guards, and the unique-violation translation to `LMS_DUPLICATE_KEY` (registrar contract in `docs/contract-gaps/lms-domain-invariants-indexes.md`) |
| `apps/backend/src/lms/model/writing.ts` | 03-06 | Release guard; submission ownership and immutability; homework module and window; criterion tiers; status and score rules |
| `apps/backend/src/lms/model/online-test.ts` | 03-07 | Target rule, duration, passage parent, type and delivery immutability, option rules, passage and KP consistency, delete guards |
| `apps/backend/src/lms/model/attempt.ts` | 03-08 | `studentTestKey()`, `answerKey()`, assignment key; derived keys and forged-key refusal; parent immutability; answer-in-test rule; server-owned assignment bookkeeping; token write refusal |

## Source lifecycles covered here (P3-09)

| Source lifecycle or middleware | Retained | Dropped or deferred |
|---|---|---|
| `onlinetest` | Duration predicate; module versus entrance target; type and delivery immutability once dependants exist | Start, resume, submit, grading, import endpoints (Phases 4 and 8) |
| `onlinetestquestion` | Passage-in-same-test; KP-in-subject-level | Grading, authoring UI, DOCX import |
| Document middleware `onlinetestquestion-content-middleware` | Full effective option validation | Counting bare component pivot rows in database hooks |
| `onlinetestsubmission`, `onlinetestanswer`, `onlinetestassignment` | Derived pair keys, immutable parents, consistency, server-owned bookkeeping | Exam link issue, revoke, send and redemption; grading; OMR evaluation |
| `writinghomeworksubmission` (source behaviour in services) | Ownership, status and score validation | Cron queue scan, queue state, dispatch and the marking worker (Phase 7) |

## Record scope summary

Writing homework, criteria and module tests: members of the module's class (Student enrolment or Tutor assignment with the explicit Tutor Role). Submissions: the owner Student, with the unreleased projection unless released; Tutors of the homework's class. Entrance tests: only the Student's own valid assignment; Tutors denied until an explicit binding exists (F-05). Attempts and answers: owner, or Tutor of the test's class; pre-submit projections omit correctness, keys, explanations and correct-option snapshots. Settings and tokens: no human access. Exact registry, filters and projections: `docs/contract-gaps/lms-domain-record-scope.md`.

## Compatibility, restart and rollback

- Compatibility: additive tables, two component tables and join tables; the platform job and IdamBox User schemas are unchanged; the job worker registry is unchanged.
- Restart: one backend restart per landing plan; the custom fields must be registered in the same boot that first loads a schema referencing them (03-07 Task 1 lands both together).
- Rollback: before LMS rows exist, revert and restart. After rows exist, types and the two custom fields are never unregistered (D-02): unregistering a custom field would make the model unbootable.

## Tests that prove this record

| Test file | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-writing.integration.test.ts` | 03-06 | New submission unreleased although framework `publishedAt` is set; published, releasedAt, publishedBy and bulk release writes refused with the row unchanged; job schema untouched; rubric component, criterion and settings single type on and off |
| `apps/backend/tests/lms-domain-writing.unit.test.ts` | 03-06 | Every release-field combination; ownership immutability; tier completeness; status and score rules; unrelated admin edits accepted |
| `apps/backend/tests/lms-domain-online-test.integration.test.ts` | 03-07 | Boots with LMS disabled and both custom fields registered; byte-identical math-markdown round-trip; MODULE and ENTRANCE target rules; questions with options round-trip; components resolve |
| `apps/backend/tests/lms-domain-online-test.unit.test.ts` | 03-07 | Option rules on effective data; passage and KP consistency; immutability; duration |
| `apps/backend/tests/lms-domain-attempt.integration.test.ts` | 03-08 | Derived attempt, answer and assignment keys; forged keys and cross-test answers refused; decimal score; token writes refused through Document Service and bulk; token schema has no plaintext attribute |
| `apps/backend/tests/lms-domain-attempt.unit.test.ts` | 03-08 | Pure key functions deterministic; malformed documentIds refused |
| `apps/backend/tests/lms-domain-invariants.integration.test.ts` | 03-08 | Attempt, answer, assignment and token-hash unique indexes on both engines; duplicate start and answer races |
