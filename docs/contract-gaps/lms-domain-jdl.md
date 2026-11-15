# LMS domain model: JDL merge

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing in this record is implemented, and nothing here is approved until the operator approves the whole batch.

## Scope

This record fixes the exact LMS text that plan 03-02 Task 2 merges into `docs/references/idambox-datamodel.jdl` (DOM-01, P3-05), the enum storage convention, the business release mapping (P3-15), the platform blocks that stay byte-identical, and the static model invariants that `apps/backend/tests/lms-domain-model.unit.test.ts` pins together with the UID list in `apps/backend/src/lms/model/uids.ts`.

The draft `docs/migration/lms/lms-datamodel.draft.jdl` is a terminology source, not a merge input: its platform block is stale (it describes a job entity and status enum that the accepted Phase 2 model replaced) and its LMS block omits active source fields. The merge carries **LMS additions only**.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None on CSRM entities, enums or relationships. The CSRM part of the JDL is untouched; the CSRM authorization matrix and `docs/references/specification.json` are unchanged (NO_CHANGE in the verifier). | Additive text after the last existing line. |
| lms | Gains 30 LMS entities (29 collections and one single type), 15 LMS enums and their relationships, under the names below. | New. |
| iam | IdamBoxUser, Role, Application, Function and FunctionApi are unchanged. IdamBoxUser gains **no** relationship end: every LMS relation to IdamBoxUser is declared one-way from the LMS side. The platform job entity stays exactly as accepted in Phase 2; the LMS writing submission points at it one-way. | Platform blocks byte-identical (excerpts below). |

## Insertion point and boundary

Append the section below after the current last line of the file (`paginate CsrmAssessmentRequest, CsrmInformationAsset, CsrmInformationSystem, CsrmQuestionnaire, CsrmQuestion, CsrmAssessment, CsrmRiskType, CsrmRisk, CsrmControl, CsrmControlImplementation with pagination`), separated by exactly one empty line, ending with a newline. The section is delimited by the two marker comments and appears exactly once. `git diff --numstat` on the JDL shows additions only. No line outside the markers changes, and no `Lms`-prefixed entity or enum appears outside the markers.

## Exact LMS section to merge

The text between the two fences below is the section, byte for byte (two-space indentation, LF line endings).

