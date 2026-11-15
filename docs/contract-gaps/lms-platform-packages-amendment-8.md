# Phase 2 batch amendment 8: the backend README under 02-18 Task 1

**Status: APPROVED 2026-10-25 by operator vanbui** (reviewed revision `40837e96`). Prepared 2026-10-25 for workstream lms, from operator decision 5 in `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md`. Affected workstreams: **csrm, lms, iam** (documentation only). Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (current reviewed revision `53430695`). Decisions, records, controls and baselines are unchanged.

## Why

02-16 renamed the six storage settings outright: `CSRM_ATTACHMENT_STORAGE`, `_LOCAL_DIR`, `_S3_BUCKET`, `_S3_REGION`, `_S3_KMS_KEY_ID` and `_S3_ENDPOINT` became `IDAMBOX_PRIVATE_*`. The removed names now stop boot. `apps/backend/README.md` still documents the removed names in its attachment storage table and S3 notes, so an operator following it would set settings that refuse boot. The README is covered by 02-07, which is recorded, so the 02-16 companion correction was refused by the verifier and reverted (`41c3fc1c`, `75a69c5d`).

## Coverage addition

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-18 / 1 | `apps/backend/README.md` (02-07) | Rename the six storage settings to `IDAMBOX_PRIVATE_*` (16 lines, as in `41c3fc1c`). `CSRM_ATTACHMENT_SCANNER` and the ClamAV settings stay. | web-packages (already names the file) |

The file is added to Task 1's `<files>` and to the plan's `files_modified`. The 02-18 plan digest and the 02-18 coverage change in the manifest's JSON block; nothing else does. No code, schema, JDL, specification or behaviour changes.

## Why Task 1

02-18 Task 2 accepts ADR 0008 and ADR 0009 only when `verify-phase2-evidence.mjs --all` reports nothing. Only Task 1 may change that verifier. So the README correction and the evidence re-pin both come before Task 2, as further Task 1 events. The batch allows repeated events for the same task in rank order. The re-pin also records operator decisions 1–6:

- RECORDED: the development reset (P2-18, PKG-06) and the review confirmation (P2-03, P2-19).
- Operator-accepted exceptions, listed and never counted as passes: the EdBright contrast pairs deferred to Phase 5 (P2-14, PKG-04), the visual evidence (P2-12) and the reused per-plan gates (P2-23).

That verifier change is already inside Task 1's approved files and needs no coverage change.

## Sequence after approval

1. The operator records the amendment commit as `reviewedRevision` and marks this record and its manifest section APPROVED, as for amendments 1–7.
2. Task 1 event: the README rename.
3. Task 1 event: the evidence verifier gains the accepted-exception status, and the model is re-pinned with the decisions.
4. Task 2: `--all` is clean, ADR 0008 and ADR 0009 are marked Accepted with gate and revision references, and the Phase 2 summary is written.

## Decision requested

Approve or hold amendment 8.
