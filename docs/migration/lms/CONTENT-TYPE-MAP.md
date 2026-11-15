# LMS content-type map

Every source content type (`$LMS_SOURCE/apps/backend/src/api/*/content-types`) mapped to its target in the shared Strapi (`apps/backend/src/api/lms-*`).

**Conventions:**
- Target UIDs are `api::lms-<name>.lms-<name>` and collection names are `lms_<plural>` (D-15).
- Terminology is fixed in [lms-datamodel.draft.jdl](lms-datamodel.draft.jdl), which Phase 3 merges into `docs/references/idambox-datamodel.jdl`.
- The source names were glued together (`onlinetestsubmission`). The target uses kebab-case (`lms-online-test-submission`).

Phase 3 confirms each field list against the source schema files. This map fixes **names, ownership and record scope**, not every attribute.

## Identity and people

| Source | Target | Record scope (who may read) | Notes |
|---|---|---|---|
| `lmsuser` | **IdamBox User** (`api::idambox-user.idambox-user`), plus `lms-learner-profile` (1:1) | Profile: its owner; Tutors of a class the owner is enrolled in | D-16. Identity fields go to IdamBox User. `role` enum → Role grants. `password`, `auth0UserId` and `betterAuthUserId` dropped. `active` → `accountStatus`. Guardian details, `daySchoolLevel`, `points`, `source` and `passwordSet` (drop it; Keycloak owns this) are re-checked |
| — | `lms-class-membership` (or a relation on `lms-class`) | — | Replaces `lmsuser.classes` (manyToMany). It records **Student** enrolment and **Tutor** assignment as separate relations (`students`, `tutors`) so record scope can tell them apart. Choose in Phase 3: two relations on `lms-class` (simpler) or a membership collection (if period or history is needed) |
| `campus` | `lms-campus` | public read (enrolment form) | |
| `enrolment` | `lms-enrolment` | Strapi admin only; created by a public route | Approval provisions an IdamBox User and a profile (D-17) |

## Academic structure

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `academic-period` | `lms-academic-period` | any authenticated user | Term or Holiday |
| `subject` | `lms-subject` | any authenticated user | |
| `level` | `lms-level` | any authenticated user | |
| `subject-level` | `lms-subject-level` | any authenticated user | `uniqueKey` |
| `strand` | `lms-strand` | any authenticated user | |
| `knowledgepoint` | `lms-knowledge-point` | any authenticated user | KP catalogue seeded by `IDAMBOX_SEED_LMS` |
| `class` | `lms-class` | Students enrolled in it; Tutors linked to it | `zoomLink` returned only to members |
| `module` | `lms-module` | members of its class | `type` lesson/test, `assessmentType` |

## Content

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `announcement` | `lms-announcement` | members of a targeted class, by `targetAudience` | |
| `material` | `lms-material` | members of the module's class | PDF via private Strapi upload |
| `classrecording` | `lms-class-recording` | members of the class | Vimeo id via `VideoProvider` |
| `homeworkvideo` | `lms-homework-video` | members of the class | Vimeo |

## Writing homework and AI marking

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `writinghomework` | `lms-writing-homework` | members of the module's class | |
| `criterion` (+ component `rubric.tier`) | `lms-criterion` (+ component `lms.rubric-tier`) | members of the class | |
| `writinghomeworksubmission` | `lms-writing-submission` | **Owner Student**: own records only, with `ai*` and `tutor*` fields and `finalScore` **only when `published`**. **Tutor**: submissions in their classes. **Never** another Student | D-14. `aiJobStatus` and `aiCronAttempts` → the platform job record. The submission keeps the latest `aiDraft*` fields plus `aiDraftJob` (relation). `published` and `publishedAt` are set only by the Tutor publish operation |
| `writinghomeworkai` (single type: prompts) | `lms-writing-ai-settings` (single type) | Strapi admin | Placeholders `{writingType}`, `{level}`, `{studentSubmission}` kept. Model and temperature come from config, not this type |

## Online tests

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `onlinetest` | `lms-online-test` | assigned Students and class Tutors | `type` module/entrance, `deliveryMode` |
| `onlinetestquestion` (+ component `onlinetest.option`) | `lms-online-test-question` (+ component `lms.test-option`) | Students: **without `isCorrect`** until the attempt is submitted; Tutors: full | `math-markdown` custom field kept |
| `onlinetestpassage` | `lms-online-test-passage` | as question | |
| `onlinetestsubmission` | `lms-online-test-attempt` | owner Student; Tutors of the class | `source` online/omr |
| `onlinetestanswer` | `lms-online-test-answer` | owner Student; Tutors of the class | Mastery aggregates |
| `onlinetestassignment` | `lms-online-test-assignment` | Tutors; Strapi admin | Exam-link token → `lms-exam-attempt-token` (hashed, single test, expiring; D-17) |

## Practice (spaced repetition)

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `questionset` | `lms-question-set` | owner Student | `owner` → IdamBox User |
| `questionsetitem` | `lms-question-set-item` | owner Student | `masteryStreak`, `nextReviewAt` |
| `questionattempt` | `lms-question-attempt` | owner Student | |

## Audit

| Source | Target | Record scope | Notes |
|---|---|---|---|
| `eventlog` | `lms-event-log` | Strapi admin only | `dedupeKey` unique. Consider reusing the CSRM audit pattern (`src/csrm/audit`) in Phase 3 |

## Non-content-type source APIs

| Source | Target |
|---|---|
| `online-test-authoring` (routes and controllers only) | `api/lms-online-test-authoring` (admin) |
| `offline-exam-import` (routes and controllers only) | `api/lms-offline-exam-import` (admin) |

## Platform additions (not LMS-owned)

| Target | Purpose |
|---|---|
| `Role.application`, `Role.birthright` | D-03 |
| `idambox-job` | Platform job runner (D-13, ADR 0008); Keycloak sync moves onto it |
| `idambox-grants-generation` (single type or a row in an existing platform table) | Cross-node grant-cache invalidation (D-04) |
