# lms: Phase 16 Student clarity (decision 3, Phase 16 part)

**Status:** Proposed 2026-11-27 by the lms workstream (v2.0 Phase 16). **Approved as written by the operator on 2026-11-27** (see "Operator decision").
**Affected workstreams:** `lms` consumes the operations below. `csrm` consumes none of these LMS operations, but shares `apps/backend`, its policies and `docs/references/specification.json`; its compatibility and standing-gate obligations apply. `iam` and `demo`: no proposed change.
**Roadmap decision:** decision 3, the shared-contract batch, Phase 16 part. The approval of `docs/contract-gaps/lms-phase-15-response-shapes.md` covers only Phase 15. This record neither inherits that approval nor approves Phase 17.
**Context:** `.planning/workstreams/lms/phases/16-student-clarity/16-CONTEXT.md`, P16-01 to P16-24. Migration decisions D-01 to D-30 remain fixed; the practice-content restriction in item 2 is explicitly flagged for operator review.

## Summary

One proposed batch with six items. The JSON below defines proposed schema fragments/additions, not edits to the authoritative specification. Paths in the table are served paths including `/api`; specification paths omit the `/api` server prefix. Existing operation IDs remain unchanged. New schema names are proposals only.

| # | Operation | Change | Requirement | Finding |
|---|---|---|---|---|
| 1 | `GET /api/v1/lms/online_tests` (`lms/list-online-tests`) | Add an own-attempt summary to each list row | STU-18, STU-19 | LUAT-010, LUAT-013, LUAT-034 |
| 2 | New `GET /api/v1/lms/practice/{subjectId}/topics` (`lms/list-practice-topics`); existing `POST /api/v1/lms/question_sets/materialize` (`lms/materialize-question-set`); existing `GET /api/v1/lms/practice/{subjectId}` (`lms/get-practice`) | Scoped topic catalogue, explicit bank selection, topic/all-item filters | STU-23; STU-21, STU-22 practice links | LUAT-017, LUAT-020, LUAT-011 |
| 3 | `GET /api/v1/lms/progress/mastery` (`lms/get-mastery`) | Include committed practice observations in existing counts | STU-22, STU-23 | LUAT-016, LUAT-020 |
| 4 | `GET /api/v1/lms/progress/score_trend` (`lms/get-score-trend`) | Add named test and subject-level metadata to each point | STU-22 | LUAT-015 |
| 5 | `GET /api/v1/lms/online_tests/{testId}/result` (`lms/get-online-test-result`); `POST /api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit` (`lms/submit-online-test-attempt`) | Self-contained result definition, validated durable submission origin | STU-21 | LUAT-011, LUAT-012 |
| 6 | Existing submit operation above and `POST /api/v1/lms/question_sets/materialize` | Automatic, idempotent mistake materialisation as a submission postcondition | STU-23 | LUAT-017 |

**Content types:** none changed by any item. No new field, relation, enum, JDL entity, table, or migration is proposed. Item 2 uses existing question sets/items and their keys; item 3 reads existing question attempts; item 5 extends an existing audit event's JSON payload. Item 2 adds one route/FunctionAPI/catalogue grant under the existing Student capability, with a record policy; no new role or cross-application grant. All remain subject to approval.

## Existing reads that already cover the other needs

- Homework list, feed, detail and own submission reads already provide prompt, rubric tiers, own draft/status and released feedback for STU-19/STU-20. Reuse them for one writing page and To do. No new homework endpoint.
- Class/module reads already supply class names, subject-levels, resource IDs and dates. Complete pagination supports verified joins with test summaries; no duplicate own-attempt field on class/module responses.
- Result already returns stored per-answer correctness/points plus explanations and topic names in analysis. No new correctness/explanation read. The missing closed-test definition and origin are item 5.
- Progress already accepts subjectId, levelId and time filters. Mastery already has names from Phase 15. Filtering cannot identify a test title from an anonymous trend point: item 4 is necessary.
- Practice answers already update item review state transactionally and return their explanation after the answer. That is not Progress topic mastery: item 3 is necessary. Existing practice GET only returns due items in existing owned sets; it cannot populate a new subject or select a topic: item 2 is necessary.
- Announcements already have paginated list and detail reads; classId on the list is optional in the specification. Working safe links, an all-announcements page, removal of internal display metadata/refresh controls, mobile summaries and disclosures are web-only (STU-24/STU-25).

