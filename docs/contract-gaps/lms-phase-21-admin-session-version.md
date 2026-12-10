# lms: Phase 21 Admin session version (amendment to the admin operations record)

**Status:** Approved by the operator (vanbui) on 2026-12-09: part 1 as written, and part 2 in its alternative form (academic-period dates on the references read), as specified in "Part 2 approved change" below. Proposed 2026-12-09 by the lms workstream (v2.0 Phase 21, plan 21-14).
**Affected workstreams:** `lms` owns the Admin timetable operations and the portal that reads them. `csrm` reads none of these types or operations, but is named because the change edits the shared contract `docs/references/specification.json`, and CSRM's generated declaration must be regenerated so that `pnpm --dir apps/csrm api:check` stays clean. `iam`: no change. `demo`: no change.
**Amends:** `docs/contract-gaps/lms-phase-21-admin-operations.md` §3 (operations `listSessions`, `cancelSession`, `moveSession`, `bookMakeUp`) and §5 ("Session/roll responses and input entries keep … Phase 19 shapes").

## Gap

The approved record is internally inconsistent for session changes:

- §2 says every action body carries `W` (`expectedUpdatedAt`, `requestId`), and the served backend checks `expectedUpdatedAt` against the **session row's** `updatedAt` in `changeAdminSession` (`apps/backend/src/lms/admin/timetable/service.ts`).
- §5 says the Admin sessions read returns the Phase 19 session shape. That shape (`LmsSessionRow`: documentId, class, startsAt, endsAt, status, kind, campus, room, onlineLink, makeUpForStartsAt, originalStartsAt, changeNote) has no `updatedAt`, and no other approved read exposes a session's version.

So the portal cannot send a correct `expectedUpdatedAt` for cancel, move or make-up without guessing it. The class version (`Class.updatedAt`) and the roll version (`Roll.updatedAt`) are different values and are not substitutes (21-13 ruling). Generation is not affected: it versions the class, which the approved class reads already return. Roll correction is not affected: it versions the roll, which the roll read returns.

Found by plan 21-14 Task 1. The other §5 write targets (Enrolment, Person, learner profile, Family link, Class, Roll, PlacementAssignment, ImportPreview) already carry `updatedAt` in their approved reads. Only Session lacks it.

## Proposed change (part 1, needed)

1. New component schema `LmsAdminSession`: every `LmsSessionRow` property unchanged, plus required `updatedAt: string (date-time)`, which is the session row's framework `updatedAt`. `additionalProperties: false`.
2. `LmsAdminPortalListSessionsResponse.data.sessions[]` → `LmsAdminSession`.
3. `LmsAdminPortalCancelSessionResponse`, `LmsAdminPortalMoveSessionResponse` and `LmsAdminPortalBookMakeUpResponse` → `data: LmsAdminSession` (for make-up, the created session's version), so a later change can use the returned version without a reload.
4. The Admin projection in `apps/backend/src/lms/admin/timetable/reads.ts` and the change responses add `updatedAt` as an ISO instant. The shared Phase 19 `sessionRow` projection, and every Student, Tutor and Parent session DTO, stay exactly as they are.

No content type, JDL, route, policy, grant, catalogue or permission changes (`updatedAt` is a framework field). The change is additive to LMS Admin response schemas only. Existing clients are unaffected: CSRM never reads these schemas, and the LMS Tutor and Student session clients use `LmsSessionRow`.

**Verification when approved:** a JSON compare of `specification.json` HEAD against the working tree shows exactly the four schema edits above. `pnpm --dir apps/csrm api:check` is clean after the generated declaration is regenerated and committed, and `pnpm --dir apps/lms api:check` regenerates only the LMS client. `lms-timetable-admin.integration` asserts that the returned `updatedAt` equals the stored row and that a change sent with it succeeds, while a change sent with the class or roll version gets 409. The endpoints contract test, the served-operations check, the Phase 4 contract checker (staged) and the CSRM authorization matrix run unchanged. A Tutor and Student timetable DTO test confirms they gain no `updatedAt`.

## Generation preview dates (part 2, optional; recommended: do not amend)

21-UI-SPEC says "Preview dates" is a local calculation from loaded period and class dates. The approved Admin reads return academic periods as `Ref` (`{documentId,name}`) with no start or end date, and a class's own dates may be null.

**Recommended (no contract change):** compute the local preview only when the class has both its own `startDate` and `endDate`, intersected with the dated sessions already loaded for duplicate marking. Otherwise, show no proposed dates and say that dates are checked against the academic period when the sessions are created. Either way, created and skipped counts come only from the server response, as the UI-SPEC requires. This is a UI-SPEC refinement inside the lms workstream, and the 21-14 execution summary records it.

**Alternative (needs approval):** add `startDate`/`endDate` to the `academicPeriods` kind of `GET /api/v1/lms/admin/references` only. Approve this only if a preview for classes without their own dates is required in v2.0.

## Part 2 approved change

The operator chose the alternative over the recommendation:

1. `LmsAdminPortalGetReferencesResponse.data[]` items gain two optional properties, `startDate` and `endDate`, each `string (date-time)` or `null`: the academic period's stored `startDate` and `endDate`. The items schema stays `additionalProperties: false`, with `documentId` and `name` still the only required properties.
2. The backend includes both properties (as ISO instants, or `null` when unset) on every row when `kind=academicPeriods`, and omits them for `campuses`, `subjectLevels` and `tutors`. No other read, `Ref` use or projection changes. The query parameters, paging, `Admin:Classes` grant and record scope are unchanged.
3. The generation preview then computes proposed dates locally from the class's own dates, falling back to the period's dates, using the dated sessions already loaded to mark duplicates. It keeps the label "Proposed dates — checked again when created" and shows no proposed dates when neither range is known. Created and skipped counts still come only from the server.

**Verification:** the same JSON compare as part 1, covering only this items schema. `lms-admin-classes` (or the reads integration test that covers references) asserts that period rows carry the stored dates or `null`, and that the other kinds carry neither property. Both `api:check` runs stay clean.

## Reversibility

Additive response fields on LMS-only Admin operations. They can be removed before any external consumer exists. After 21-14 ships, the portal relies on them for session changes.
