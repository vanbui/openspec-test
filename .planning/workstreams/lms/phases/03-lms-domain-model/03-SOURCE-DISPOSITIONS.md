# Phase 3 source attribute dispositions

**Researched:** 2026-11-04. **Status:** proposal input only; whole-batch approval remains pending.

Every explicit attribute in all 29 source content-type schemas and both components is listed below (248 attributes). Source reads used `LMS_SOURCE`; source paths below are relative to that read-only checkout. Target names follow the draft plus explicit retention proposals. Source JSON cells quote the observed attribute values; citations refer to the opened schema lines. [VERIFIED: source schema inventory in this document]

All target field names, enum translations, stricter constraints and replacement choices below are **[ASSUMED] proposals requiring the complete 03-01 batch review**, even where they preserve source behavior. Nothing here approves production changes. Fields not present in the draft must be added explicitly to the proposal JDL/schema matrix; no source field may disappear merely because the draft omitted it. [VERIFIED: .planning/workstreams/lms/phases/03-lms-domain-model/03-CONTEXT.md:37-43]

Target relation UIDs must use the content-type map; identity targets become `api::idambox-user.idambox-user`, never an LMS identity clone. Preserve source required/default/min/max/privacy semantics except the explicit changes listed, including server-owned derived keys and private media delivery. [ASSUMED]

## academic-period → lms-academic-period

<!-- DATA_85v6a1pr_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"displayName"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:5-5] | `name` | Rename; retain derived display label; retain year/type/sequence identity. [ASSUMED] |
| `"year"`: `{"type":"integer","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:19-22] | `year` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"type"`: `{"type":"enumeration","enum":["Term","Holiday"],"required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:17-17] | `periodType` | Rename and explicitly translate source enum to draft TERM/HOLIDAY; preserve sequence. [ASSUMED] |
| `"sequence"`: `{"type":"integer","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:28-31] | `sequence` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:32-34] | `startDate` | Retain datetime precision; flag draft LocalDate narrowing rather than silently truncate. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:35-37] | `endDate` | Retain datetime precision; flag draft LocalDate narrowing rather than silently truncate. [ASSUMED] |
| `"classes"`: `{"type":"relation","relation":"oneToMany","target":"api::class.class","mappedBy":"academicPeriod"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/academic-period/content-types/academic-period/schema.json:38-43] | `classes` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_85v6a1pr_END -->

## announcement → lms-announcement

<!-- DATA_fhldaq8g_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:15-18] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"bodyText"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:19-21] | `body` | Rename without loss. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:22-24] | `startDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:25-27] | `endDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"targetAudience"`: `{"type":"enumeration","required":true,"enum":["STUDENTS_ONLY","TUTOR_ONLY","EVERYONE"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:28-36] | `targetAudience` | Translate STUDENTS_ONLY→STUDENTS, TUTOR_ONLY→TUTORS, EVERYONE→ALL; scope by membership AND audience. [ASSUMED] |
| `"image"`: `{"type":"media","multiple":false,"allowedTypes":["images"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:37-43] | `image` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"classes"`: `{"type":"relation","relation":"manyToMany","target":"api::class.class","inversedBy":"announcements"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/announcement/content-types/announcement/schema.json:44-49] | `classes` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_fhldaq8g_END -->

## campus → lms-campus

<!-- DATA_ll79k74c_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"name"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/campus/content-types/campus/schema.json:16-19] | `name` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"code"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/campus/content-types/campus/schema.json:20-22] | `code` | Retain as stable reference key, unique; decouple from obsolete login-id generation. [ASSUMED] |
| `"lmsUsers"`: `{"type":"relation","relation":"oneToMany","target":"api::lmsuser.lmsuser","mappedBy":"campus"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/campus/content-types/campus/schema.json:23-28] | `learnerProfiles` | Replace inverse identity relation with inverse profile campus relation. [ASSUMED] |

<!-- DATA_ll79k74c_END -->

## class → lms-class

<!-- DATA_f8i7lv9a_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"className"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:15-18] | `className` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"description"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:22-24] | `startDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:25-27] | `endDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"zoomLink"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:28-30] | `zoomLink` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"classDayTime"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:31-33] | `classDayTime` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"announcements"`: `{"type":"relation","relation":"manyToMany","target":"api::announcement.announcement","mappedBy":"classes"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:34-39] | `announcements` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"modules"`: `{"type":"relation","relation":"oneToMany","target":"api::module.module","mappedBy":"class"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:40-45] | `modules` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"lmsUsers"`: `{"type":"relation","relation":"manyToMany","target":"api::lmsuser.lmsuser","mappedBy":"classes"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:46-51] | `students; tutors` | Replace mixed membership by two many-to-many IdamBox User relations; no membership entity. [ASSUMED] |
| `"coverImage"`: `{"type":"media","multiple":false,"required":false,"allowedTypes":["images","files"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:52-60] | `coverImage` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"subjectLevel"`: `{"type":"relation","relation":"manyToOne","target":"api::subject-level.subject-level","inversedBy":"classes","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:61-67] | `subjectLevel` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"academicPeriod"`: `{"type":"relation","relation":"manyToOne","target":"api::academic-period.academic-period","inversedBy":"classes","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/class/content-types/class/schema.json:68-74] | `academicPeriod` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_f8i7lv9a_END -->

## classrecording → lms-class-recording

<!-- DATA_c6mvpirm_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:14-17] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"description"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"videoFile"`: `{"type":"media","multiple":false,"allowedTypes":["videos"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:21-27] | `videoFile` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"vimeoVideoId"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:28-30] | `videoProviderId` | Rename provider reference; future provider adapter uses it. [ASSUMED] |
| `"vimeoEmbedUrl"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:31-33] | `videoEmbedUrl` | Rename; retain metadata; no provider operation in this phase. [ASSUMED] |
| `"vimeoThumbnailUrl"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:34-36] | `videoThumbnailUrl` | Rename; retain metadata. [ASSUMED] |
| `"videoDuration"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:37-39] | `videoDuration` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uploadDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:40-42] | `uploadDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uploadStatus"`: `{"type":"enumeration","enum":["PENDING","UPLOADING","COMPLETED","FAILED"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:43-51] | `uploadStatus` | Translate COMPLETED→READY; other values retained; actual upload workflows deferred. [ASSUMED] |
| `"module"`: `{"type":"relation","relation":"manyToOne","target":"api::module.module","inversedBy":"classRecordings","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/classrecording/content-types/classrecording/schema.json:52-58] | `module` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_c6mvpirm_END -->

## criterion → lms-criterion

<!-- DATA_u60q6h65_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"name"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/criterion/content-types/criterion/schema.json:14-17] | `name` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"tiers"`: `{"type":"component","component":"rubric.tier","repeatable":true,"required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/criterion/content-types/criterion/schema.json:18-23] | `tiers` | Retain required repeatable component; retarget rubric.tier→lms.rubric-tier. [ASSUMED] |
| `"writingHomeworks"`: `{"type":"relation","relation":"manyToMany","target":"api::writinghomework.writinghomework","mappedBy":"criteria"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/criterion/content-types/criterion/schema.json:24-29] | `writingHomeworks` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_u60q6h65_END -->