```text
/* ===== BEGIN LMS SECTION (approved record docs/contract-gaps/lms-domain-jdl.md) ===== */

/**
 * IdamBox LMS backend model (workstream lms).
 * Every entity maps to the Strapi content type api::lms-<kebab-name>.lms-<kebab-name> with an
 * lms_ collectionName and draftAndPublish false, registered whatever IDAMBOX_APP_LMS_ENABLED says.
 * Enum values are stored exactly as written here (uppercase).
 * People are IdamBoxUser. Every LMS relationship to IdamBoxUser or IdamboxJob is one-way from the
 * LMS side; IdamBoxUser gains no relationship end.
 * Fields named *Key and tokenHash are private and server-derived; they are never client input.
 * Strapi components, not JDL entities:
 *   lms.rubric-tier { points Integer required, description TextBlob required } on LmsCriterion.tiers (repeatable)
 *   lms.test-option { text TextBlob (global::math-markdown-inline), image Media, isCorrect Boolean }
 *     on LmsOnlineTestQuestion.options (repeatable)
 * Private media (shared private upload provider): LmsClass.coverImage, LmsAnnouncement.image,
 *   LmsMaterial.pdf (required), LmsClassRecording.videoFile, LmsHomeworkVideo.videoFile,
 *   LmsWritingHomework.promptImage, LmsOnlineTestQuestion.images (multiple),
 *   LmsOnlineTestPassage.images (multiple), lms.test-option.image.
 * Text custom fields (global::math-markdown): LmsOnlineTestPassage.body, LmsOnlineTestQuestion.body,
 *   LmsOnlineTestQuestion.explanation.
 */

entity LmsLevel {
  name String required unique,
  value Integer required unique
}

entity LmsSubject {
  name String required unique,
  displayOrder Integer
}

entity LmsSubjectLevel {
  displayName String,
  /** <subject documentId>:<level documentId> */
  uniqueKey String required unique maxlength(255)
}

entity LmsAcademicPeriod {
  /** Server-derived: "<year> Term <sequence>" or "<year> Holiday <sequence>". */
  name String,
  year Integer required,
  periodType LmsAcademicPeriodType required,
  sequence Integer required,
  startDate Instant,
  endDate Instant
}

entity LmsStrand {
  name String required maxlength(200),
  /** <subject documentId>:<normalised name> */
  uniqueKey String required unique maxlength(255)
}

entity LmsKnowledgePoint {
  title String required,
  description TextBlob,
  code String required unique maxlength(40)
}

entity LmsCampus {
  name String required,
  code String unique maxlength(32)
}

entity LmsClass {
  className String required,
  description String,
  startDate Instant,
  endDate Instant,
  zoomLink String,
  classDayTime String
}

entity LmsModule {
  title String required,
  description String,
  moduleType LmsModuleType required,
  assessmentType LmsAssessmentType,
  orderIndex Integer required,
  startDate Instant,
  endDate Instant
}

entity LmsAnnouncement {
  title String required,
  body TextBlob,
  startDate Instant,
  endDate Instant,
  targetAudience LmsAnnouncementAudience required
}

entity LmsMaterial {
  title String required,
  description String
}

entity LmsClassRecording {
  title String required,
  description TextBlob,
  videoProviderId String,
  videoEmbedUrl String,
  videoThumbnailUrl String,
  videoDuration Integer,
  uploadDate Instant,
  uploadStatus LmsVideoUploadStatus
}

entity LmsHomeworkVideo {
  title String required,
  description TextBlob,
  videoProviderId String,
  videoEmbedUrl String,
  videoThumbnailUrl String,
  videoDuration Integer,
  uploadDate Instant,
  uploadStatus LmsVideoUploadStatus
}

entity LmsWritingHomework {
  title String required,
  writingType String,
  promptText TextBlob required,
  startDate Instant,
  endDate Instant,
  dueDate Instant
}

entity LmsCriterion {
  name String required,
  description TextBlob
}

entity LmsWritingSubmission {
  submissionText TextBlob required,
  submissionStatus LmsWritingSubmissionStatus required,
  submittedAt Instant,
  aiDraftFeedback TextBlob,
  aiDraftCorrection TextBlob,
  aiDraftRubric TextBlob,
  aiRequestedAt Instant,
  tutorFeedback TextBlob,
  tutorCorrection TextBlob,
  tutorRubric TextBlob,
  finalScore Integer min(0),
  markedAt Instant,
  published Boolean required,
  /** Business release timestamp. Distinct from the framework publishedAt, which is never release state. */
  releasedAt Instant
}

/** Single type: writing feedback prompt templates. Model and temperature come from configuration. */
entity LmsWritingAiSettings {
  feedbackPrompt TextBlob,
  rubricPrompt TextBlob,
  correctionPrompt TextBlob
}

entity LmsOnlineTest {
  title String,
  testType LmsOnlineTestType required,
  deliveryMode LmsDeliveryMode required,
  answerKeyConfirmedAt Instant,
  /** Null means untimed; otherwise a positive multiple of 60. */
  durationSeconds Integer min(60),
  startDate Instant,
  endDate Instant,
  dueDate Instant
}

entity LmsOnlineTestPassage {
  body TextBlob
}

entity LmsOnlineTestQuestion {
  body TextBlob,
  explanation TextBlob,
  points Integer,
  answerMode LmsAnswerMode required,
  difficulty Integer min(1) max(5),
  order Integer
}

entity LmsOnlineTestAttempt {
  attemptStatus LmsAttemptStatus required,
  /** <student documentId>:<online test documentId> */
  studentTestKey String required unique maxlength(255),
  attemptSource LmsAttemptSource required,
  score BigDecimal,
  startedAt Instant,
  elapsedSeconds Integer min(0),
  lastResumedAt Instant,
  submittedAt Instant
}

entity LmsOnlineTestAnswer {
  /** <attempt documentId>:<question documentId> */
  answerKey String required unique maxlength(255),
  selectedOptionIndices AnyBlob,
  selectedOptionTexts AnyBlob,
  correctOptionIndices AnyBlob,
  correctOptionTexts AnyBlob,
  isCorrect Boolean,
  pointsAwarded Integer
}

entity LmsOnlineTestAssignment {
  /** <student documentId>:<online test documentId> */
  studentTestKey String required unique maxlength(255),
  assignedAt Instant required,
  sentAt Instant,
  sendCount Integer min(0),
  lastSentBy Integer,
  revokedAt Instant,
  revokedBy Integer
}

/** Hashed, single test, expiring; never a login session. No issue or redemption path exists yet. */
entity LmsExamAttemptToken {
  tokenHash String required unique minlength(64) maxlength(64),
  expiresAt Instant required,
  usedAt Instant
}

entity LmsQuestionSet {
  /** <owner documentId>:<subject-level documentId> */
  setKey String required unique maxlength(255),
  name String
}

entity LmsQuestionSetItem {
  /** <question set documentId>:<question documentId> */
  itemKey String required unique maxlength(255),
  order Integer,
  addedAt Instant,
  resolvedAt Instant,
  masteryStreak Integer min(0),
  nextReviewAt Instant
}

entity LmsQuestionAttempt {
  selectedOptionIndices AnyBlob,
  selectedOptionTexts AnyBlob,
  isCorrect Boolean,
  attemptedAt Instant required,
  /** Server-owned: set once, in the transaction that applies this attempt to its set item. */
  masteryAppliedAt Instant
}

entity LmsLearnerProfile {
  contactPhone String,
  guardianName String,
  guardianEmail String,
  guardianPhone String,
  gender LmsGender,
  dateOfBirth LocalDate,
  homeAddress TextBlob,
  daySchool String,
  daySchoolLevel LmsDaySchoolLevel,
  points Integer min(0),
  enrolmentSource LmsEnrolmentSource
}

entity LmsEnrolment {
  firstName String required,
  lastName String required,
  contactEmail String required,
  contactPhone String,
  guardianName String,
  guardianEmail String,
  guardianPhone String,
  enrolmentStatus LmsEnrolmentStatus required
}

/** Append-only audit stream. */
entity LmsEventLog {
  eventType String required,
  occurredAt Instant required,
  userId Integer required,
  userDocumentId String required,
  actorRole String,
  sourceType String required,
  sourceId Integer,
  sourceDocumentId String,
  dedupeKey String required unique maxlength(255),
  payload AnyBlob required,
  schemaVersion Integer min(1)
}

enum LmsAcademicPeriodType { TERM, HOLIDAY }
enum LmsModuleType { LESSON, TEST }
enum LmsAssessmentType { PRACTICE, TERM, MOCK }
enum LmsAnnouncementAudience { STUDENTS, TUTORS, ALL }
enum LmsVideoUploadStatus { PENDING, UPLOADING, READY, FAILED }
enum LmsWritingSubmissionStatus { DRAFT, SUBMITTED }
enum LmsOnlineTestType { MODULE, ENTRANCE }
enum LmsDeliveryMode { ONLINE, OFFLINE }
enum LmsAnswerMode { SINGLE, MULTIPLE }
enum LmsAttemptStatus { IN_PROGRESS, SUBMITTED }
enum LmsAttemptSource { ONLINE, OMR }
enum LmsGender { MALE, FEMALE, NON_BINARY, PREFER_NOT_TO_SAY }
enum LmsDaySchoolLevel { Y1, Y2, Y3, Y4, Y5, Y6, Y7, Y8, Y9, Y10, Y11, Y12 }
enum LmsEnrolmentSource { ENROL, MANUAL }
enum LmsEnrolmentStatus { PENDING, APPROVED, REJECTED }

relationship OneToOne {
  LmsLearnerProfile{idamboxUser required} to IdamBoxUser
}

relationship OneToMany {
  LmsLevel{subjectLevels} to LmsSubjectLevel{level required}
  LmsSubject{subjectLevels} to LmsSubjectLevel{subject required}
  LmsSubjectLevel{classes} to LmsClass{subjectLevel required}
  LmsAcademicPeriod{classes} to LmsClass{academicPeriod required}
  LmsCampus{learnerProfiles} to LmsLearnerProfile{campus}
  LmsClass{modules} to LmsModule{lmsClass required}
  LmsModule{materials} to LmsMaterial{module required}
  LmsModule{classRecordings} to LmsClassRecording{module required}
  LmsModule{homeworkVideos} to LmsHomeworkVideo{module required}
  LmsModule{writingHomeworks} to LmsWritingHomework{module required}
  LmsModule{onlineTests} to LmsOnlineTest{module}
  LmsWritingHomework{submissions} to LmsWritingSubmission{writingHomework required}
  LmsOnlineTest{passages} to LmsOnlineTestPassage{onlineTest required}
  LmsOnlineTest{questions} to LmsOnlineTestQuestion{onlineTest required}
  LmsOnlineTest{attempts} to LmsOnlineTestAttempt{onlineTest required}
  LmsOnlineTestAttempt{answers} to LmsOnlineTestAnswer{attempt required}
  LmsQuestionSet{items} to LmsQuestionSetItem{questionSet required}
}

relationship ManyToOne {
  LmsStrand{subject required} to LmsSubject
  LmsKnowledgePoint{subjectLevel required} to LmsSubjectLevel
  LmsKnowledgePoint{strand required} to LmsStrand
  LmsOnlineTest{subjectLevel} to LmsSubjectLevel
  LmsWritingSubmission{student required} to IdamBoxUser
  LmsWritingSubmission{publishedBy} to IdamBoxUser
  LmsWritingSubmission{aiDraftJob} to IdamboxJob
  LmsOnlineTestQuestion{passage} to LmsOnlineTestPassage
  LmsOnlineTestAttempt{student required} to IdamBoxUser
  LmsOnlineTestAnswer{question required} to LmsOnlineTestQuestion
  LmsOnlineTestAssignment{student required} to IdamBoxUser
  LmsOnlineTestAssignment{onlineTest required} to LmsOnlineTest
  LmsExamAttemptToken{assignment required} to LmsOnlineTestAssignment
  LmsQuestionSet{owner required} to IdamBoxUser
  LmsQuestionSet{subjectLevel required} to LmsSubjectLevel
  LmsQuestionSetItem{question required} to LmsOnlineTestQuestion
  LmsQuestionSetItem{sourceAnswer} to LmsOnlineTestAnswer
  LmsQuestionAttempt{student required} to IdamBoxUser
  LmsQuestionAttempt{question required} to LmsOnlineTestQuestion
  LmsQuestionAttempt{questionSet} to LmsQuestionSet
  LmsQuestionAttempt{questionSetItem} to LmsQuestionSetItem
  LmsEnrolment{campus} to LmsCampus
  LmsEnrolment{provisionedUser} to IdamBoxUser
  LmsEventLog{actor} to IdamBoxUser
}

relationship ManyToMany {
  LmsClass{students} to IdamBoxUser
  LmsClass{tutors} to IdamBoxUser
  LmsAnnouncement{classes} to LmsClass{announcements}
  LmsWritingHomework{criteria} to LmsCriterion{writingHomeworks}
  LmsOnlineTestQuestion{knowledgePoints} to LmsKnowledgePoint{questions}
  LmsOnlineTestAnswer{knowledgePoints} to LmsKnowledgePoint{answers}
  LmsQuestionAttempt{knowledgePoints} to LmsKnowledgePoint
}

/* ===== END LMS SECTION ===== */
```