Evidence: `apps/backend/src/api/lms-online-test/routes/attempts.ts`, `apps/backend/src/api/lms-question-set/routes/practice.ts`, `apps/backend/src/api/lms-learner-profile/routes/progress.ts`, `apps/backend/src/api/lms-announcement/routes/announcements.ts`, their controllers, `apps/backend/src/lms/http/academic.ts`, `apps/backend/src/lms/attempts/start-save.ts`, `student-detail.ts`, `submit-result.ts`, `apps/backend/src/lms/practice/operations.ts`, `apps/backend/src/lms/model/practice.ts`, `apps/backend/src/lms/progress/aggregates.ts`, `apps/backend/src/lms/scope/operations.ts`, `filters.ts`, `predicates.ts`, `projection.ts`, `apps/backend/src/policies/lms-record-scope.ts`, `apps/backend/src/lms/http/schemas.ts`, and `docs/references/specification.json`.

## Shared admission and release rules (apply to every item)

Authenticate through the existing Keycloak strategy, require the LMS app enabled and the matching Role → Function → FunctionAPI grant, then enforce current record scope inside Strapi. Reject unknown input, owner/student overrides, arbitrary population and widening filters. Student identity always comes from admission. A Student reads only their own attempts and their enrolled classes; a dual Tutor/Student token must not gain Tutor projections through a Student operation. Keep private, no-store response behaviour for personal data.

Nothing reveals `ai*`, `tutor*`, `finalScore` or `isCorrect` before release (D-14). Writing remains Tutor-publish-only. Current objective-test operations use an own SUBMITTED attempt as their existing result-release gate; practice reveals only the caller's just-committed answer after the answer transition. Preserve these existing explicit boundaries. No list, catalogue, player, bank-selection read or unanswered practice item exposes correctness, answer keys or explanations. Derived aggregates cannot include draft/unreleased marks. No new endpoint serves audit events or another Student's data.

**Release boundaries (settled, no operator question).** The milestone's "Publish is the only release" rule governs Tutor-marked work: writing marks and feedback (`ai*`, `tutor*`, `finalScore`, D-14), amendments (TUT-12) and term reports (RPT-01). Objective-test correctness has been released by the Student's own submission since v1.0: the LMS migration rules withhold `isCorrect` "until an attempt is submitted", and that is the boundary the approved v1.0 contract enforces. This proposal keeps both boundaries exactly as they are. It adds no Tutor publication step for objective tests and widens neither gate.

## 1. Own attempt state on test lists

**Gap.** The list service projects `online-test-player` definitions and never joins the caller's attempt. Neither class modules nor the dashboard can distinguish Not started, In progress or Submitted from availability. The result GET can only read submitted attempts; calling it for every test cannot supply in-progress state. Starting an attempt to discover status would write on navigation.

**Proposed shape.** Add required `ownAttempt` to each item of `LmsListOnlineTestsResponse`, without changing the shared player definition schema or nested class/module schemas. Proposed component `LmsOwnTestState`:

```json
{
  "oneOf": [
    {
      "type": "object", "additionalProperties": false,
      "required": ["state"],
      "properties": { "state": { "enum": ["NOT_STARTED", "MISSED"] } }
    },
    {
      "type": "object", "additionalProperties": false,
      "required": ["state", "attemptId"],
      "properties": {
        "state": { "const": "IN_PROGRESS" },
        "attemptId": { "type": "string", "pattern": "^[a-z0-9]{24}$" }
      }
    },
    {
      "type": "object", "additionalProperties": false,
      "required": ["state", "attemptId", "score", "submittedAt"],
      "properties": {
        "state": { "const": "SUBMITTED" },
        "attemptId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "score": { "type": ["number", "null"], "minimum": 0, "maximum": 100 },
        "submittedAt": { "type": ["string", "null"], "format": "date-time" }
      }
    }
  ]
}
```

`score` keeps the stored percentage meaning and is null if absent, never synthesised from elapsed time. A submitted row links by its testId to the existing own-result operation. The server selects only `(admitted Student, this test)`; the existing single-attempt uniqueness remains authoritative. SUBMITTED wins, then IN_PROGRESS; otherwise MISSED only after a known endDate is strictly past the single server cutoff, else NOT_STARTED. Availability is separate. Do not infer a missed test from dueDate, create attempts on GET, or expire/submit an attempt as a list side effect. Corrupt duplicate attempts fail closed rather than selecting somebody else's or inventing a latest attempt.

