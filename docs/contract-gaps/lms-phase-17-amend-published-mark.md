# lms: Phase 17 amending a published mark (decision 4)

**Status:** Proposed 2026-11-27 by the lms workstream (v2.0 Phase 17). **Decided by the operator on 2026-11-27: option (a), storage A1, note required** (see "Operator decision").
**Affected workstreams:** `lms` (writes and reads the content type). `csrm` reads no LMS content type, but this changes a content type in the shared backend `apps/backend`, the JDL `docs/references/idambox-datamodel.jdl`, the shared contract `docs/references/specification.json` and the LMS catalogue, so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam` and `demo`: no change.
**Roadmap decision:** §9 decision 4 (REPORT.md §7, decision 6), "Amending published marks (D-14)". Blocks TUT-12 and Phase 17 success criterion 5. Separate from decision 3's Phase 17 record (`docs/contract-gaps/lms-phase-17-tutor-workspace.md`).
**Context:** `.planning/workstreams/lms/phases/17-tutor-workspace/17-CONTEXT.md`, P17-13 to P17-16.

## The decision

Today a published writing mark is final. Marking refuses once `published` is set, and the only path is Reset, which clears feedback, correction, rubric, score, AI drafts and publication, silently withdrawing the mark from the Student (LUAT-025).

| Option | Meaning | Effect on Phase 17 |
|---|---|---|
| **(a) Amend as a new published version with a note to the Student** (recommended, as REPORT §7) | A Tutor of the class replaces a published mark in one transition. The Student sees the new mark, that it changed, when, and the Tutor's note. The previous version is kept in the audit log. Reset stays, labelled as the destructive path. | Builds this record's change, under storage choice A1 or A2 below. |
| (b) Keep Reset only | No change to D-14's behaviour. | TUT-12 and success criterion 5 are deferred with this reason; the rest of Phase 17 proceeds. |

Either way, publish stays the only release, and it is Tutor-only. An amendment is a release made by a Tutor; AI never amends, and amending never requests AI.

## Proposed transition (option a)

New Tutor operation `lms/amend-writing-mark`, `POST /api/v1/lms/writing_submissions/{submissionId}/amend`, under the existing `function.marking.publish_api` (Tutor): publishing and amending are the same authority.

Request:

```json
{
  "type": "object", "additionalProperties": false, "required": ["data"],
  "properties": { "data": {
    "type": "object", "additionalProperties": false,
    "required": ["expectedUpdatedAt", "tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "amendmentNote"],
    "properties": {
      "expectedUpdatedAt": { "type": "string", "format": "date-time" },
      "tutorFeedback": { "type": "string" },
      "tutorCorrection": { "type": "string" },
      "tutorRubric": { "$ref": "#/components/schemas/LmsTutorRubric" },
      "finalScore": { "type": "integer", "minimum": 0 },
      "amendmentNote": { "type": "string", "minLength": 1, "maxLength": 500 }
    } } }
}
```

`LmsTutorRubric` means the rubric shape the marking PUT already accepts. The response is the existing Tutor submission projection, plus the fields below.

Rules, in the existing guarded transaction (`apps/backend/src/lms/writing/transitions.ts`, `serve`):

1. Same admission as publish: Tutor-only record branch `tutor-submission`, caller in the class's `tutors`, active account, owner-first refusal (no Tutor amends their own submission), `SUBMITTED` status, the same row and class locks.
2. Refuses (409) unless the row is published (`published`, `releasedAt`, `publishedBy` all set). Unpublished work uses marking and publish as today.
3. `expectedUpdatedAt` must match, as in every marking transition, so two Tutors cannot both amend from the same version.
4. The new marking must pass `validateReviewedMark` exactly as publish does (rubric matches criteria and tiers, the score equals the rubric total). A request whose values equal the current ones is refused (409), so an amendment always changes something.
5. One write: the new `tutor*` and `finalScore`, `markedAt`, `releasedAt` = now, `publishedBy` = the amending Tutor, `published` stays true, and the version fields below. There is no state in which the Student sees an unpublished or half-edited mark: the Tutor's edits stay in the browser until this transition succeeds.
6. Append an `AMENDED` audit event (`appendLmsEvent`) with actor, time, the previous version number and the previous `tutorFeedback`, `tutorCorrection`, `tutorRubric` and `finalScore`, deduplicated on the submission and its previous `updatedAt`. The event log is not served by any read.
7. AI drafts are untouched; no AI job is requested or fenced.
8. Reset keeps its behaviour and also resets the version fields.

## Storage: two choices for the operator

**A1, stored version (recommended).** Three additive, optional fields on `lms-writing-submission`:

| Field | Type | Visibility | Meaning |
|---|---|---|---|
| `markVersion` | integer, min 1, nullable | released with the mark | 1 at first publish, +1 per amendment, null before publish and after Reset |
| `amendedAt` | datetime, nullable | released with the mark | time of the latest amendment; null for a version-1 mark |
| `amendmentNote` | text, nullable | released with the mark | the Tutor's note for the latest amendment |

JDL (`LmsWritingSubmission` in `docs/references/idambox-datamodel.jdl`): `markVersion Integer min(1)`, `amendedAt Instant`, `amendmentNote TextBlob`. Existing rows need no migration: null `markVersion` on a published row reads as version 1 and is set to 1 on its first amendment. Publish sets `markVersion` 1. The release gate treats the three like `tutorFeedback`: absent from every Student projection until published (`LmsWritingSubmissionSafe` is unchanged); present in `LmsWritingSubmissionReleasedSafe` and the Tutor projection.

**A2, derived version, no content-type change.** Keep the schema; count PUBLISHED and AMENDED events since the last RESET for `markVersion`, and take `amendedAt` and the note from the latest AMENDED payload. Not recommended: every Student and Tutor list read would join the audit log, the log is deduplicated by key rather than designed as a version source, and its payload format would become a contract.

## What the Student sees (option a)

On the canonical writing page (`/homework/[homeworkId]`, Phase 16) and in result lists: the current mark only, with "Updated by your Tutor on {date}" and the note when `markVersion` > 1. No previous versions are shown to the Student. Notifying the Student by message or alert belongs to Phase 21 (COM-01); this record only makes the change visible where the mark is.

## Backward compatibility

- New route, request and response schemas; three optional response fields on existing released and Tutor schemas (A1). No existing field changes name, type or meaning; Student pre-release schemas are unchanged.
- The marking PUT keeps refusing published rows. Publish and Reset keep their contracts.
- Rollback: remove the route; the stored fields (A1) can stay null-tolerant and unused. Amended values are the current mark and are not rolled back; the audit events remain.

## Tests when approved

Amend after publish (Student sees new values, version 2, date and note), a second amendment (version 3), amend on unpublished work (409), stale `expectedUpdatedAt` (409), identical values (409), invalid rubric or score (409), Tutor Analyst and a foreign class (404), a Tutor amending their own submission (refused), a Student token (refused), Reset after an amendment (clears the version), a concurrent amend and Reset, the audit event carrying the previous values, and no pre-release field reaching a Student at any point. Backend selection per `SingleAgentPrompt.md` "Validation scope": the writing-transition and submission endpoint tests, the release-gate tests, `lms-endpoints-contract`, `served-operations`, `authorization-matrix` and `lms-authorization-matrix` integration tests, plus the content-type and JDL consistency tests for A1; `pnpm --dir apps/csrm api:check`.

## Operator decision

2026-11-27, operator vanbui: **approved as recommended**. Option (a), amend as a new published version with a note to the Student; storage A1 (`markVersion`, `amendedAt`, `amendmentNote` on `lms-writing-submission` and in the JDL); the amendment note is required (1 to 500 characters). Phase 17 builds the transition, fields, projections and tests exactly as this record describes. Reset stays as it is.

Operator approval: approved — vanbui — 2026-11-27 — option (a), A1, note required