The section contains 30 entities: 29 collection types plus the single type `LmsWritingAiSettings`. There is deliberately **no** `LmsClassMembership` entity (P3-06): Student enrolment and Tutor assignment are the two one-way many-to-many relationships `LmsClass{students}` and `LmsClass{tutors}`, so record scope can tell them apart. Neither relationship carries authority by itself; operations come only from Role grants.

## Platform blocks that stay byte-identical

The merge must not touch these baseline excerpts (quoted verbatim from the baseline revision). 03-02 Task 2 compares them literally. The draft names for the job entity and its status enum must appear nowhere in the merged file.

IdamBoxUser (grantsGeneration):

```text
entity IdamBoxUser {
  email String required unique,
  username String required unique,
  firstName String,
  lastName String,
  displayName String required,
  accountStatus IdamBoxUserStatus required,
  externalSubject String unique,
  password String, // Strapi password, private, minLength 6
  /**
   * Server-owned and private. Incremented atomically on every active-to-inactive
   * transition. Lets every node refuse grants cached before a disable.
   */
  grantsGeneration Integer required min(0)
}
```

IdamboxJob and IdamboxJobStatus:

```text
enum IdamboxJobStatus { PENDING, PROCESSING, COMPLETED, CANCELLED, DEAD_LETTER }
entity IdamboxJob {
  application String required maxlength(32)
  type String required maxlength(120)
  dedupeKey String required maxlength(255)
  scopedDedupeKey String required unique maxlength(64)
  payload AnyBlob
  payloadVersion Integer required min(1)
  status IdamboxJobStatus required
  attempts Integer required min(0)
  maxAttempts Integer required min(1) max(100)
  generation Integer required min(1)
  nextAttemptAt Instant required
  leaseOwner String maxlength(36)
  leaseExpiresAt Instant
  completedAt Instant
  lastErrorCode String maxlength(120)
  userDocumentId String maxlength(24)
}
relationship ManyToOne { IdamboxJob{idamboxUser} to IdamBoxUser }
```

