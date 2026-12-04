# lms: Phase 20 parents, families and consent (guardian links, consents, family enrolment, family reads, access history)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 20). **Approved as written by the operator on 2026-11-28** (see "Operator decision").
**Affected workstreams:** `lms` reads every type and operation below. `csrm` reads none of them, but the change adds content types and fields to the shared backend (`apps/backend`), entities to the shared JDL (`docs/references/idambox-datamodel.jdl`), operations to the shared contract (`docs/references/specification.json`), a Role on the shared Role and IdamBox User model, and LMS-gated pages to the shared Strapi admin entry, so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam`: guardian IdamBox Users are created through the existing enrolment provisioning path (Keycloak user creation on the job runner when provisioning is on); no IAM type, grant or SCIM change. `demo`: no change.
**Roadmap:** Phase 20 "Contract and datamodel": Parent role and guardian link, consent records, record-scope policy for parents, grants per Function, a third LMS Role on the shared IdamBox User and Role usage, identity-bridge personas. Requirements FAM-01 to FAM-05 and QA-08; findings LUAT-001, LUAT-004, LUAT-042, LUAT-055; capabilities K1, K15.
**Context:** `.planning/workstreams/lms/phases/20-parents-families-and-consent/20-CONTEXT.md`, P20-01 to P20-24. This record implements option A of each decision record: `lms-phase-20-parent-role.md` (decision 1), `lms-phase-20-ai-consent.md` (decision 5) and `lms-phase-20-personas.md` (decision 8). If the operator picks another option there, the items named in "If a decision goes the other way" are dropped or changed by amendment before planning.

## Summary

| # | Change | Kind | Requirement |
|---|---|---|---|
| 1 | New content type `lms-guardian-link` (`lms_guardian_links`) | Datamodel, JDL | FAM-01 |
| 2 | New content type `lms-learner-consent` (`lms_learner_consents`) | Datamodel, JDL | FAM-04 |
| 3 | New content type `lms-family-enrolment` (`lms_family_enrolments`), and seven optional fields on `lms-enrolment` | Datamodel, JDL | FAM-03 |
| 4 | New public `POST /api/v1/lms/family_enrolments` (`lms/create-family-enrolment`) | Public write | FAM-03 |
| 5 | Approval of a family enrolment provisions or reuses the guardian, assigns Parent and links | Service change | FAM-01, FAM-03 |
| 6 | Role `Parent`; record-scope Parent branch; Tutor branch bound to the Tutor Role | Grants, policy | FAM-01 |
| 7 | New `GET /api/v1/lms/me/children` (`lms/list-children`) | Parent read | FAM-01 |
| 8 | Five child reads: sessions, work, results, attendance, progress | Parent reads | FAM-02 |
| 9 | `GET` and `PUT /api/v1/lms/children/{studentId}/consents` | Parent read and write | FAM-04 |
| 10 | AI request refused without consent; `aiConsent` on the Tutor submission read | Change to existing operations (additive field, new refusal) | FAM-04 |
| 11 | Access events, the learner history admin page, and the retention job | Audit, admin, job | FAM-05 |
| 12 | Strapi admin: guardian links and paper consents (LMS-gated) | Admin | FAM-01, FAM-04 |
| 13 | Catalogue: Role Parent, functions `function.family.children`, `function.family.consents` | Grants | all |
| 14 | Seeds and personas (decision 8) | Seeds, realm fixture | QA-08 |

**Unchanged:** every existing content type and field except the seven optional fields in item 3; the guardian strings on `lms-learner-profile` and `lms-enrolment` (kept, not migrated); every existing operation ID, path and response except item 10's additive field and refusal; `lms/create-enrolment` stays served with its Phase 15 duplicate rule; every CSRM and IAM grant, and `csrm-authorization`. Served paths include `/api`; specification paths omit it. The JSON shapes below are proposed schema, not edits to the specification.

## 1. `lms-guardian-link`

| Field | Type | Rule |
|---|---|---|
| `guardian` | relation manyToOne `api::idambox-user.idambox-user` | required, private |
| `student` | relation manyToOne `api::idambox-user.idambox-user` | required, private; never the guardian |
| `relationship` | enumeration `PARENT`, `GUARDIAN`, `CARER` | required |
| `status` | enumeration `ACTIVE`, `REVOKED` | required, default `ACTIVE` |
| `source` | enumeration `ENROLMENT`, `CENTRE` | required |
| `linkedAt`, `revokedAt` | datetime | `revokedAt` set exactly when `REVOKED` |

At most one `ACTIVE` link per guardian and student, enforced under a row lock on the student's learner profile (the Phase 19 parent-row lock pattern, not a partial unique index). A revoked link is never re-activated: linking again creates a new row. Linking and revoking append `GUARDIAN_LINKED` and `GUARDIAN_UNLINKED` events. Not readable through any content API.

## 2. `lms-learner-consent`

| Field | Type | Rule |
|---|---|---|
| `student` | relation manyToOne IdamBox User | required, private |
| `kind` | enumeration `AI_MARKING`, `MEDIA`, `COMMUNICATION` | required; unique with `student` |
| `status` | enumeration `GIVEN`, `WITHDRAWN` | required |
| `recordedBy` | relation manyToOne IdamBox User | private; null when recorded by Strapi admin staff (the admin user id is in the event) |
| `recordedVia` | enumeration `PARENT`, `ENROLMENT`, `CENTRE` | required |
| `recordedAt` | datetime | required |

One current row per learner and kind; no row means not given (decision 5, item 2). Every write appends `CONSENT_RECORDED` with the old and new status, so history is never overwritten.

## 3. `lms-family-enrolment` and `lms-enrolment` fields

`lms-family-enrolment`: `guardianFirstName`, `guardianLastName` (required, 120), `guardianEmail` (required, email, 254), `guardianPhone` (40), `relationship` (as item 1), `campus` (relation, required), `privacyNoticeVersion` (required string: the notice the family accepted), `submittedAt`, and `enrolments` (oneToMany `lms-enrolment`). Administrator only, like `lms-enrolment`.

`lms-enrolment` gains, all optional so existing rows and `lms/create-enrolment` are unaffected: `familyEnrolment` (manyToOne, inverse of the above), `dateOfBirth` (date, private), `yearLevel` (the `daySchoolLevel` enumeration `Y1`..`Y12`), `daySchool` (string, 120, private), `subjects` (manyToMany `lms-subject`), `requestedConsents` (json, private: `{ AI_MARKING, MEDIA, COMMUNICATION }` booleans as the family chose them) and `childHasOwnEmail` (boolean, private). `contactEmail` stays required on the type. A child without an email of their own is stored with the guardian email as `contactEmail` and `childHasOwnEmail: false`. Approval of such a child is refused with "This learner needs a sign-in of their own (decision 6, Phase 25)", so no child is ever provisioned onto the parent's email (LUAT-003, LUAT-005).

## 4. `POST /api/v1/lms/family_enrolments` (`lms/create-family-enrolment`)

Public, behind `global::idambox-app-enabled` (`lms`), the public body middleware and the existing public rate limiter, as `lms/create-enrolment` is.

```json
{ "type": "object", "additionalProperties": false, "required": ["data"], "properties": { "data": {
  "type": "object", "additionalProperties": false,
  "required": ["guardian", "campus", "children", "privacyNoticeVersion"],
  "properties": {
    "guardian": { "type": "object", "additionalProperties": false, "required": ["firstName", "lastName", "email", "relationship"],
      "properties": { "firstName": { "type": "string", "maxLength": 120 }, "lastName": { "type": "string", "maxLength": 120 },
        "email": { "type": "string", "format": "email", "maxLength": 254 }, "phone": { "type": "string", "maxLength": 40 },
        "relationship": { "enum": ["PARENT", "GUARDIAN", "CARER"] } } },
    "campus": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
    "privacyNoticeVersion": { "type": "string", "maxLength": 40 },
    "children": { "type": "array", "minItems": 1, "maxItems": 6, "items": {
      "type": "object", "additionalProperties": false, "required": ["firstName", "lastName", "dateOfBirth", "yearLevel", "consents"],
      "properties": { "firstName": { "type": "string", "maxLength": 120 }, "lastName": { "type": "string", "maxLength": 120 },
        "email": { "type": "string", "format": "email", "maxLength": 254 },
        "dateOfBirth": { "type": "string", "format": "date" },
        "yearLevel": { "enum": ["Y1","Y2","Y3","Y4","Y5","Y6","Y7","Y8","Y9","Y10","Y11","Y12"] },
        "daySchool": { "type": "string", "maxLength": 120 },
        "subjects": { "type": "array", "maxItems": 10, "items": { "type": "string", "pattern": "^[a-z0-9]{24}$" } },
        "consents": { "type": "object", "additionalProperties": false, "required": ["AI_MARKING", "MEDIA", "COMMUNICATION"],
          "properties": { "AI_MARKING": { "type": "boolean" }, "MEDIA": { "type": "boolean" }, "COMMUNICATION": { "type": "boolean" } } } } } }
  } } } }