## enrolment → lms-enrolment

<!-- DATA_z5srey08_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"firstName"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:15-18] | `firstName` | Retain; do not lose split names to draft studentName. [ASSUMED] |
| `"lastName"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:19-22] | `lastName` | Retain; add draft studentName only as reviewed derived display value if needed. [ASSUMED] |
| `"email"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:23-26] | `contactEmail` | Rename; email validation; admin-only. [ASSUMED] |
| `"contactNumber"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:27-29] | `contactPhone` | Rename; admin-only. [ASSUMED] |
| `"guardianName"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:30-32] | `guardianName` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"guardianEmail"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:33-35] | `guardianEmail` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"guardianContactNumber"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:36-38] | `guardianPhone` | Rename; admin-only. [ASSUMED] |
| `"status"`: `{"type":"enumeration","enum":["pending","approved","rejected"],"default":"pending"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/enrolment/content-types/enrolment/schema.json:39-43] | `enrolmentStatus` | Rename and translate pending/approved/rejected→PENDING/APPROVED/REJECTED; default PENDING; no approval handler now. [ASSUMED] |

<!-- DATA_z5srey08_END -->

## eventlog → lms-event-log

<!-- DATA_p2y4rngs_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"eventType"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:15-18] | `eventType` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"occurredAt"`: `{"type":"datetime","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:19-22] | `occurredAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"userId"`: `{"type":"integer","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:23-26] | `userId` | Retain server-derived TARGET numeric subject id for existing event query shape; never copy source ids. [ASSUMED] |
| `"userDocumentId"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:27-30] | `userDocumentId` | Retain target subject document id; server-derived, private. [ASSUMED] |
| `"actorId"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:31-33] | `actor` | Replace source numeric actor id by draft IdamBox User relation; never carry source identity ids. [ASSUMED] |
| `"actorRole"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:34-36] | `actorRole` | Retain audit snapshot only, never authority. [ASSUMED] |
| `"sourceType"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:37-40] | `sourceType` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"sourceId"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:41-43] | `sourceId` | Retain server-derived target source-row id, never copy source ids. [ASSUMED] |
| `"sourceDocumentId"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:44-46] | `sourceDocumentId` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"dedupeKey"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:47-50] | `dedupeKey` | Retain required unique atomic dedupe key; append-only service. [ASSUMED] |
| `"payload"`: `{"type":"json","required":true,"default":{}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:51-55] | `payload` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"schemaVersion"`: `{"type":"integer","default":1}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/eventlog/content-types/eventlog/schema.json:56-59] | `schemaVersion` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |

<!-- DATA_p2y4rngs_END -->

## homeworkvideo → lms-homework-video