**Authorisation and record scope.** Apply shared rules above. Begin with the existing admitted test collection (enrolled MODULE classes plus already-authorised ENTRANCE assignments); never widen it from an attempt join. A caller's attempts never expose a foreign class, expired/revoked assignment or Tutor-only record. Other Students' attempt IDs, scores and counts are absent. No attempt answers or pre-release fields in any list row.

**Backward compatibility.** Additive response-only change to this operation. Existing fields, order and pagination retain meaning. Compose a list-specific schema instead of adding ownAttempt to every use of `LmsOnlineTestSafe`. No request, route or grant change for this item. Strict validators and the LMS generated client must be updated together when approved.

**Tests.** Not started, future, missed boundary, overdue-but-open, in-progress, expired in-progress, submitted and missing score; offline/OMR behaviour; all pages; two Students sharing a test; foreign class, revoked entrance assignment, dual-role projection, no GET writes and no correctness leak. Web tests must verify the same state after submit on test list, dashboard and class page. **Content-type change:** none.

## 2. Enrolled subject/topic practice without an own test first

**Gap.** `get-practice` filters due items of owned sets; `materialize-question-set` accepts only attemptId. There is no authorised knowledge-point catalogue or safe way to select a bank question before the Student has an attempt. The model permits an item without sourceAnswer; it already has owner/subject-level and set/question unique keys.

**Proposed eligibility.** Use complete MODULE → module → enrolled class → subjectLevel chains only, matching the requested subject and level. A bank question's test must have a valid endDate strictly before the current server cutoff. Exclude entrance tests, still-live/future tests, unknown close times, ambiguous parents, foreign classes and mismatched question/topic subject-levels. This permits a Student who never sat a test to practise a closed test's questions without disclosing future assessments. Ownership of an old set is not sufficient after enrolment removal. Apply this recheck on catalogue, practice read, materialisation and answer/replay. Existing own submitted-mistake items retain their current release eligibility while still requiring their enrolled parent class (or the existing valid entrance-assignment scope); they are not a way to turn an entrance test into global bank content.

**Operator review limit.** There is no practice-publication flag today. Empty eligible content remains empty. “Any subject” is interpreted as any currently enrolled subject-level, not all centre classes or future assessments. If the operator requires populated practice for every subject immediately, dedicated approved authoring/publication scope is needed; this record does not invent it.

**Proposed shape A: catalogue.** New Student operation `lms/list-practice-topics`, GET `/api/v1/lms/practice/{subjectId}/topics`, with required path subjectId, optional levelId, and existing page/pageSize conventions (1+, 1..100, defaults 1/25). A narrowing level filter must match an enrolled subject-level. Response:

```json
{
  "type": "object", "additionalProperties": false, "required": ["data", "meta"],
  "properties": {
    "data": {
      "type": "array",
      "items": {
        "type": "object", "additionalProperties": false,
        "required": ["knowledgePointId", "title", "code", "subjectLevel", "questionCount"],
        "properties": {
          "knowledgePointId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
          "title": { "type": "string" },
          "code": { "type": ["string", "null"] },
          "subjectLevel": { "$ref": "#/components/schemas/LmsSubjectLevelSafe" },
          "questionCount": { "type": "integer", "minimum": 0 }
        }
      }
    },
    "meta": {
      "type": "object", "additionalProperties": false, "required": ["pagination"],
      "properties": {
        "pagination": {
          "type": "object", "additionalProperties": false,
          "required": ["page", "pageSize", "pageCount", "total"],
          "properties": {
            "page": { "type": "integer", "minimum": 1 },
            "pageSize": { "type": "integer", "minimum": 1, "maximum": 100 },
            "pageCount": { "type": "integer", "minimum": 0 },
            "total": { "type": "integer", "minimum": 0 }
          }
        }
      }
    }
  }
}
```

Include enrolled subject-level reference topics with zero eligible questions so an empty bank is explicit; questionCount counts distinct eligible questions after scope filtering. Order by title then documentId before pagination. The web obtains subjects from complete enrolled-class reads, including subjects with no own attempts or sets. No raw question bank, Student history or answer key is returned by this catalogue.

**Proposed shape B: explicit selection.** Extend `LmsMaterializeQuestionSetRequest.data` to oneOf the existing attempt form and the selection form below. No GET materialises. One selection is one subject-level and optional topic, at most 25 eligible questions per selection, deterministic authored order then documentId. The response remains `LmsMaterializeQuestionSetResponse` with safe pre-answer question projections. Repeated selections reuse set/item keys and preserve review history; an empty selection returns the existing scoped empty set, not an invented question.

