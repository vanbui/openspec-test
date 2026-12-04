# lms: Phase 15 enrolment duplicate rule (decision 9)

**Status:** Proposed 2026-11-26 by the lms workstream (v2.0 Phase 15). **Decided by the operator on 2026-11-26: option A, as written** (see "Operator decision").
**Affected workstreams:** `lms` (owns `/enrol` and `POST /api/v1/lms/enrolments`). `csrm` does not call the enrolment operation, but the change is to shared backend code in `apps/backend`, so `csrm` is named under the shared-backend rules. `iam`: no change (provisioning starts only at approval, which is unchanged).
**Roadmap decision:** §9 decision 9 (REPORT.md §7, decision 10), "Duplicate rule for enrolment leads". Requirement ENR-06; finding LUAT-003 (blocker).

## Gap

`createPendingEnrolment` (`apps/backend/src/lms/enrolment/pending.ts`) returns without writing when a `PENDING` enrolment with the same `contactEmail` on the same campus exists. The public response is the same either way (by design, so the endpoint does not reveal whether an email is known). A family that enrols two children with one email therefore sees "received" twice and gets one record (LUAT-003).

## Options

| | Duplicate key (per campus, `PENDING` only) | Schema change | Notes |
|---|---|---|---|
| **A** | learner first name + last name (trimmed, case-folded, inner spaces collapsed) + `contactEmail` (case-folded) | None. Service change only | Siblings with one email become separate leads; a family re-submitting the same child is still one lead. Two different children with the same name and email collapse, which is very unlikely. |
| B | learner name + date of birth | Adds `dateOfBirth` to `lms-enrolment` (content-type change, its own contract-gap approval) | The REPORT's recommendation. The enrolment form has no date of birth today; Phase 20 (FAM-*, LUAT-004) adds it with the family form. |
| C | no duplicate check | None | Every submission is a lead; repeat submissions create noise for the centre. |

## Recommendation

**A now, moving to B in Phase 20.** A fixes the blocker inside Phase 15 with no content-type change and no response change. When Phase 20 adds date of birth under its own contract-gap record, the key becomes name + date of birth per campus (the REPORT's rule), and that record says so.

Under A:

- The campus row lock and the transaction stay as they are, so concurrent submissions still serialize per campus (SQLite and PostgreSQL).
- The public response stays uniform (no enumeration signal). It is truthful in every case: a new child is stored; an exact repeat of a pending child is already stored.
- ENR-06's "the form confirms only what was stored": the confirmation names the learner submitted ("We have received the enrolment for Freya Lindqvist"), and every such learner is now stored.
- Approved and rejected enrolments are not considered, as today.

**Code.** `apps/backend/src/lms/enrolment/pending.ts`; the confirmation copy in `apps/lms/src/features/enrolment/`.
**Validation (when decided).** Backend build steps, then `lms-endpoints-enrolment.integration.test.js` and `lms-endpoints-public.integration.test.js`, with new cases: two siblings with one email produce two `PENDING` rows; an exact repeat produces one; a case or spacing variant of the same name produces one; concurrency on SQLite and PostgreSQL. LMS enrol E2E in both themes.

## Operator decision

2026-11-26, operator vanbui: **option A, approved as written**, no amendments. Phase 20 revisits the key when date of birth lands, under its own record.