Role (birthright) and its application owner:

```text
entity Role {
  name String required unique,
  description TextBlob,
  /**
   * Implicit role granted to every eligible active person for the owning
   * Application; at most one per Application; default false.
   */
  birthright Boolean required
}
```

```text
  Role{application required} to Application
```

The draft's job relation is retargeted to the accepted entity: `LmsWritingSubmission{aiDraftJob} to IdamboxJob`. The draft's job fields (`jobType`, `jobStatus`) and its six-value status enum are not merged; the accepted storage (`type`, `status`, `scopedDedupeKey`, `payloadVersion`, `generation`, statuses `pending`, `processing`, `completed`, `cancelled`, `dead-letter`) stays as Phase 2 approved it. Queue state that the source kept on the submission (`aiJobStatus`, `aiCronAttempts`) is replaced by the job record and is not modelled on the LMS side.

## Enum storage and source translation

LMS enum values are stored in uppercase, exactly as the JDL names them. Every comparison in `src/lms/` services uses these stored values; no lower-case source value is accepted. The convention is a proposal that needs explicit operator approval (flagged decision F-03). The draft's enum type names are prefixed with `Lms` to follow the existing per-application convention (`Csrm...`); stored values are unaffected by the type name.

| Strapi attribute | Draft enum name | Merged enum | Source storage | Target storage and default |
|---|---|---|---|---|
| `lms-academic-period.periodType` (source `type`) | AcademicPeriodType | LmsAcademicPeriodType | `Term`, `Holiday` | `TERM`, `HOLIDAY`; required, no default |
| `lms-module.moduleType` (source `type`) | ModuleType | LmsModuleType | `lesson`, `test` | `LESSON`, `TEST`; default `LESSON`, not nullable |
| `lms-module.assessmentType` | AssessmentType | LmsAssessmentType | `practice`, `term`, `mock` | `PRACTICE`, `TERM`, `MOCK`; nullable |
| `lms-announcement.targetAudience` | AnnouncementAudience | LmsAnnouncementAudience | `STUDENTS_ONLY`, `TUTOR_ONLY`, `EVERYONE` | `STUDENTS`, `TUTORS`, `ALL`; required, no default |
| `lms-class-recording.uploadStatus`, `lms-homework-video.uploadStatus` | VideoUploadStatus | LmsVideoUploadStatus | `PENDING`, `UPLOADING`, `COMPLETED`, `FAILED` | `PENDING`, `UPLOADING`, `READY`, `FAILED`; nullable; `COMPLETED` is not accepted |
| `lms-writing-submission.submissionStatus` (source `status`) | WritingSubmissionStatus | LmsWritingSubmissionStatus | `draft`, `submitted` | `DRAFT`, `SUBMITTED`; default `DRAFT` |
| `lms-online-test.testType` (source `type`) | OnlineTestType | LmsOnlineTestType | `module`, `entrance` | `MODULE`, `ENTRANCE`; default `MODULE`, not nullable |
| `lms-online-test.deliveryMode` | DeliveryMode | LmsDeliveryMode | `online`, `offline` | `ONLINE`, `OFFLINE`; default `ONLINE`, not nullable |
| `lms-online-test-question.answerMode` (source `questionType`) | AnswerMode | LmsAnswerMode | `single`, `multiple` | `SINGLE`, `MULTIPLE`; default `SINGLE` |
| `lms-online-test-attempt.attemptStatus` (source `status`) | AttemptStatus | LmsAttemptStatus | `in_progress`, `submitted` | `IN_PROGRESS`, `SUBMITTED`; default `IN_PROGRESS` |
| `lms-online-test-attempt.attemptSource` (source `submissionSource`) | AttemptSource | LmsAttemptSource | `online`, `omr` | `ONLINE`, `OMR`; default `ONLINE`, not nullable |
| `lms-learner-profile.gender` | (none in draft) | LmsGender | `male`, `female`, `non-binary`, `prefer not to say` | `MALE`, `FEMALE`, `NON_BINARY`, `PREFER_NOT_TO_SAY`; nullable, no default |
| `lms-learner-profile.daySchoolLevel` | DaySchoolLevel | LmsDaySchoolLevel | `Y1`..`Y12` | `Y1`..`Y12` unchanged; nullable |
| `lms-learner-profile.enrolmentSource` (source `source`) | EnrolmentSource | LmsEnrolmentSource | `enrol`, `manual` | `ENROL`, `MANUAL`; default `MANUAL` |
| `lms-enrolment.enrolmentStatus` (source `status`) | EnrolmentStatus | LmsEnrolmentStatus | `pending`, `approved`, `rejected` | `PENDING`, `APPROVED`, `REJECTED`; default `PENDING` |