```json
{
  "oneOf": [
    {
      "type": "object", "additionalProperties": false, "required": ["attemptId"],
      "properties": { "attemptId": { "type": "string", "pattern": "^[a-z0-9]{24}$" } }
    },
    {
      "type": "object", "additionalProperties": false, "required": ["subjectLevelId"],
      "properties": {
        "subjectLevelId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "knowledgePointId": { "type": "string", "pattern": "^[a-z0-9]{24}$" }
      }
    }
  ]
}
```

**Proposed shape C: practice narrowing.** Add these optional query parameters to `get-practice`; absence preserves the current due-only behaviour. Filter before counts/pagination. `all` means all eligible selected items, including not-yet-due items, and never all Students or all classes.

```json
{
  "knowledgePointId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
  "levelId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
  "review": { "type": "string", "enum": ["due", "all"], "default": "due" }
}
```

**Authorisation and record scope.** Shared rules plus the eligibility above. New catalogue route needs the existing app/auth/grant/record-policy chain, explicit operation descriptor, served operation and Student catalogue grant, never a generic knowledge-point content API. Materialisation chooses owner from admission and subject-level from current enrolment. A guessed topic must not reveal that another class's question exists. `create-practice-attempt` retains its current request and checks stored set/item/question ownership plus renewed eligibility; an expired scope refuses even an idempotent replay. Return explanations/correctness only for the answered stored item, under the existing post-answer gate. Private file reads remain separately authorised.

**Backward compatibility.** Existing attemptId form and materialisation response stay valid; the new request branches are mutually exclusive. Existing practice GET and answer POST keep defaults/shapes. The new route/grant is additive and LMS-scoped. Tightening stale-set class access is intentional privacy enforcement and must be tested/documented rather than silently described as an unchanged permission rule. No automatic creation on catalogue/read, no unbounded bank response.

**Tests.** Enrolled subject without own test/set; multiple levels with identical topic titles; empty bank; closed versus live/future/unknown-end tests; foreign topic/class; zero GET writes; deterministic bounded selection and duplicate/concurrent selection; no overwritten streak/sourceAnswer; due/all/topic pagination and no leaked count; replay after removal; pre-answer media and correctness stripping. Include policy/catalogue/authorization-matrix and real-service tests, not only mocked UI fixtures. **Content-type change:** none.

## 3. Practice observations in topic mastery

**Gap.** `serveProgress` queries only online-test attempts. `computeMasteryUpdate` and model middleware update practice-item scheduling, not the topic aggregate displayed in Progress/Mastery. The source's read-only combined-mastery helper confirms the domain distinction between historical accuracy and scheduling.

**Proposed shape.** No new properties. These existing per-topic numeric fields acquire explicitly documented combined-source meaning; Phase 15's knowledgePoint name object and knowledgePointId remain unchanged:

```json
{
  "type": "object",
  "required": ["correct", "total", "mastery"],
  "properties": {
    "correct": { "type": "integer", "minimum": 0 },
    "total": { "type": "integer", "minimum": 0 },
    "mastery": { "type": ["number", "null"], "minimum": 0, "maximum": 1 }
  }
}
```

`total` is the existing eligible submitted test answer–topic count plus eligible persisted practice attempt–topic count. Count each distinct topic link once per answer/attempt. `correct` counts true correctness in that union; mastery is correct/total or null when zero. Preserve the existing treatment of ungraded test answers rather than silently rewriting historical test meaning. Practice joins question knowledgePoints only after complete question/subject-level validation and uses committed rows; retrying the same requestId cannot add another observation. No correctness is inferred from streak, nextReviewAt or resolvedAt. Existing subject/level filters apply to both sources and from/to filter submittedAt versus attemptedAt inclusively. Practice-only topics are included. Score trend and subject test mean remain test-only.

**Authorisation and record scope.** Shared rules; intersect both sources with admitted own Student and current enrolled-class/valid assignment parent scope, never the sets of a peer or Tutor cohort. Validate every question/test/topic parent chain. A corrupt cross-parent row contributes nothing; it cannot widen scope. No pre-release test observations or stored unpublished writing marks enter the aggregate. Return aggregate counts only, no attempt IDs or protected fields.