<!-- DATA_k0urntg5_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:14-17] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"description"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"videoFile"`: `{"type":"media","multiple":false,"allowedTypes":["videos"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:21-27] | `videoFile` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"vimeoVideoId"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:28-30] | `videoProviderId` | Rename provider reference. [ASSUMED] |
| `"vimeoEmbedUrl"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:31-33] | `videoEmbedUrl` | Rename; retain metadata. [ASSUMED] |
| `"vimeoThumbnailUrl"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:34-36] | `videoThumbnailUrl` | Rename; retain metadata. [ASSUMED] |
| `"videoDuration"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:37-39] | `videoDuration` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uploadDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:40-42] | `uploadDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uploadStatus"`: `{"type":"enumeration","enum":["PENDING","UPLOADING","COMPLETED","FAILED"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:43-51] | `uploadStatus` | Translate COMPLETED→READY; other values retained; operations deferred. [ASSUMED] |
| `"module"`: `{"type":"relation","relation":"manyToOne","target":"api::module.module","inversedBy":"homeworkVideos","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/homeworkvideo/content-types/homeworkvideo/schema.json:52-58] | `module` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_k0urntg5_END -->

## knowledgepoint → lms-knowledge-point

<!-- DATA_dg4912xz_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:15-18] | `title` | Retain required curriculum label; draft omits it. [ASSUMED] |
| `"description"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"code"`: `{"type":"string","required":true,"maxLength":40,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:22-29] | `code` | Retain canonical immutable code, unique and physically nonnull; do not substitute description-only draft. [ASSUMED] |
| `"subjectLevel"`: `{"type":"relation","relation":"manyToOne","target":"api::subject-level.subject-level","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:30-35] | `subjectLevel` | Retain REQUIRED effective relation and immutability. [ASSUMED] |
| `"strand"`: `{"type":"relation","relation":"manyToOne","target":"api::strand.strand","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:36-41] | `strand` | Retain REQUIRED effective relation and same-subject guard. [ASSUMED] |
| `"questions"`: `{"type":"relation","relation":"manyToMany","target":"api::onlinetestquestion.onlinetestquestion","mappedBy":"knowledgePoints"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:42-47] | `questions` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"answers"`: `{"type":"relation","relation":"manyToMany","target":"api::onlinetestanswer.onlinetestanswer","mappedBy":"knowledgePoints"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/schema.json:48-53] | `answers` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_dg4912xz_END -->

## level → lms-level

<!-- DATA_q6anip3m_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"name"`: `{"type":"string","required":true,"unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/level/content-types/level/schema.json:15-19] | `name` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"value"`: `{"type":"integer","required":true,"unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/level/content-types/level/schema.json:20-24] | `value` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"subjectLevels"`: `{"type":"relation","relation":"oneToMany","target":"api::subject-level.subject-level","mappedBy":"level"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/level/content-types/level/schema.json:25-30] | `subjectLevels` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_q6anip3m_END -->

## lmsuser → lms-learner-profile

<!-- DATA_ib3sdjf2_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"firstName"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:22-25] | `IdamBoxUser.firstName` | Replace with existing platform identity field. [ASSUMED] |
| `"lastName"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:26-29] | `IdamBoxUser.lastName` | Replace with existing platform identity field. [ASSUMED] |
| `"email"`: `{"type":"string","required":true,"unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:30-34] | `IdamBoxUser.email` | Replace with existing platform validated unique email. [ASSUMED] |
| `"contactNumber"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:35-37] | `contactPhone` | Move to learner profile; explicit draft addition. [ASSUMED] |
| `"username"`: `{"type":"string","required":false,"unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:38-42] | `IdamBoxUser.username` | Replace with platform username; no source campus prefix generator. [ASSUMED] |
| `"auth0UserId"`: `{"type":"string","unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:43-46] | `DROP` | Obsolete identity provider id; no source-data ETL. [ASSUMED] |
| `"betterAuthUserId"`: `{"type":"string","unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:47-50] | `DROP` | Obsolete identity provider id; no source-data ETL. [ASSUMED] |
| `"password"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:51-53] | `DROP` | Never copy credentials; platform identity write owns credential handling. [ASSUMED] |
| `"role"`: `{"type":"enumeration","required":true,"enum":["STUDENT","TUTOR"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:54-61] | `Role grants` | Replace STUDENT/TUTOR enum by Student birthright and explicit Tutor. [ASSUMED] |
| `"guardianName"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:62-64] | `guardianName` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"guardianEmail"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:65-67] | `guardianEmail` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"guardianContactNumber"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:68-70] | `guardianPhone` | Move and rename in profile. [ASSUMED] |
| `"classes"`: `{"type":"relation","relation":"manyToMany","target":"api::class.class","inversedBy":"lmsUsers"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:71-76] | `lms-class.students; lms-class.tutors` | Replace mixed inverse relation; membership determined by separate relations. [ASSUMED] |
| `"campus"`: `{"type":"relation","relation":"manyToOne","target":"api::campus.campus","inversedBy":"lmsUsers"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:77-82] | `campus` | Retain on profile. [ASSUMED] |
| `"writingHomeworkSubmissions"`: `{"type":"relation","relation":"oneToMany","target":"api::writinghomeworksubmission.writinghomeworksubmission","mappedBy":"student"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:83-88] | `lms-writing-submission.student` | Replace inverse source-identity relation; target owner is IdamBox User. [ASSUMED] |
| `"active"`: `{"type":"boolean","default":true,"required":true,"pluginOptions":{"content-manager":{"visible":true}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:16-16] | `IdamBoxUser.accountStatus` | Replace true/false with platform active/inactive status. [ASSUMED] |
| `"source"`: `{"type":"enumeration","enum":["enrol","manual"],"default":"manual","required":true,"pluginOptions":{"content-manager":{"visible":true}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:17-17] | `enrolmentSource` | Move and rename; translate enrol/manual→ENROL/MANUAL, default MANUAL. [ASSUMED] |
| `"gender"`: `{"type":"enumeration","enum":["male","female","non-binary","prefer not to say"],"default":null}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:110-114] | `gender` | Move to profile; preserve source enum and nullable default, explicitly add draft Gender enum. [ASSUMED] |
| `"dateOfBirth"`: `{"type":"date","default":null}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:115-118] | `dateOfBirth` | Move to profile; private personal data. [ASSUMED] |
| `"homeAddress"`: `{"type":"text","default":null}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:119-122] | `homeAddress` | Move to profile; private personal data. [ASSUMED] |
| `"daySchool"`: `{"type":"string","default":null}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:123-126] | `daySchool` | Move to profile; private personal data. [ASSUMED] |
| `"daySchoolLevel"`: `{"type":"enumeration","enum":["Y1","Y2","Y3","Y4","Y5","Y6","Y7","Y8","Y9","Y10","Y11","Y12"],"default":null}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:127-131] | `daySchoolLevel` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"points"`: `{"type":"integer","default":0,"min":0,"pluginOptions":{"content-manager":{"visible":true}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:132-141] | `points` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"passwordSet"`: `{"type":"boolean","default":false,"pluginOptions":{"content-manager":{"visible":true}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/lmsuser/content-types/lmsuser/schema.json:142-150] | `DROP` | Credential setup belongs to identity platform. [ASSUMED] |

<!-- DATA_ib3sdjf2_END -->

## material → lms-material

<!-- DATA_317kv6bq_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"description"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/material/content-types/material/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"pdf"`: `{"type":"media","multiple":false,"required":true,"allowedTypes":["files"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/material/content-types/material/schema.json:17-24] | `pdf` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"module"`: `{"type":"relation","relation":"manyToOne","target":"api::module.module","inversedBy":"materials","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/material/content-types/material/schema.json:25-31] | `module` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_317kv6bq_END -->

## module → lms-module

<!-- DATA_t93be51o_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:15-18] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"description"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:6-6] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"type"`: `{"type":"enumeration","enum":["lesson","test"],"default":"lesson","required":true,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:16-16] | `moduleType` | Rename; translate lesson/test→LESSON/TEST; default LESSON. [ASSUMED] |
| `"assessmentType"`: `{"type":"enumeration","enum":["practice","term","mock"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:31-34] | `assessmentType` | Translate practice/term/mock→PRACTICE/TERM/MOCK. [ASSUMED] |
| `"orderIndex"`: `{"type":"integer","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:35-38] | `orderIndex` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"class"`: `{"type":"relation","relation":"manyToOne","target":"api::class.class","inversedBy":"modules","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:39-45] | `lmsClass` | Rename required parent; no frontend-derived scope. [ASSUMED] |
| `"classRecordings"`: `{"type":"relation","relation":"oneToMany","target":"api::classrecording.classrecording","mappedBy":"module"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:46-51] | `classRecordings` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"materials"`: `{"type":"relation","relation":"oneToMany","target":"api::material.material","mappedBy":"module"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:52-57] | `materials` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"writingHomeworks"`: `{"type":"relation","relation":"oneToMany","target":"api::writinghomework.writinghomework","mappedBy":"module"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:58-63] | `writingHomeworks` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"homeworkVideos"`: `{"type":"relation","relation":"oneToMany","target":"api::homeworkvideo.homeworkvideo","mappedBy":"module"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:64-69] | `homeworkVideos` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"onlineTests"`: `{"type":"relation","relation":"oneToMany","target":"api::onlinetest.onlinetest","mappedBy":"module"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:70-75] | `onlineTests` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:76-78] | `startDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/module/content-types/module/schema.json:79-81] | `endDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |

<!-- DATA_t93be51o_END -->

## onlinetest → lms-online-test

<!-- DATA_ycj6tz5s_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:15-17] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"type"`: `{"type":"enumeration","enum":["module","entrance"],"default":"module","required":true,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:16-16] | `testType` | Rename; translate module/entrance→MODULE/ENTRANCE; enforce mutually exclusive module/subjectLevel targets. [ASSUMED] |
| `"deliveryMode"`: `{"type":"enumeration","enum":["online","offline"],"default":"online","required":true,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:27-35] | `deliveryMode` | Translate online/offline→ONLINE/OFFLINE; default ONLINE. [ASSUMED] |
| `"answerKeyConfirmedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:36-38] | `answerKeyConfirmedAt` | Retain protected review marker; future offline workflow owns mutations. [ASSUMED] |
| `"durationSeconds"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:39-41] | `durationSeconds` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:42-44] | `startDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:45-47] | `endDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"dueDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:48-50] | `dueDate` | Retain due-date-only and untimed test support. [ASSUMED] |
| `"module"`: `{"type":"relation","relation":"manyToOne","target":"api::module.module","inversedBy":"onlineTests"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:51-56] | `module` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"subjectLevel"`: `{"type":"relation","relation":"manyToOne","target":"api::subject-level.subject-level"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:57-61] | `subjectLevel` | Retain entrance-test parent; omitted from draft relation block. [ASSUMED] |
| `"passages"`: `{"type":"relation","relation":"oneToMany","target":"api::onlinetestpassage.onlinetestpassage","mappedBy":"onlinetest"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:62-67] | `passages` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"questions"`: `{"type":"relation","relation":"oneToMany","target":"api::onlinetestquestion.onlinetestquestion","mappedBy":"onlinetest"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:68-73] | `questions` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"submissions"`: `{"type":"relation","relation":"oneToMany","target":"api::onlinetestsubmission.onlinetestsubmission","mappedBy":"onlinetest"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/schema.json:74-79] | `submissions` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_ycj6tz5s_END -->