Dropped source enums: the source person record's role enum (`STUDENT`, `TUTOR`) becomes the Student birthright and the explicit Tutor Role; the source submission queue enum (`queued`, `running`, `done`, `failed`, `failed_permanent`) becomes the platform job's status. Neither is modelled on an LMS entity. No source data is translated in this phase (no ETL); the table governs the target storage only.

## Business release mapping (P3-15)

The installed framework adds `publishedAt` to every content type and writes the current time on every create when draft and publish is disabled. It therefore cannot represent business release. The merged model uses:

| Fact | Target field | Who may set it in Phase 3 |
|---|---|---|
| Mark released to the Student | `published` Boolean, required, default false | Nobody. Every write that would make it true is refused. |
| When the mark was released | `releasedAt` Instant, nullable | Nobody. Every write that would make it non-null is refused. |
| Who released it | `publishedBy` one-way relation to IdamBoxUser | Nobody. Every write that would link it is refused. |
| Framework row timestamp | `publishedAt` (framework-owned, not in the JDL) | The framework; never read as release state by any LMS rule or projection. |

A submission is released only when `published` is true **and** `releasedAt` is set; any other combination is treated as unreleased (fail closed). The future Tutor publish operation (Phase 7) is the only path that may set these fields; its wire name for the release timestamp is reserved to Phase 4. Flagged decision F-02 asks the operator to approve `releasedAt` as the business release field.