**Backward compatibility.** Shape-compatible but an intentional aggregate semantic change: clients see revised totals/accuracy when practice exists. Existing test-only results are unchanged absent a scope correction. Document this in the approved contract; do not call it purely additive data. No persisted recomputation or new content field required.

**Tests.** Test-only baseline, practice-only topic, mixed topics/sources, duplicate topic links, same request replay, successive genuine answers, ratio unchanged but totals changed, wrong answer, subject/level/date boundaries, removed enrolment, other Student, corrupt parents, draft/pre-release exclusion. **Content-type change:** none.

## 4. Named test points for per-subject trends

**Gap.** `scorePoint` returns date, score and totalPoints only. Even one request per subject cannot establish a test name or distinguish two tests submitted at the same instant. A client-side join by percentage/date is unsafe and ambiguous.

**Proposed shape.** Each existing `LmsGetScoreTrendResponse.data` item gains required `test` and `subjectLevel`; existing date/score/totalPoints retain meaning:

```json
{
  "type": "object", "required": ["test", "subjectLevel"],
  "properties": {
    "test": {
      "type": "object", "additionalProperties": false, "required": ["documentId", "title"],
      "properties": {
        "documentId": { "type": "string", "pattern": "^[a-z0-9]{24}$" },
        "title": { "type": "string" }
      }
    },
    "subjectLevel": { "$ref": "#/components/schemas/LmsSubjectLevelSafe" }
  }
}
```

Use the complete MODULE parent chain already checked by the service. Retain chronological submittedAt order and a stable test/document tie. `score` is percentage, totalPoints is the authored maximum, and a zero-point test keeps a null ratio. No practice observations are added to this test trend. No new endpoint or extra score query.

**Authorisation and record scope.** Shared rules. Resolve metadata only from the own eligible submitted attempt's currently enrolled parent class. No foreign class label is added to an otherwise scoped point; incomplete/mismatched chains are excluded before projection. Metadata contains curriculum labels only, no marking fields or unpublished results.

**Backward compatibility.** Additive properties to the existing point schema; request filters and numeric meanings unchanged. Strict response validators/client declarations change together after approval. **Tests.** Two subjects/levels, colliding dates and scores with different test names, zero-point/null score, filtering and stable ties, other Student and removed class, incomplete parent chains; web chart/table labels and safe empty state. **Content-type change:** none.

## 5. Result after close and trustworthy timed-submission label

**Gap.** Current result already supplies stored points/correctness/explanations/topics, but the web also calls `get-online-test` for its definition. `readStudentTestDefinition` requires the open window, so a legitimate submitted result cannot be fully rendered after close. The attempt has elapsedSeconds but no submission origin; the SUBMITTED audit event currently stores only attemptStatus and score. Elapsed time cannot prove a timer-triggered submission.

**Proposed shape A: result additions.** Add to `LmsGetOnlineTestResultResponse.data` (the result-specific schema, not the shared submitted-attempt schema used by submit):

```json
{
  "type": "object", "required": ["definition", "subjectLevel", "submissionOrigin"],
  "properties": {
    "definition": { "$ref": "#/components/schemas/LmsOnlineTestSafe" },
    "subjectLevel": { "$ref": "#/components/schemas/LmsSubjectLevelSafe" },
    "submissionOrigin": { "type": "string", "enum": ["EXPLICIT", "TIMER_EXPIRED", "UNKNOWN"] }
  }
}
```

`definition` includes required documentId/title, all ordered questions with required authored points and safe options/media/passages, and durationSeconds when timed. Compose a result-specific required refinement of the existing safe schema; do not make fields required in unrelated uses. Answers/analysis already provide awarded points, correctness and topics. Percentage remains the existing `score`. Earned marks are the sum of complete stored pointsAwarded, maximum is the sum of complete authored question points; do not convert percentage directly to earned marks or regrade on read. Malformed/missing maxima or awarded marks yield an explicit unavailable ratio, not invented zeros. Under existing submitted-result scope, the definition may be returned after endDate; this does not loosen the player definition endpoint. MODULE subjectLevel comes from the enrolled class chain; ENTRANCE uses the current authorised assignment and its subject-level. The result operation must recheck that current scope, not rely solely on historical attempt ownership.

**Proposed shape B: submit request addition.** Add optional `submissionOrigin` inside existing submit `data`, default EXPLICIT for old callers. Keep existing client answers/elapsed input rules unchanged; the origin is not authority to alter timing, score or release.