## onlinetestanswer → lms-online-test-answer

<!-- DATA_ov90doph_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"answerKey"`: `{"type":"string","private":true,"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:15-23] | `answerKey` | Retain private server-derived required unique attempt/question key; recompute from effective relations. [ASSUMED] |
| `"selectedOptionIndices"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:24-26] | `selectedOptionIndices` | Retain JSON; do not collapse to lossy selectedOptions TextBlob. [ASSUMED] |
| `"selectedOptionTexts"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:27-29] | `selectedOptionTexts` | Retain JSON snapshot. [ASSUMED] |
| `"correctOptionIndices"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:30-32] | `correctOptionIndices` | Retain protected JSON snapshot; pre-submit projection excludes. [ASSUMED] |
| `"correctOptionTexts"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:33-35] | `correctOptionTexts` | Retain protected JSON snapshot; pre-submit projection excludes. [ASSUMED] |
| `"isCorrect"`: `{"type":"boolean"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:36-38] | `isCorrect` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"pointsAwarded"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:39-41] | `pointsAwarded` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"submission"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestsubmission.onlinetestsubmission","inversedBy":"answers","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:42-48] | `attempt` | Rename required parent; retarget to lms-online-test-attempt. [ASSUMED] |
| `"question"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestquestion.onlinetestquestion","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:49-54] | `question` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"knowledgePoints"`: `{"type":"relation","relation":"manyToMany","target":"api::knowledgepoint.knowledgepoint","inversedBy":"answers"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestanswer/content-types/onlinetestanswer/schema.json:55-60] | `knowledgePoints` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_ov90doph_END -->