## Retained types the draft narrowed (flagged decision F-04)

| Field | Draft proposal | Merged type | Reason |
|---|---|---|---|
| `LmsOnlineTestAttempt.score` | Integer | BigDecimal (Strapi `decimal`) | Source stores fractional scores. |
| `LmsAcademicPeriod.startDate`, `endDate` | LocalDate, required | Instant (Strapi `datetime`), nullable | Source stores datetimes and allows them empty. |
| `LmsOnlineTestQuestion.images`, `LmsOnlineTestPassage.images` | single image | multiple images | Source allows several images per question and passage. |
| `lms.test-option.text` | plain text | `global::math-markdown-inline` stored as text | Source option text is the inline math-markdown field. |
| `LmsOnlineTestQuestion.body` | required | optional (source semantics) | Image-only questions exist in the source model; no narrowing without review. |
| `LmsQuestionAttempt.questionSetItem` | required | optional, but present exactly when `questionSet` is present | Source practice outside a set is valid. |
| `LmsEnrolment.studentName` | required stored field | not stored; derived from `firstName` and `lastName` | Avoids two sources of truth for a name. |
| `LmsQuestionSet.subject` | relation | not stored; derived from the required `subjectLevel` | Avoids two conflicting authority chains. |
| `LmsCampus.name` | unique | required, not unique (source semantics); `code` unique when present | Source never enforced name uniqueness. |

## Additions absent from the source