```json
{
  "submissionOrigin": {
    "type": "string", "enum": ["EXPLICIT", "TIMER_EXPIRED"], "default": "EXPLICIT"
  }
}
```

The server accepts TIMER_EXPIRED only when the existing server-owned start/deadline calculation verifies that the time limit was reached. Reject a premature or untimed TIMER_EXPIRED with the established input failure, not a fabricated event. Persist the accepted origin in the same transactional SUBMITTED event's existing payload, using its existing dedupe key. A replay retains the first origin; it never rewrites an append-only event or reclassifies history. The event payload gains this property:

```json
{
  "submissionOrigin": { "type": "string", "enum": ["EXPLICIT", "TIMER_EXPIRED"] }
}
```

Own-result returns the accepted stored enum, or UNKNOWN if a historical event lacks it. Browser state, query strings and capped elapsedSeconds cannot promote UNKNOWN to TIMER_EXPIRED. No separate audit read is exposed. The enum records the validated submission path, not proof of a browser's internal behaviour.

**Authorisation and record scope.** Shared rules and current-enrolment/assignment checks above. Only an own SUBMITTED attempt gets the result/definition; IN_PROGRESS, other owner and revoked scope refuse with no nested data. Definition options stay pre-answer-safe; correctness and explanations remain solely in the existing released result analysis. Origin exposes no actor identifier or payload, and cannot bypass deadline or release controls.

**Backward compatibility.** Additive result fields and optional submit input. Existing submit response shape stays unchanged; older clients default to EXPLICIT. Legacy events remain untouched and origin is UNKNOWN. Results after close are a deliberate narrow access correction for authorised owners, never general reopening of the test. No new content type: the existing event payload is JSON and validated by `appendLmsEvent`.

**Tests.** Result during/after window, open definition still refused after close, required points/percentage handling (3 out of 5 at 60%), fractional points, zero/unknown maximum; wrong/unanswered and absent explanations; real timer origin, premature forged timer, untimed forged timer, manual submit, response loss/replay, immutable first origin, historical UNKNOWN; owner/class/assignment removal and dual-role isolation. **Content-type change:** none.

## 6. Missed questions join practice without a click

**Gap.** Materialisation is an explicit POST from the result-page button. Submit itself never calls it. Merely hiding the button or calling it only when rendering a result cannot guarantee automatic practice for someone who submits and leaves; a GET side effect is unacceptable.

**Proposed shape and behavioural postcondition.** No request or response field is added by this item. Both operations retain their existing safe response schemas:

```json
{
  "submitResponse": { "$ref": "#/components/schemas/LmsSubmitOnlineTestAttemptResponse" },
  "materializeResponse": { "$ref": "#/components/schemas/LmsMaterializeQuestionSetResponse" }
}
```

For an admitted submit, successful completion guarantees that the submitted attempt's stored `isCorrect === false` questions have corresponding caller-owned practice items in the matching subject-level set. This includes unanswered questions graded false; unknown correctness is never a wrong-answer signal. Use the existing owner/subject-level and set/question keys and protected transitions, without overwriting existing mastery/review state. A submit replay on an already submitted attempt also ensures this postcondition before acknowledging success. No GET writes, broad backfill, scheduler or new dependency. Existing manual attemptId materialisation remains the explicit repair route for older attempts.

The submitted attempt, grading, event origin and mistake-set transition must have an atomic or explicitly retry-safe service boundary. A materialisation failure must not produce a success acknowledgement that promises the postcondition. A retry must recover an already committed submission without creating another attempt or claiming rollback that did not happen. Use existing transaction/locking semantics; do not recursively open competing owner transactions. This is an acceptance constraint for subsequent research, not an implementation plan.

**Authorisation and record scope.** Shared rules. Derive caller and attempt from the already authorised submit, then invoke the existing materialisation scope/invariants; never use a supplied Student ID or copy another Student's answer. Recheck enrolment/assignment for repairs/replays. A missed item is created only from a submitted/released objective result; no unpublished writing or in-progress test supplies practice content. No protected result fields are added to either response.

**Backward compatibility.** Response-compatible behavioural extension: successful submit now guarantees practice availability and can fail/retry when the postcondition cannot be established. No extra mandatory client call or materialisation permission is imposed on the submit caller: the existing submit authority authorises its own bounded postcondition; manual materialisation still requires its existing grant. Existing result consumers must continue to handle uncertain submit outcomes. **Tests.** Immediate practice without visiting result, no wrong answers, repeated/concurrent submit, response loss, existing item retains progress, injected failure/rollback or safe recovery, foreign/removed scope and no GET writes. **Content-type change:** none.

