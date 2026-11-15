# Phase 2 batch amendment 7: the merge of main into lms, and its notification-route correction

**Status: APPROVED 2026-10-24 by operator vanbui** (as a whole: the control change, the integration of `b94c2162` and the correction `815f8852`; reviewed revision `53430695`). Prepared 2026-10-24 for workstream lms, before 02-15. Affected workstreams: **csrm, lms, iam**. Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (current reviewed revision `0c5c9dc7`). Decisions D-01..D-30 and P2-01..P2-25, the four records, the plans and their coverage are unchanged. No content type, JDL or authorization behaviour change is proposed. The verifier controls change (below).

## Why execution stopped

Phase 2 paused before 02-15 for the operator's merge of `main` into `lms`. That merge, `b94c2162` (parents `8a49cc57` on lms and `6f7d806f` on main), brings CSRM Phase 19.1 notifications: 76 files, of which 20 lie on the batch's contract surface. Four of them are files Phase 2 has already recorded or still covers:

| File | Phase 2 coverage | Merge change |
|---|---|---|
| `docs/references/specification.json` | 02-07 (recorded) | +186 lines: three notification operations, their schemas and responses |
| `docs/references/served-operations.json` | 02-07 (recorded) | +81 lines: the three notification routes |
| `apps/csrm/src/lib/api/generated/schema.d.ts` | 02-07 (recorded) | +236 lines, generated from the specification |
| `apps/backend/tests/helpers/strapi-http-harness.ts` | 02-07 (recorded), 02-16 | +62 / −1: notification fixture UID and four test helpers |

The other 16 are CSRM services, the new `csrm-notification` API and the role-function catalogue. Every merged file equals `main`'s bytes, and `main` already holds the lms branch (PR #20), so no Phase 2 change was lost. All changes are additions.

The verifier compares surface files with the baseline and the recorded observations, so it refuses the merged tree as drift (`--implementation 02-15`: "Unlisted or unexplained working-tree drift"). A merge commit cannot be recorded as a progress observation, because its diff covers files no plan names.

## A real defect the merge brought in

The merged notification routes (`apps/backend/src/api/csrm-notification/routes/notifications.ts`) name `auth: { strategies: ["content-api-token"] }`. 02-07 removed that static-bearer strategy from every human route (keycloak-transition record), and `specification.json` gives the three operations no user bearer. With the single user bearer, every notification call is refused with 401. The standing gate at the merge (`dbf86b76`, below) shows it: 33 backend failures, nearly all of them notification or authorization-matrix tests answering 401, plus the transport and catalogue bearer checks. The 19.1 web client is not built yet, so CSRM E2E does not reach the routes.

## Proposed changes

1. **Controls (`26f724ff`).** `scripts/lms/verify-phase2-contract-batch.mjs` accepts an optional `integrations` list in the manifest. An integration names a two-parent merge whose first parent descends from the last recorded event. It must list exactly the surface files the merge changed, with each before-digest equal to the anchored digest and each after-digest equal to both the merge and the merged branch's bytes. It needs an explicit behaviour review over the merge diff's digest. Its accepted digests then re-anchor those files. Reviewed corrections may follow it: single-parent commits limited to files the merge brought in or the batch covers (never `IdamBoxUser`), with the same digest and review checks. Later progress must descend from the last of them. The integration list is part of the immutable manifest, so the operator's renewed review is what admits it. The control test file adds 13 cases (55 in all). New control digests are in the JSON block.
2. **Integration `b94c2162`**, after observation 31: the 20 surface files with their digests.
3. **Correction `815f8852`** (parent `be6351d1`), six files, all of them brought in by the merge or covered by the batch:
   - `apps/backend/src/api/csrm-notification/routes/notifications.ts`: the three routes select `idambox-keycloak`; policies unchanged.
   - `docs/references/specification.json`: the three notification operations carry `[{ "idamboxKeycloakBearer": [] }]`, as the keycloak-transition record requires of every served human operation (+3 lines).
   - `docs/references/served-operations.json`: regenerated, giving 132 human routes on `idambox-keycloak` and none on `content-api-token`. The CSRM generated types do not change, and `api:check` is clean.
   - `apps/backend/tests/lms-transport-identity.unit.test.ts` (02-07): the served human route count is now 132.
   - `apps/backend/tests/lms-role-migration.integration.test.ts` (02-13): the normal-boot upgrade test kept every Role's Functions identical to the previous release (`0cf27f95`). This release's catalogue seed now creates the notification Function and grants it, so the test requires every previous grant, member and id. It admits only Functions created after the previous release was read, and a restart must still change nothing.
   - `apps/backend/types/generated/contentTypes.d.ts` (02-10, 02-13): Strapi's regenerated types gain the notification content type, which the merge did not carry.

### Not requiring approval (companion edit, off the contract surface)

- `be6351d1`: `apps/backend/tests/contract-catalogue.integration.test.ts` (owner csrm) now asserts the user bearer on the three 19.1 operations before it removes the 19.1 delta. It then leaves them out of the 129 human operations it counts afterwards.

## Evidence

- Gate at the merge, `dbf86b76`: CSRM typecheck clean, unit 6,510 / 6,510, `api:check` clean. Backend 3,121 passed / 33 failed / 17 skipped. CSRM E2E 266 passed / 1 failed / 40 skipped. Phase 8 performance 11 / 11. Detail: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-MERGE-GATE.md`.
- With the correction: every failing suite passes: authorization matrix 197/197, notifications 22/22, notification events 26/26, readability 10/10, kinds 30/30, contract catalogue 33/33, transport identity 8/8, transport contract 4/4, role migration 5/5 and job replacement 3/3 (one PostgreSQL skip). The one E2E failure (`risk-curation.spec.ts:265`, desktop) passes on rerun (4/4) and is a flake. The full gate runs again at 02-15's gate.
- The verifier with this manifest refuses `--approved` and `--implementation` ("Material contract/baseline amendment requires renewed review") until the reviewed revision is confirmed. An in-memory check that treats this commit as reviewed passes `--implementation 02-15` and `02-18`.

## Decision requested

Approve or hold amendment 7 as a whole: the control change, the integration of `b94c2162` and the correction `815f8852`. On approval, the operator records the amendment's commit as the reviewed revision, confirms the two new control digests and sets this record's status. The integration and correction reviews are recorded as `lms orchestrator session`, like observations 1–31; the operator confirms or redoes them, as the pending todo in `STATE.md` already asks.