## onlinetestassignment → lms-online-test-assignment

<!-- DATA_tngr0c11_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"studentTestKey"`: `{"type":"string","private":true,"visible":false,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:15-22] | `studentTestKey` | Retain private nonnull unique pair key, server-derived. [ASSUMED] |
| `"examLinkTokenIdentifier"`: `{"type":"string","private":true,"visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:23-27] | `DROP→lms-exam-attempt-token` | Replace identity-session pointer by separate hashed expiring token; never redeem now. [ASSUMED] |
| `"assignedAt"`: `{"type":"datetime","visible":false,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:28-34] | `assignedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"examLinkSentAt"`: `{"type":"datetime","visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:35-38] | `sentAt` | Rename to draft timestamp. [ASSUMED] |
| `"sendCount"`: `{"type":"integer","default":0,"visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:39-43] | `sendCount` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"lastSentBy"`: `{"type":"integer","visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:44-47] | `lastSentBy` | Retain server-derived target actor id/snapshot for future delivery audit; never source id. [ASSUMED] |
| `"revokedAt"`: `{"type":"datetime","visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:48-51] | `revokedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"revokedBy"`: `{"type":"integer","private":true,"visible":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:52-56] | `revokedBy` | Retain server-derived target actor id/snapshot, private; revoke workflow deferred. [ASSUMED] |
| `"student"`: `{"type":"relation","relation":"manyToOne","target":"api::lmsuser.lmsuser","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:57-62] | `student` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"onlinetest"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetest.onlinetest","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestassignment/content-types/onlinetestassignment/schema.json:63-68] | `onlineTest` | Rename required parent. [ASSUMED] |

<!-- DATA_tngr0c11_END -->

## onlinetestpassage → lms-online-test-passage

<!-- DATA_1b1axba5_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"body"`: `{"type":"customField","customField":"global::math-markdown"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestpassage/content-types/onlinetestpassage/schema.json:15-18] | `body` | Retain global::math-markdown, backing type text. [ASSUMED] |
| `"images"`: `{"type":"media","multiple":true,"required":false,"allowedTypes":["images"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestpassage/content-types/onlinetestpassage/schema.json:19-26] | `images` | Retain MULTIPLE image relation; reject draft singular image narrowing. [ASSUMED] |
| `"onlinetest"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetest.onlinetest","inversedBy":"passages","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestpassage/content-types/onlinetestpassage/schema.json:27-33] | `onlineTest` | Rename required parent. [ASSUMED] |

<!-- DATA_1b1axba5_END -->

## onlinetestquestion → lms-online-test-question

<!-- DATA_w923tpcq_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"body"`: `{"type":"customField","customField":"global::math-markdown"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:15-18] | `body` | Retain global::math-markdown text; review draft required addition explicitly. [ASSUMED] |
| `"images"`: `{"type":"media","multiple":true,"required":false,"allowedTypes":["images"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:19-26] | `images` | Retain MULTIPLE image relation; reject draft singular image narrowing. [ASSUMED] |
| `"explanation"`: `{"type":"customField","customField":"global::math-markdown"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:27-30] | `explanation` | Retain global::math-markdown text; protected until result disclosure. [ASSUMED] |
| `"points"`: `{"type":"integer","default":1}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:31-34] | `points` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"questionType"`: `{"type":"enumeration","enum":["single","multiple"],"default":"single","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:35-40] | `answerMode` | Rename; translate single/multiple→SINGLE/MULTIPLE; default SINGLE. [ASSUMED] |
| `"difficulty"`: `{"type":"integer","min":1,"max":5}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:41-45] | `difficulty` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"order"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:46-48] | `order` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"options"`: `{"type":"component","repeatable":true,"component":"onlinetest.option"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:10-12] | `options` | Retarget onlinetest.option→lms.test-option; Document Service middleware checks full option data. [ASSUMED] |
| `"onlinetest"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetest.onlinetest","inversedBy":"questions","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:54-60] | `onlineTest` | Rename required parent. [ASSUMED] |
| `"passage"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestpassage.onlinetestpassage"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:61-65] | `passage` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"knowledgePoints"`: `{"type":"relation","relation":"manyToMany","target":"api::knowledgepoint.knowledgepoint","inversedBy":"questions"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/schema.json:66-71] | `knowledgePoints` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_w923tpcq_END -->

## onlinetestsubmission → lms-online-test-attempt

<!-- DATA_3ts1neq7_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"status"`: `{"type":"enumeration","enum":["in_progress","submitted"],"default":"in_progress","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:15-20] | `attemptStatus` | Rename; translate in_progress/submitted→IN_PROGRESS/SUBMITTED; default IN_PROGRESS. [ASSUMED] |
| `"studentTestKey"`: `{"type":"string","private":true,"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:21-29] | `studentTestKey` | Retain private nonnull unique pair key; source nullable hole must be closed. [ASSUMED] |
| `"submissionSource"`: `{"type":"enumeration","enum":["online","omr"],"default":"online","required":true,"column":{"notNullable":true},"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:30-43] | `attemptSource` | Rename; translate online/omr→ONLINE/OMR, trusted creation only. [ASSUMED] |
| `"score"`: `{"type":"decimal"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:44-46] | `score` | Retain decimal; flag draft Integer narrowing. [ASSUMED] |
| `"startedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:47-49] | `startedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"elapsedSeconds"`: `{"type":"integer","default":0}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:50-53] | `elapsedSeconds` | Retain elapsed time for pause/resume; no handler now. [ASSUMED] |
| `"lastResumedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:54-56] | `lastResumedAt` | Retain paused/running state marker; no handler now. [ASSUMED] |
| `"submittedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:57-59] | `submittedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"student"`: `{"type":"relation","relation":"manyToOne","target":"api::lmsuser.lmsuser","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:60-65] | `student` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"onlinetest"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetest.onlinetest","inversedBy":"submissions","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:66-72] | `onlineTest` | Rename required parent. [ASSUMED] |
| `"answers"`: `{"type":"relation","relation":"oneToMany","target":"api::onlinetestanswer.onlinetestanswer","mappedBy":"submission"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetestsubmission/content-types/onlinetestsubmission/schema.json:73-78] | `answers` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_3ts1neq7_END -->

## questionattempt → lms-question-attempt

<!-- DATA_kt45uezz_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"selectedOptionIndices"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:15-17] | `selectedOptionIndices` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"selectedOptionTexts"`: `{"type":"json"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:18-20] | `selectedOptionTexts` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"isCorrect"`: `{"type":"boolean"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:21-23] | `isCorrect` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"attemptedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:24-26] | `attemptedAt` | Make required as draft; server timestamp; no source data migration. [ASSUMED] |
| `"student"`: `{"type":"relation","relation":"manyToOne","target":"api::lmsuser.lmsuser","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:27-32] | `student` | Retarget required owner to IdamBox User; enforce matches questionSet.owner. [ASSUMED] |
| `"question"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestquestion.onlinetestquestion","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:33-38] | `question` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"questionset"`: `{"type":"relation","relation":"manyToOne","target":"api::questionset.questionset"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:39-43] | `questionSet` | Rename existing optional relation; retain source student/question/KP relation snapshots. [ASSUMED] |
| `"knowledgePoints"`: `{"type":"relation","relation":"manyToMany","target":"api::knowledgepoint.knowledgepoint"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/schema.json:44-48] | `knowledgePoints` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_kt45uezz_END -->

## questionset → lms-question-set

<!-- DATA_tmve4bxf_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"setKey"`: `{"type":"string","private":true,"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionset/content-types/questionset/schema.json:15-23] | `setKey` | Retain private server-owned unique owner/subjectLevel key. [ASSUMED] |
| `"title"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionset/content-types/questionset/schema.json:24-26] | `name` | Rename to draft name. [ASSUMED] |
| `"owner"`: `{"type":"relation","relation":"manyToOne","target":"api::lmsuser.lmsuser","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionset/content-types/questionset/schema.json:27-32] | `owner` | Retarget required owner to IdamBox User. [ASSUMED] |
| `"subjectLevel"`: `{"type":"relation","relation":"manyToOne","target":"api::subject-level.subject-level","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionset/content-types/questionset/schema.json:33-38] | `subjectLevel` | Retain REQUIRED grain for set uniqueness and mastery; draft subject alone is insufficient. [ASSUMED] |
| `"items"`: `{"type":"relation","relation":"oneToMany","target":"api::questionsetitem.questionsetitem","mappedBy":"questionset"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionset/content-types/questionset/schema.json:39-44] | `items` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_tmve4bxf_END -->

## questionsetitem → lms-question-set-item

<!-- DATA_yajghrdz_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"itemKey"`: `{"type":"string","private":true,"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:15-23] | `itemKey` | Retain private server-owned unique set/question key. [ASSUMED] |
| `"order"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:24-26] | `order` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"addedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:27-29] | `addedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"resolvedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:30-32] | `resolvedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"masteryStreak"`: `{"type":"integer","default":0}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:33-36] | `masteryStreak` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"nextReviewAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:37-39] | `nextReviewAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"questionset"`: `{"type":"relation","relation":"manyToOne","target":"api::questionset.questionset","inversedBy":"items","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:40-46] | `questionSet` | Rename required parent. [ASSUMED] |
| `"question"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestquestion.onlinetestquestion","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:47-52] | `question` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"sourceAnswer"`: `{"type":"relation","relation":"manyToOne","target":"api::onlinetestanswer.onlinetestanswer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/questionsetitem/content-types/questionsetitem/schema.json:53-57] | `sourceAnswer` | Retain provenance link; enforce same owner/question chain. [ASSUMED] |

<!-- DATA_yajghrdz_END -->

## strand → lms-strand

<!-- DATA_sb3rapb8_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"name"`: `{"type":"string","required":true,"maxLength":200,"column":{"notNullable":true}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/strand/content-types/strand/schema.json:26-33] | `name` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uniqueKey"`: `{"type":"string","private":true,"column":{"notNullable":true},"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/strand/content-types/strand/schema.json:34-45] | `uniqueKey` | Retain private nonnull canonical subject/name uniqueness key. [ASSUMED] |
| `"subject"`: `{"type":"relation","relation":"manyToOne","target":"api::subject.subject","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/strand/content-types/strand/schema.json:46-51] | `subject` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_sb3rapb8_END -->

## subject → lms-subject

<!-- DATA_hhikcsv2_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"name"`: `{"type":"string","required":true,"unique":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject/content-types/subject/schema.json:15-19] | `name` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"displayOrder"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject/content-types/subject/schema.json:20-22] | `displayOrder` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"subjectLevels"`: `{"type":"relation","relation":"oneToMany","target":"api::subject-level.subject-level","mappedBy":"subject"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject/content-types/subject/schema.json:23-28] | `subjectLevels` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_hhikcsv2_END -->

## subject-level → lms-subject-level

<!-- DATA_hjc38zmy_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"displayName"`: `{"type":"string"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/schema.json:5-5] | `displayName` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"uniqueKey"`: `{"type":"string","private":true,"pluginOptions":{"content-manager":{"visible":false}}}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/schema.json:19-27] | `uniqueKey` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"subject"`: `{"type":"relation","relation":"manyToOne","target":"api::subject.subject","inversedBy":"subjectLevels","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/schema.json:28-34] | `subject` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"level"`: `{"type":"relation","relation":"manyToOne","target":"api::level.level","inversedBy":"subjectLevels","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/schema.json:35-41] | `level` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"classes"`: `{"type":"relation","relation":"oneToMany","target":"api::class.class","mappedBy":"subjectLevel"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/schema.json:42-47] | `classes` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |

<!-- DATA_hjc38zmy_END -->

## writinghomework → lms-writing-homework

<!-- DATA_4r6ogrhu_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"title"`: `{"type":"string","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:15-18] | `title` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"promptText"`: `{"type":"text","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:19-22] | `promptText` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"promptImage"`: `{"type":"media","multiple":false,"required":false,"allowedTypes":["images"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:23-30] | `promptImage` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"startDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:31-33] | `startDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"endDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:34-36] | `endDate` | Retain access-window end distinct from dueDate. [ASSUMED] |
| `"dueDate"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:37-39] | `dueDate` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"criteria"`: `{"type":"relation","relation":"manyToMany","target":"api::criterion.criterion","inversedBy":"writingHomeworks"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:40-45] | `criteria` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"module"`: `{"type":"relation","relation":"manyToOne","target":"api::module.module","inversedBy":"writingHomeworks","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:46-52] | `module` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"writingHomeworkSubmissions"`: `{"type":"relation","relation":"oneToMany","target":"api::writinghomeworksubmission.writinghomeworksubmission","mappedBy":"writingHomework"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomework/content-types/writinghomework/schema.json:53-58] | `submissions` | Rename inverse only; preserve required submission parent. [ASSUMED] |

<!-- DATA_4r6ogrhu_END -->

## writinghomeworkai → lms-writing-ai-settings

<!-- DATA_cvseta20_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"feedbackPrompt"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworkai/content-types/writinghomeworkai/schema.json:13-15] | `feedbackPrompt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"rubricPrompt"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworkai/content-types/writinghomeworkai/schema.json:16-18] | `rubricPrompt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"correctionPrompt"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworkai/content-types/writinghomeworkai/schema.json:19-21] | `correctionPrompt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |

<!-- DATA_cvseta20_END -->

## writinghomeworksubmission → lms-writing-submission

<!-- DATA_f5l6fagj_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"submissionText"`: `{"type":"text","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:14-17] | `submissionText` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"status"`: `{"type":"enumeration","enum":["draft","submitted"],"default":"draft","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:18-23] | `submissionStatus` | Rename; translate draft/submitted→DRAFT/SUBMITTED; default DRAFT. [ASSUMED] |
| `"submittedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:24-26] | `submittedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"aiFeedback"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:27-29] | `aiDraftFeedback` | Rename advisory stored draft. [ASSUMED] |
| `"aiCorrection"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:30-32] | `aiDraftCorrection` | Rename advisory stored draft. [ASSUMED] |
| `"aiRubric"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:33-35] | `aiDraftRubric` | Rename advisory stored draft. [ASSUMED] |
| `"tutorFeedback"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:36-38] | `tutorFeedback` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"tutorCorrection"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:39-41] | `tutorCorrection` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"tutorRubric"`: `{"type":"text"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:42-44] | `tutorRubric` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"finalScore"`: `{"type":"integer"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:45-47] | `finalScore` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"markedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:48-50] | `markedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"writingHomework"`: `{"type":"relation","relation":"manyToOne","target":"api::writinghomework.writinghomework","inversedBy":"writingHomeworkSubmissions","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:51-57] | `writingHomework` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"student"`: `{"type":"relation","relation":"manyToOne","target":"api::lmsuser.lmsuser","inversedBy":"writingHomeworkSubmissions","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:58-64] | `student` | Retain relation and inverse semantics; retarget mapped content type; enforce effective parent consistency. [ASSUMED] |
| `"aiRequestedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:65-67] | `aiRequestedAt` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"aiJobStatus"`: `{"type":"enumeration","enum":["queued","running","done","failed","failed_permanent"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:68-71] | `IdamboxJob.status` | Replace queue state; do not retain duplicate enum. [ASSUMED] |
| `"aiCronAttempts"`: `{"type":"integer","default":0,"min":0}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:72-76] | `IdamboxJob.attempts` | Replace queue attempts; no queue scanner. [ASSUMED] |
| `"published"`: `{"type":"boolean","default":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:77-80] | `published` | Retain required false default; deny client writes; no release mutation in this phase. [ASSUMED] |
| `"publishedAt"`: `{"type":"datetime"}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/api/writinghomeworksubmission/content-types/writinghomeworksubmission/schema.json:81-83] | `releasedAt` | Replace reserved system timestamp with business release field; explicit batch amendment; future publish handler only. [ASSUMED] |

