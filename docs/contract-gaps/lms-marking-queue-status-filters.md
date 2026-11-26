# lms: marking queue status filters (proposal, not pursued)

**Status:** Not pursued. Proposed 2026-11-26 by the lms workstream (v1.1 Phase 13, decision P13-01). The same day, the operator accepted the narrower reading of SC2 instead. Nothing in this record is built or approved; a later phase may reopen it as a new proposal.
**Affected workstreams:** `lms` (reads it). `csrm` does not read the LMS writing-submission operations, but the change is to the shared contract `docs/references/specification.json` and the shared backend, so `csrm` is named under the shared-backend rules.

## Gap

UIX-10 asks that the marking stat tiles (Submitted, Awaiting publish, Published) filter the queue. `GET /api/v1/lms/writing_submissions` has one queue filter, `queue=awaiting-marking`, which returns submitted, unpublished work in the Tutor's classes. No read returns only published work, or every submitted piece of work, scoped to the Tutor's classes in the queue projection.

## Proposed change

Extend the `queue` enum on `GET /api/v1/lms/writing_submissions` with `submitted` (every SUBMITTED row, published or not) and `published` (SUBMITTED with `published` and `releasedAt` set), under the same Tutor-only admission, class intersection and stable ordering as `awaiting-marking`. No content-type, field or relation change, and no grant change: the operation and its FunctionAPI stay the same.

## What Phase 13 did instead

Only the Awaiting publish tile filters (it is the queue). The other two tiles are counts. See `.planning/workstreams/lms/phases/13-dashboards-lists-and-progress/13-CONTEXT.md`, P13-01.

## Operator decision

2026-11-26: the narrower reading is accepted, and this change is not pursued. If it is reopened and approved, a later lms phase builds it and runs the backend tests it reaches, including the authorization matrix and served-operations tests, plus `pnpm --dir apps/csrm api:check`.