## Compatibility, rollback and approval boundary

- No production file is changed by this proposal. When approved, update the authoritative specification, runtime request/response schemas, scope descriptors/projections and LMS client together. Each workstream owns its client; do not regenerate or modify another application's client silently.
- Items 1, 4 and 5 add response fields; item 2 adds a route and compatible request/query choices; items 3 and 6 intentionally change documented behaviour. Those semantic changes require review, even though storage schemas stay unchanged.
- Runtime strict schemas use additionalProperties false. Extend the actual composed schemas, not an incompatible allOf that rejects the added fields. Validate real served responses against the approved schema and regenerate the LMS client after approval.
- Rollback coordinates backend/specification/LMS consumer changes. Existing bank sets, question attempts and audit payload properties remain valid existing-model records; rollback must not delete Student work or rewrite audit history. A rollback loses the new views/postconditions; record that loss rather than claiming data rollback.
- New catalogue grant is limited to the LMS Student function. The CSRM birthright and explicit grants are unchanged. No public route, frontend API facade, raw page fetch, content-manager bypass or shared identity-bridge change.
- Approved as written on 2026-11-27 (see "Operator decision"). Plans build exactly the six items above, including item 2's eligibility rule.

## Validation when approved (standing gate in every plan)

Every downstream plan must carry D-21 and the roadmap standing rules in verification, with its actual changed paths, selected commands/environment and exclusions. Follow `SingleAgentPrompt.md` Validation scope, preserving the backend test-script build prerequisites. No application suites run for this documentation-only proposal.

- Backend: after `grading:build`, maintenance-switch refusal, source compilation and tests compilation, select the affected compiled tests: `lms-endpoints-attempt-start.integration.test.js`, `lms-endpoints-attempt-submit.integration.test.js`, `lms-endpoints-attempt-freeze.integration.test.js`, `lms-endpoints-practice.integration.test.js`, `lms-endpoints-progress.integration.test.js`, relevant domain practice/attempt tests, `lms-endpoints-contract.integration.test.js`, `served-operations.integration.test.js`, `authorization-matrix.integration.test.js` and `lms-authorization-matrix.integration.test.js`. Add focused catalogue/origin/postcondition tests if existing files do not cover them; select from the final change set rather than treating this as a blanket invocation. Scope changes in this proposal do reach the authorization matrix.
- Contract/route changes: API checks of every application that owns a client, including `pnpm --dir apps/csrm api:check` and the LMS API check; operation coverage and catalogue consistency. Keep the new route out of CSRM grants and reject foreign application tokens.
- LMS web: whole-app typecheck/lint, related Vitest tests and affected Student journeys, including real service evidence for bank materialisation, automatic mistakes and mastery changes. Test all own states, refusal/no-data leakage, release gates and the per-item cases above. Repeat relevant journeys from `.planning/workstreams/lms/uat/product-gaps/JOURNEYS.md`.
- Accessibility: axe and no horizontal overflow at 320, 375, 768 and 1440 in EdBright and BProton on changed routes and hard states; keyboard/screen-reader correctness labels, safe links, summary/disclosure focus and chart alternatives.
- CSRM: affected consumer E2E only if the eventual diff reaches code CSRM uses. Re-run the Phase 8 performance spec when shared backend changes reach a measured path; otherwise record why that selection is excluded, without claiming a budget measurement. Before any backend execution reconcile other workstreams' latest changes and repeat the plan check under the standing rules.
- Record test selections, results and exclusions per completed task and update its summary before starting another. Skips are not passes. Retain Phase 15's known video/refresh race, unreconciled skips, unrun real-backend evidence, unavailable PostgreSQL concurrency and the Phase 23 rejection fixture as separate debt.

## Operator decision

2026-11-27, operator vanbui: **approved as written**, no amendments. Phase 16 builds exactly the six items above. This includes item 2's bank eligibility rule: practice uses only questions from closed MODULE tests in the Student's currently enrolled classes, and a subject with no eligible questions shows an honest empty state. Remaining known limits: the availability of eligible bank content in every enrolled subject, and unprovable historical timer provenance (represented as UNKNOWN, never guessed).

Operator approval: approved — vanbui — 2026-11-27 — as written