```

Response `{ "accepted": true }`, uniform whatever was stored, as today (no enumeration signal). Each child becomes its own `PENDING` `lms-enrolment` in one transaction under the existing campus row lock. Duplicate rule on this path: decision 9's Phase 20 revisit, learner name (trimmed, case-folded, spaces collapsed) plus date of birth per campus among `PENDING` leads, as the REPORT recommends; an exact repeat of a pending child adds nothing. Unknown subject or campus identifiers are refused with the uniform validation error. Date of birth must be in the past and give an age of 3 to 25. The web form posts here; the single-learner form is retired from the web app but the operation stays served.

## 5. Approval of a family enrolment

`approveEnrolment` keeps its behaviour for single enrolments. For an enrolment with a `familyEnrolment`, inside the same approval transaction:

1. Provision the learner as today.
2. Find the guardian IdamBox User by case-folded `guardianEmail`; if none, create one through the same provisioning path as the learner (with its password-setup email). An existing active user is reused, whatever applications they already use (carry-in J4); a deactivated one refuses the approval with a clear admin message.
3. Assign the LMS `Parent` Role to the guardian (merged with the Roles they hold).
4. Create the `ACTIVE` guardian link (`source: ENROLMENT`), unless one exists.
5. Write the child's `requestedConsents` as `lms-learner-consent` rows (`recordedVia: ENROLMENT`, `recordedBy` the guardian).

A second child of the same family reuses the guardian from step 2. Rejection is unchanged (ENR-07 is Phase 23).

## 6. Parent Role and record scope

- Role `Parent`, application `lms`, `birthright: false`, Functions `function.family.children` and `function.family.consents` only (item 13).
- `lms-record-scope` gains a `parent` descriptor key and branch. Branch selection changes from "the Tutor branch for any explicit LMS Role that holds the operation" to: Student from the birthright, Tutor only from the `Tutor` Role, Parent only from the `Parent` Role. Existing Student and Tutor outcomes are unchanged (no existing operation is granted to a Role other than Student and Tutor today); the authorization-matrix and record-scope tests prove it.
- Membership gains `childStudentIds`: the student IdamBox User documentIds of the caller's `ACTIVE` guardian links, read per request (no cache, so a revocation takes effect at once).
- New resource `child`; every child operation takes `{studentId}` (24-character documentId) and admits only when it is in `childStudentIds`. Anything else, including a revoked link, is the uniform 404 with no record data (QA-06).
- The seed's catalogue validation moves from "exactly 2 Roles, 20 Functions, 56 FunctionAPIs" to the new counts (3, 22, 64); exactly one birthright Role still holds. `migrate-application-roles.ts` recognises `Parent` among the LMS draft names.

## 7. `GET /api/v1/lms/me/children` (`lms/list-children`)

Parent branch only. Rows ordered by first name, then documentId:

```json
{ "type": "object", "additionalProperties": false, "required": ["data"], "properties": { "data": { "type": "array", "items": {
  "type": "object", "additionalProperties": false, "required": ["documentId", "firstName", "lastName", "yearLevel", "classes"],
  "properties": { "documentId": { "type": "string", "pattern": "^[a-z0-9]{24}$" }, "firstName": { "type": "string" }, "lastName": { "type": "string" },
    "yearLevel": { "type": ["string", "null"] },
    "classes": { "type": "array", "items": { "type": "object", "additionalProperties": false, "required": ["documentId", "name", "subjectLevelName"],
      "properties": { "documentId": { "type": "string" }, "name": { "type": "string" }, "subjectLevelName": { "type": ["string", "null"] } } } } } } } } }