<!-- DATA_f5l6fagj_END -->

## onlinetest/option → lms.test-option

<!-- DATA_ykpr7his_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"text"`: `{"type":"customField","customField":"global::math-markdown-inline","required":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/components/onlinetest/option.json:8-12] | `text` | Retain global::math-markdown-inline with text backing; source component is not plain varchar. [ASSUMED] |
| `"image"`: `{"type":"media","multiple":false,"allowedTypes":["images"]}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/components/onlinetest/option.json:13-17] | `image` | Retain multiplicity/allowed types; private upload provider and server-authorized delivery. [ASSUMED] |
| `"isCorrect"`: `{"type":"boolean","default":false}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/components/onlinetest/option.json:18-21] | `isCorrect` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |

<!-- DATA_ykpr7his_END -->

## rubric/tier → lms.rubric-tier

<!-- DATA_ys3g3qu8_START -->

| Source attribute and literal definition | Opened source | Target | Disposition proposal |
|---|---|---|---|
| `"points"`: `{"type":"integer","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/components/rubric/tier.json:8-11] | `points` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |
| `"description"`: `{"type":"text","required":true}` | [VERIFIED: $LMS_SOURCE/apps/backend/src/components/rubric/tier.json:12-15] | `description` | Retain source type, required/default/range/null semantics; add omitted draft field explicitly. [ASSUMED] |

<!-- DATA_ys3g3qu8_END -->

## Additions absent from source

| Target surface | Required proposal |
|---|---|
| lms-learner-profile | Required one-to-one `idamboxUser`, private learner fields above; unique persisted identity key/invariant if relation uniqueness alone is insufficient on either engine. [ASSUMED] |
| lms-exam-attempt-token | `tokenHash` private required unique string, `expiresAt` required datetime, `usedAt` nullable datetime, required `assignment` relation; no plaintext, issue or redemption path. [VERIFIED: docs/migration/lms/lms-datamodel.draft.jdl:249-254,309] |
| lms-writing-submission | `releasedAt` nullable business timestamp, `publishedBy` IdamBox User relation and `aiDraftJob` relation to the CURRENT platform job UID. Review coherence constraints; new drafts cannot be released. [ASSUMED] |
| lms-writing-homework | `writingType` optional draft field; retain without inventing enum. [VERIFIED: docs/migration/lms/lms-datamodel.draft.jdl:154-159] |
| lms-criterion | Draft `description` optional text in addition to source tiers. [VERIFIED: docs/migration/lms/lms-datamodel.draft.jdl:162-165] |
| lms-material | Draft `title` required string in addition to source `description` and private PDF; no imported rows need a backfill. [VERIFIED: docs/migration/lms/lms-datamodel.draft.jdl:134-136] |
| lms-enrolment | Draft campus/provisionedUser relations retained; studentName must be derived from retained firstName/lastName or explicitly reviewed as a stored field. [ASSUMED] |
| lms-question-attempt | Draft questionSetItem relation retained alongside source owner/question/questionSet snapshots; validate all agree. [ASSUMED] |
| lms-question-set | Draft subject relation can be derived from retained subjectLevel; do not store two conflicting authority chains without reviewed consistency checks. [ASSUMED] |

## Approval completeness rules

03-01 must resolve each row into an exact target attribute, constraint/default, relation owner/inverse, storage type, privacy/projection, migration/restart/rollback and test. The companion is a reconciliation inventory, not a production schema or a partial approval. All additive choices above are reviewed in the same complete batch before schema mutation. No source data, migrations, credentials, dependencies or history are copied. [VERIFIED: .planning/workstreams/lms/phases/03-lms-domain-model/03-CONTEXT.md:24-43]