`LmsWritingSubmission.releasedAt`, `publishedBy`, `aiDraftJob`; `LmsWritingHomework.writingType`; `LmsCriterion.description`; `LmsMaterial.title`; `LmsEnrolment.campus`, `provisionedUser`; `LmsQuestionAttempt.questionSetItem`; the whole `LmsExamAttemptToken`; `LmsLearnerProfile.idamboxUser`; and one field neither the source nor the draft has: `LmsQuestionAttempt.masteryAppliedAt` (private, server-owned), which makes replaying the same practice attempt idempotent (P3-09; flagged decision F-09).

## Static invariants pinned by 03-02 Task 2

`apps/backend/src/lms/model/uids.ts` exports `LMS_CONTENT_TYPE_UIDS` (the 30 UIDs below, frozen, in this order), `LMS_COMPONENT_UIDS` (`lms.rubric-tier`, `lms.test-option`) and the schema path of each UID (`apps/backend/src/api/<name>/content-types/<name>/schema.json`). `apps/backend/tests/lms-domain-model.unit.test.ts` reads files only and asserts:

1. the JDL contains the delimited LMS section exactly once and every entity, enum and relationship line above;
2. outside the markers there is no `Lms`-prefixed entity or enum, and the four platform excerpts above read exactly as quoted; the draft job entity and status enum names appear nowhere;
3. every `apps/backend/src/api/lms-*` directory is one of the 30 UIDs, has only `content-types/<name>/schema.json` (no `routes`, `controllers` or `services` directory), an `lms_` collectionName and `draftAndPublish: false`;
4. every relation from a present LMS schema to `api::idambox-user.idambox-user` or `api::idambox-job.idambox-job` has neither `inversedBy` nor `mappedBy`, and the IdamBox User schema has no attribute targeting an `lms-` UID;
5. no present LMS schema has an attribute named `password`, `passwordSet`, `auth0UserId`, `betterAuthUserId`, `accountStatus` or `role`.

The test is data-driven over the schema directories that exist, so later family plans extend its coverage without editing it.

UIDs, in order: `api::lms-level.lms-level`, `api::lms-subject.lms-subject`, `api::lms-subject-level.lms-subject-level`, `api::lms-academic-period.lms-academic-period`, `api::lms-campus.lms-campus`, `api::lms-strand.lms-strand`, `api::lms-knowledge-point.lms-knowledge-point`, `api::lms-class.lms-class`, `api::lms-module.lms-module`, `api::lms-announcement.lms-announcement`, `api::lms-material.lms-material`, `api::lms-class-recording.lms-class-recording`, `api::lms-homework-video.lms-homework-video`, `api::lms-writing-homework.lms-writing-homework`, `api::lms-criterion.lms-criterion`, `api::lms-writing-submission.lms-writing-submission`, `api::lms-writing-ai-settings.lms-writing-ai-settings`, `api::lms-online-test.lms-online-test`, `api::lms-online-test-passage.lms-online-test-passage`, `api::lms-online-test-question.lms-online-test-question`, `api::lms-online-test-attempt.lms-online-test-attempt`, `api::lms-online-test-answer.lms-online-test-answer`, `api::lms-online-test-assignment.lms-online-test-assignment`, `api::lms-exam-attempt-token.lms-exam-attempt-token`, `api::lms-question-set.lms-question-set`, `api::lms-question-set-item.lms-question-set-item`, `api::lms-question-attempt.lms-question-attempt`, `api::lms-learner-profile.lms-learner-profile`, `api::lms-enrolment.lms-enrolment`, `api::lms-event-log.lms-event-log`.

## Compatibility, restart and rollback

- Compatibility: the JDL is documentation of the model; merging it changes no runtime behaviour. CSRM and IAM readers of the JDL see the same platform and CSRM text.
- Restart: none required by the JDL itself; the schemas it describes land in plans 03-02..03-10, each with its own boot.
- Rollback: before approval, nothing to roll back. After the merge, the LMS section can be reverted as one block (the platform blocks were never touched). The described LMS types themselves are never unregistered once LMS rows exist (D-02); a JDL revert would only remove documentation, so it is not a rollback of the model.

## Tests that prove this record

| Test | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-model.unit.test.ts` | 03-02 Task 2, rerun in every family plan | Section present once; platform excerpts identical; UID set; lms_ collections; no routes; one-way person and job relations; no identity fields |
| `node --test scripts/lms/verify-phase3-contract-batch.test.mjs` | 03-01 | This record's bytes are pinned and NO_CHANGE files cannot change |