```

No email, date of birth, address, school or guardian fields of the child.

## 8. Child reads (Parent branch, `{studentId}` admitted by item 6)

Each answers what the child would see in the matching Student read, through the same release projection, minus anything the child alone may see:

| Operation | Path | Shape | Withheld from the parent |
|---|---|---|---|
| `lms/list-child-sessions` | `GET /api/v1/lms/children/{studentId}/sessions` | `lms/list-sessions` query and row shape | `onlineLink` is always null (the link stays with class members) |
| `lms/get-child-work` | `GET /api/v1/lms/children/{studentId}/work` | the Phase 16 own-state work inventory (homework and tests, state, due date) | submission text, answers, attempt detail |
| `lms/list-child-results` | `GET /api/v1/lms/children/{studentId}/results` | published writing marks (`finalScore`, published `tutorFeedback`, published version and date) and submitted test scores | every `ai*` field; any unpublished `tutor*` or `finalScore` (D-14); `isCorrect` per question |
| `lms/list-child-attendance` | `GET /api/v1/lms/children/{studentId}/attendance` | `lms/list-own-attendance` row shape and pagination | the Tutor note and recorder (as for the Student) |
| `lms/get-child-progress` | `GET /api/v1/lms/children/{studentId}/progress` | the Student mastery and score-trend summary | nothing beyond the Student's own view |

Strict query validation; private, no-store responses. Each successful read appends one access event (item 11).

## 9. Consents (`lms/get-child-consents`, `lms/record-child-consents`)

`GET /api/v1/lms/children/{studentId}/consents` returns the three kinds with `status` (`GIVEN`, `WITHDRAWN` or `NOT_RECORDED`), `recordedAt` and `recordedVia`. `PUT` takes `{ "data": { "AI_MARKING": "GIVEN" | "WITHDRAWN", … } }` (at least one kind, no others) and `expectedUpdatedAt` per kind (409 on a concurrent change by another guardian or the centre). Any `ACTIVE` guardian may change any kind; the latest write wins and every write is in the history.

## 10. AI request and the Tutor submission read

- `POST /api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs`: after the existing admission, the submission's Student must hold `AI_MARKING` `GIVEN`, read in the same transaction that enqueues the job; otherwise 409 `{ "error": { "code": "AI_CONSENT_REQUIRED" } }` and no job. The job handler re-checks before the provider call and ends the job as `DISCARDED_NO_CONSENT` if consent was withdrawn. Existing drafts stay.
- The Tutor branch of `lms/get-writing-submission` gains `aiConsent` (`GIVEN` or `NOT_GIVEN`). The Student branch is unchanged.

## 11. Access history and retention (FAM-05)

- **Events.** `LEARNER_RECORD_OPENED` with `{ studentDocumentId, resource, operation }`, actor and actor Role, appended on each item 8 read, on the Tutor Student page (`lms/get-tutored-student`), on the Tutor's opening of a submission in the marking workspace, and on Strapi admin opening of a learner profile or enrolment (a content-manager read hook, LMS-gated). Deduplicated per actor, learner and resource per centre-time hour through `dedupeKey`, so a refresh loop doesn't flood the log. Consent and link events (items 1, 2) are part of the same history.
- **View.** An LMS-gated Strapi admin page "Learner history" (`admin::lms.learner-history.read`): pick a learner, see who opened what and when, and every consent and link change, newest first, paginated. Centre staff only until ADM-03; no web-app read in this phase.
- **Retention (documented and applied).** Proposed: `LEARNER_RECORD_OPENED` events are kept 24 months and then deleted by a daily job on the existing job runner; consent, link and every other LMS event are kept while the learner's records exist (no learner deletion exists yet, so nothing else is purged in this phase). This is the first deletion from the otherwise append-only event log, so the job deletes only that event type older than the cut-off, logs a count, and has its own test. The policy is written in `docs/privacy/lms-retention.md` and linked from the privacy notice on `/enrol`.

## 12. Strapi admin (LMS-gated)

Actions `admin::lms.families.manage` (link and revoke a guardian for a learner, record a paper consent) and `admin::lms.learner-history.read`, registered only when LMS is enabled, with admin routes under `/admin/lms/learners/:studentId/…` gated by `global::idambox-app-enabled`. Content-manager writes to `lms-guardian-link` and `lms-learner-consent` are refused by a lifecycle guard so every change goes through an action and leaves an event. Assigning the Parent Role by hand stays possible in the existing Role screens.

## 13. Grants (`docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`, the bootstrap copy and the generated LMS grants)

| Function | Menu path | Roles | Operations |
|---|---|---|---|
| `function.family.children` | `Family:My Children` | Parent | `lms/list-children`, the five item 8 reads |
| `function.family.consents` | `Family:Consents` | Parent | `lms/get-child-consents`, `lms/record-child-consents` |

`lms/create-family-enrolment` is public (no Function), as `lms/create-enrolment` is. LMS-only; the CSRM catalogue and every CSRM and IAM grant are unchanged; cross-application refusals (D-06) hold for the Parent Role.

## 14. Seeds and personas

With `IDAMBOX_SEED_LMS` set only: the five personas of `lms-phase-20-personas.md`, Parent One's two guardian links, `AI_MARKING` consent for every seeded Student that the existing AI journeys use, no consent for the new Student, and one pending family enrolment with two children for the admin approval journey. No seed data without the flag.

## If a decision goes the other way

- Decision 1 option B or C: items 1, 5, 6, 7, 8, 9, 13 and the Parent persona are dropped; item 3 and 4 keep the family form; consent is recorded by the centre only.
- Decision 5 option B: items 2, 9 and 10 are dropped; the form shows a privacy notice without consent choices.
- Decision 8 option B or C: item 14 changes to match.

## Compatibility

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | No CSRM type, route, grant, projection or generated type changes. `csrm-authorization` and `loadEffectiveGrants` are unchanged. Admin users see LMS family pages only when LMS is enabled and they hold the actions. The shared JDL and specification gain LMS entries only. `pnpm --dir apps/csrm api:check` must stay clean. A CSRM user who becomes a Parent keeps their CSRM grants apart (J4). | Unchanged |
| lms | Three types, seven optional fields, one public write, eight Parent operations, one additive Tutor field and one new refusal, a Role, two Functions, admin pages, a retention job. LMS regenerates its own client. | Additive, apart from the AI refusal without consent (decision 5) |
| iam | Guardian users through the existing provisioning path; realm import users for the personas and the digest pin (decision 8) | No schema or grant change |

LMS types stay registered when LMS is off (D-02); the new routes refuse through `idambox-app-enabled`.

## Tests the change brings

Backend unit and integration tests for the three types' invariants (one ACTIVE link, consent history, family enrolment validation and duplicate rule, a child without email refused at approval); approval provisioning and reuse of the guardian; each Parent operation's linked, unlinked, revoked, sibling, other-family, dual-role, cross-application and malformed-identifier cases; the release projection on child results (no `ai*`, no unpublished mark); the AI refusal and the job re-check; access events, deduplication and the retention job; the authorization-matrix, record-scope and served-operations tests, with the Tutor branch unchanged for every existing operation. LMS unit tests for the family form, the child switcher and the consent form. E2E for the family form with two children, the Parent journeys at 320 to 1440 px in both themes, the isolation checks with Parent One against another family's child, and the Tutor workspace with consent not given.

## Operator decision

Operator approval: approved — vanbui — 2026-11-28 — as written

Option A applies to decisions 1, 5 (existing learners "not given") and 8, so every item is built as written and "If a decision goes the other way" does not apply. The operator accepted item 3's handling of a child without an email, item 8's withheld fields and item 11's 24-month retention with its deletion from the event log.
