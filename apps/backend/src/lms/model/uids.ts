export const LMS_DOMAIN_CONTENT_TYPE_UIDS = Object.freeze([
  "api::lms-level.lms-level",
  "api::lms-subject.lms-subject",
  "api::lms-subject-level.lms-subject-level",
  "api::lms-academic-period.lms-academic-period",
  "api::lms-campus.lms-campus",
  "api::lms-strand.lms-strand",
  "api::lms-knowledge-point.lms-knowledge-point",
  "api::lms-class.lms-class",
  "api::lms-module.lms-module",
  "api::lms-announcement.lms-announcement",
  "api::lms-material.lms-material",
  "api::lms-class-recording.lms-class-recording",
  "api::lms-homework-video.lms-homework-video",
  "api::lms-writing-homework.lms-writing-homework",
  "api::lms-criterion.lms-criterion",
  "api::lms-writing-submission.lms-writing-submission",
  "api::lms-writing-ai-settings.lms-writing-ai-settings",
  "api::lms-online-test.lms-online-test",
  "api::lms-online-test-passage.lms-online-test-passage",
  "api::lms-online-test-question.lms-online-test-question",
  "api::lms-online-test-attempt.lms-online-test-attempt",
  "api::lms-online-test-answer.lms-online-test-answer",
  "api::lms-online-test-assignment.lms-online-test-assignment",
  "api::lms-exam-attempt-token.lms-exam-attempt-token",
  "api::lms-question-set.lms-question-set",
  "api::lms-question-set-item.lms-question-set-item",
  "api::lms-question-attempt.lms-question-attempt",
  "api::lms-learner-profile.lms-learner-profile",
  "api::lms-enrolment.lms-enrolment",
  "api::lms-event-log.lms-event-log",
  // lms-phase-19-timetable-attendance items 1 and 2.
  "api::lms-session.lms-session",
  "api::lms-attendance.lms-attendance",
  // lms-phase-20-families-consent items 1 to 3.
  "api::lms-guardian-link.lms-guardian-link",
  "api::lms-learner-consent.lms-learner-consent",
  "api::lms-family-enrolment.lms-family-enrolment",
  "api::lms-import-preview.lms-import-preview",
] as const);

export const LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS = Object.freeze([
  "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket",
] as const);

export const LMS_CONTENT_TYPE_UIDS = Object.freeze([
  ...LMS_DOMAIN_CONTENT_TYPE_UIDS,
  ...LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS,
] as const);

export const LMS_COMPONENT_UIDS = Object.freeze([
  "lms.rubric-tier",
  "lms.test-option",
] as const);

export const LMS_CONTENT_TYPE_SCHEMA_PATHS = Object.freeze({
  "api::lms-import-preview.lms-import-preview": "apps/backend/src/api/lms-import-preview/content-types/lms-import-preview/schema.json",
  "api::lms-level.lms-level": "apps/backend/src/api/lms-level/content-types/lms-level/schema.json",
  "api::lms-subject.lms-subject": "apps/backend/src/api/lms-subject/content-types/lms-subject/schema.json",
  "api::lms-subject-level.lms-subject-level": "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json",
  "api::lms-academic-period.lms-academic-period": "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json",
  "api::lms-campus.lms-campus": "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json",
  "api::lms-strand.lms-strand": "apps/backend/src/api/lms-strand/content-types/lms-strand/schema.json",
  "api::lms-knowledge-point.lms-knowledge-point": "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json",
  "api::lms-class.lms-class": "apps/backend/src/api/lms-class/content-types/lms-class/schema.json",
  "api::lms-module.lms-module": "apps/backend/src/api/lms-module/content-types/lms-module/schema.json",
  "api::lms-announcement.lms-announcement": "apps/backend/src/api/lms-announcement/content-types/lms-announcement/schema.json",
  "api::lms-material.lms-material": "apps/backend/src/api/lms-material/content-types/lms-material/schema.json",
  "api::lms-class-recording.lms-class-recording": "apps/backend/src/api/lms-class-recording/content-types/lms-class-recording/schema.json",
  "api::lms-homework-video.lms-homework-video": "apps/backend/src/api/lms-homework-video/content-types/lms-homework-video/schema.json",
  "api::lms-writing-homework.lms-writing-homework": "apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json",
  "api::lms-criterion.lms-criterion": "apps/backend/src/api/lms-criterion/content-types/lms-criterion/schema.json",
  "api::lms-writing-submission.lms-writing-submission": "apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json",
  "api::lms-writing-ai-settings.lms-writing-ai-settings": "apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json",
  "api::lms-online-test.lms-online-test": "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json",
  "api::lms-online-test-passage.lms-online-test-passage": "apps/backend/src/api/lms-online-test-passage/content-types/lms-online-test-passage/schema.json",
  "api::lms-online-test-question.lms-online-test-question": "apps/backend/src/api/lms-online-test-question/content-types/lms-online-test-question/schema.json",
  "api::lms-online-test-attempt.lms-online-test-attempt": "apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json",
  "api::lms-online-test-answer.lms-online-test-answer": "apps/backend/src/api/lms-online-test-answer/content-types/lms-online-test-answer/schema.json",
  "api::lms-online-test-assignment.lms-online-test-assignment": "apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json",
  "api::lms-exam-attempt-token.lms-exam-attempt-token": "apps/backend/src/api/lms-exam-attempt-token/content-types/lms-exam-attempt-token/schema.json",
  "api::lms-question-set.lms-question-set": "apps/backend/src/api/lms-question-set/content-types/lms-question-set/schema.json",
  "api::lms-question-set-item.lms-question-set-item": "apps/backend/src/api/lms-question-set-item/content-types/lms-question-set-item/schema.json",
  "api::lms-question-attempt.lms-question-attempt": "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json",
  "api::lms-learner-profile.lms-learner-profile": "apps/backend/src/api/lms-learner-profile/content-types/lms-learner-profile/schema.json",
  "api::lms-enrolment.lms-enrolment": "apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json",
  "api::lms-event-log.lms-event-log": "apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json",
  "api::lms-session.lms-session": "apps/backend/src/api/lms-session/content-types/lms-session/schema.json",
  "api::lms-attendance.lms-attendance": "apps/backend/src/api/lms-attendance/content-types/lms-attendance/schema.json",
  "api::lms-guardian-link.lms-guardian-link": "apps/backend/src/api/lms-guardian-link/content-types/lms-guardian-link/schema.json",
  "api::lms-learner-consent.lms-learner-consent": "apps/backend/src/api/lms-learner-consent/content-types/lms-learner-consent/schema.json",
  "api::lms-family-enrolment.lms-family-enrolment": "apps/backend/src/api/lms-family-enrolment/content-types/lms-family-enrolment/schema.json",
  "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket": "apps/backend/src/api/lms-public-rate-limit-bucket/content-types/lms-public-rate-limit-bucket/schema.json",
} as const);

export const LMS_COMPONENT_SCHEMA_PATHS = Object.freeze({
  "lms.rubric-tier": "apps/backend/src/components/lms/rubric-tier.json",
  "lms.test-option": "apps/backend/src/components/lms/test-option.json",
} as const);
