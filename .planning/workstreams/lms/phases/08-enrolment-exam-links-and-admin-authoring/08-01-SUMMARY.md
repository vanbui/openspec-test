# 08-01 Summary: Phase 8 contract-gap batch

**Status:** Tasks 1 and 2 complete (`fbd5a732`); Task 3 is the operator gate and is **open**.

## Records (each `Operator approval: pending`)
- `docs/contract-gaps/lms-exam-link-contract.md`: token issue, supersede, revoke and redemption; four public operations under `/v1/lms/exam/` with the `x-lms-exam-token` header; the `lms-exam-token` policy and exam-admission seam in the attempt services; uniform 404 for every unusable token; no result field to exam-link takers; `LMS_EXAM_LINK_TTL_HOURS` (default 48, 1..168) and `LMS_PUBLIC_URL`; admin send and revoke routes. Affects csrm (additive contract), lms, iam (mailer reuse only). No content-type change.
- `docs/contract-gaps/lms-admin-authoring-extensions.md`: the shared `apps/backend/src/admin/app.tsx`; five LMS admin actions and every admin route, registered only when LMS is enabled; menu links gated by those actions because Strapi 5.51 does not await a custom admin `register`; the stated exception that the `math-markdown` field type and input stay registered (D-02); `LMS_AI_DOCX_*` and `LMS_AI_OMR_*` on the 07-11 provider pattern; the dependency list for provenance checks; dropped source pieces. Affects csrm (shared admin entry, CSRM admin unchanged), lms, iam (none).

## What the operator needs to do
Review both records and replace each `Operator approval: pending` line with `Operator approval: approved — NAME — YYYY-MM-DD`. Plans 08-04..08-11 assert those lines before they start.

## Validation
Documentation only: both structure checks pass; no product test runs ("Validation scope", docs row).
