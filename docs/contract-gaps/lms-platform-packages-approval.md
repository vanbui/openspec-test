# Phase 2 platform packages: complete approval batch

**Status: APPROVED 2026-10-23 by operator vanbui (whole batch, reviewed revision `0a484807`).** Tasks 1–3 complete. Implementation of plans 02-02 onward is authorized only within these records, and each task runs `--approved` and `--implementation 02-NN` first. Prepared 2026-10-23 for workstream lms, plan 02-01; affected workstreams **csrm, lms, iam**. Fixed migration decisions D-01..D-30 and Phase 2 decisions P2-01..P2-25 remain binding.

## Whole-batch scope and exact records

Approve or hold all four together. Phase 1 GO/approval, unattended execution, a passing verifier and this checkpoint's reached state provide no approval. No partial approval. Material amendments require a new review/decision before implementation.

| Record | Proposed delta | SHA-256 of exact bytes |
|---|---|---|
| `docs/contract-gaps/lms-platform-jobs.md` | IdamboxJob schema/JDL, invariants, bounded runner/lifecycle | `32fc644446d0e10210f585b0953f9623339f1c43fa4c8c905a0282121e3aff5a` |
| `docs/contract-gaps/lms-platform-keycloak-transition.md` | Outright outbox deletion, job-only identity work, 17-file assertion preservation and development-only reset | `8adf3060773a071c759c8e3557ac807d6cf8df006ee35d1d2ecaf8ccbcc8bc43` |
| `docs/contract-gaps/lms-platform-web-packages.md` | General user bearer strategy, CSRM cutover, single-bearer specification, fallback typography and packages | `638d8b5a09476856b265cddcbe5df5cf60425401e9ade1d5bbe1d180e800fe2d` |
| `docs/contract-gaps/lms-platform-delivery.md` | Mailer and one private-file provider, unchanged policy boundaries and namespace isolation | `142807d1dac0bbeeb947445bd7d392afde1da82c7f481a089c7c72d9ca06295b` |

Each record includes proposed behavior, exact paths by plan, compatibility, migration/restart/rollback and required tests. The machine-readable coverage map below is the exact **affected file → record → implementation plan** mapping. Repeated shared paths intentionally appear in every owning plan. The baselineFiles map gives SHA-256 of the initial working-tree bytes for every covered existing file; null means absent. baselineHead and baselineTree identify the initial clean tracked tree. initialWorkingTree is the empty initial tracked/untracked delta, observed before preparation. No source credentials, private data, source scripts, dependency directories or source history are copied.

## Operator directions — 2026-10-23, separate from pending approval

Operator **vanbui** directs four amendments of the still-pending batch; these directions do **not** approve it. Approval fields remain pending, wholeBatch false, reviewedRevision `PENDING_REVIEW_COMMIT`, progress empty. The operator independently approves the amended batch afterwards.

1. **Replace the outbox outright.** Nothing has been deployed. Delete the old content type (schema and any routes/controllers/services) and put all Keycloak durable work on idambox-job, owned by iam. Remove legacy transfer, marker, migration lock, migrationSourceKey and rollback reconciliation. Preserve user-first locking, generation/subject fences, reactivation cancellation, bounded retries, shutdown lease recovery, no dual dispatch, ADR 0002 blocking-write/deactivation exception and ADR 0004 one-active-externalSubject. Move all 17 existing backend identity test/helper files with assertions intact. Record a one-time **local development database wipe**, dev state only, after approval; none runs now.
2. **Fallback fonts.** EdBright uses `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`; copy, reference or manifest no source font asset. Preserve colours from `$LMS_SOURCE/apps/web/src/app/globals.css`; BProton typography stays unchanged. No font-rights item or font manifest is part of implementation.
3. **Option A: one credential for every human application.** User access token only in Authorization bearer through named Strapi content-API strategy idambox-keycloak; 88 route settings across 20 files change together with CSRM transport/tests. Existing verifier, azp app binding, exactly-one-active-user, app-enabled/function-api/record-scope policies and D-06 refusals remain. /me/access uses the general model. Remove the separate identity header/static-token contract. Single HTTP bearer scheme for affected human operations; scimSourceBearer remains unchanged. Amend ADR 0004's Replace the API token rejection because per-route strategy naming avoids users-permissions JWT contention. Preserve the development bridge, tests/E2E without Keycloak and all false tracked Keycloak flags. Record shared backend/web impact for **csrm** with unchanged behavior for users. Environment example cleanup is an implementing 02-07 task, explicitly covered, not an edit in this batch.

4. **Rename private-storage settings outright, superseding P2-21 backward-compatible inputs.** Operator vanbui directs this on 2026-10-23; nothing is deployed. Replace CSRM_ATTACHMENT_STORAGE → IDAMBOX_PRIVATE_STORAGE, CSRM_ATTACHMENT_LOCAL_DIR → IDAMBOX_PRIVATE_LOCAL_DIR, CSRM_ATTACHMENT_S3_BUCKET → IDAMBOX_PRIVATE_S3_BUCKET, CSRM_ATTACHMENT_S3_REGION → IDAMBOX_PRIVATE_S3_REGION, CSRM_ATTACHMENT_S3_KMS_KEY_ID → IDAMBOX_PRIVATE_S3_KMS_KEY_ID and CSRM_ATTACHMENT_S3_ENDPOINT → IDAMBOX_PRIVATE_S3_ENDPOINT. Remove precedence/agreement/conflict rules: any legacy key present at boot, even empty or alongside its replacement, fails before defaults/registration with a message naming the replacement key (names only, never values). Preserve every privacy/encryption/public-route/local-root safeguard, development local `.tmp/attachments` and `ap-southeast-2` defaults. CSRM_ATTACHMENT_SCANNER, CSRM_CLAMAV_HOST/PORT/TIMEOUT_MS, size/quarantine policy and CSRM_ENVIRONMENT stay CSRM-owned with unchanged names. Plan 02-16 renames all 25 tracked non-Markdown uses, including plugin config, benchmark CLI, Playwright and backend tests/helpers; historical CSRM planning stays unchanged. After approval at execution time, the operator/orchestrator renames keys in local git-ignored environment files before boot; the executor never reads or prints those files or their values. This direction leaves approval pending.

Root **LICENSE**, added at **afce3c60**, records BProton Pty Ltd coverage of EdBright Portal source with Dylan Bui's authorisation; this clears EdBright code porting. Source font assets are excluded by direction. These source permissions and operator directions are distinct from still-pending whole-batch approval.

## Delta inventory and explicit dispositions

- Persistent additions: exact IdamboxJob schema/JDL, unidirectional user relation, generated types, indexes and coherent state/lease invariants, without migration-only fields/types.
- **Covered deletion:** `apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json` in 02-13. Directory inventory currently contains schema only; any new route/controller/service path requires enumerated coverage before implementation. Old outbox is removed from NO_CHANGE. Its baseline digest remains a covered input; pending/unrecorded deletion fails, and only attributed approved task progress may record its null after-digest.
- **NO_CHANGE:** `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json`. Inspected attributes have no inverse outbox/job relation. Its digest stays guarded; covered progress cannot authorize changing it.
- Identity replacement: job-store invariants, SQLite empty job-table UPDATE reservation, PostgreSQL user-first locks, provisioning/write/delete guards, bootstrap and all 17 test/helper targets. ADR 0002 current terminology amendment belongs to 02-13; no deployed transfer or rollback reconciliation.
- Wire/specification: single idamboxKeycloakBearer HTTP scheme for every affected existing human operation; SCIM security unchanged. General named strategy plus all 20 route files, middleware coordination, CSRM transport/unit/E2E/Playwright environment and documentation are enumerated in 02-07. `apps/csrm/.env.local.example` is the sole currently matching tracked example and is covered there. No production code, environment, specification or generated type changes happen now.
- Workspace/config: explicit exports, shared typed auth/transport, pinned fixture tools, semantic lint, fallback theme fixture, bounded runner/mail and six outright private-storage setting renames with names-only boot rejection for leftover legacy keys. No endpoint/grant vocabulary, LMS domain type, operational enablement default or source data changes.
- Final evidence/ADR plan 02-18 is now pinned and covered, alongside 02-03..02-17, so its existing pre-task implementation gate is usable. Verifier changes are limited to NO_CHANGE/deletion disposition and that coverage correction, with dedicated tests. Contract-surface drift behavior committed by the orchestrator remains.

## Reviewed revision placeholder and binding rules

`reviewedRevision: PENDING_REVIEW_COMMIT` is deliberate. The orchestrator reviews these working-tree edits and commits this manifest, all four records and both verifier controls. The resulting **full commit hash** is the reviewed revision to insert later; the original baselineHead is evidence of the starting point, never a substitute reviewed revision. The reviewed tree is derived from that commit with `git rev-parse <reviewed-revision>^{tree}`. The review commit can contain this placeholder, avoiding a self-referential commit hash. No commit is created by this execution.

`--pending` accepts that placeholder, validates all four exact-byte digests, controls, plan/path coverage and initial file snapshot, rejects any filled approval field, and requires no implementation progress/drift. It grants nothing. Once the commit exists, an operator records the exact reviewed revision, operator/date/APPROVE, wholeBatch=true and all four confirmed digests in approval. `--approved` fails closed while the placeholder or any pending/missing/partial field remains. It resolves the commit/tree, checks ancestry, compares its committed proposal/control bytes and immutable manifest content with the live batch, and rejects amendments. Mutable decision, reviewedRevision and progress fields are excluded from the immutable comparison; every other field is bound. Dates are real ISO calendar dates. The verifier validates attribution fields, not the authenticity of a person's identity or intent: only the actual operator supplies the decision. No helper can manufacture it.

`--approved` deliberately does **not** demand that live implementation files match their preimplementation digests. Those digests are drift inputs for the separate sequenced execution gate. A successful pending check is never a passing implementation or runtime gate.

## Repository-local execution progress protocol

The JSON progress array starts empty and must remain empty pending approval. After approval, the orchestrator records append-only observations for authorized completed/in-progress tasks. Each observation contains sequence (1-based), plan, task (1-based), status (completed|in-progress), parent/revision (full committed hashes), exact files with before/after SHA-256 (null for absent), diffSha256 and contractReview. In-progress means a reviewed intermediate task revision, not permission for unobserved edits. The executor leaves edits for the orchestrator; it never commits them. The orchestrator reviews/commits each task observation before the next pre-task gate; a plan with multiple tasks needs this serial handoff. A separate progress/summary commit can follow the implementation commit so its revision is known without circular hashes.

Compute diffSha256 from bytes of `git diff --binary --no-ext-diff --no-textconv --no-renames <parent> <revision> --`. The diff must contain exactly the observed implementation task files (summary/ledger commits are separate). contractReview requires operator, date, decision=compatible, acceptedBehavior (a concrete description of why the diff preserves the approved behavior, at least 20 characters), and the same diffSha256. This explicit human review is necessary: paths/digests alone cannot establish semantic compatibility. Material contract change means amend/reapprove the batch, never label it compatible.

Before a downstream task run `node scripts/lms/verify-phase2-contract-batch.mjs --approved` and `node scripts/lms/verify-phase2-contract-batch.mjs --implementation 02-NN`. The latter validates actual committed diff bytes, ancestry, plan AND task file scope, serial order, observed digest chain and explicit behavior review. Committed progress cannot be rewritten/removed. Only the final observation may be in-progress. Later plans may legitimately edit an overlapping path if its before digest equals the last accepted after digest; unrelated drift, unexplained overlapping changes or a changed proposal fails. Current tree is compared with baseline plus these observations, on the covered contract surface, including untracked nonignored/deleted files; unrelated off-surface work does not invalidate the batch. No-change schemas can never be authorized through progress. Covered planning/evidence inputs remain pinned; this does not authorize production or material contract changes outside coverage. Ignored runtime evidence is not a contract input.

The only mutable bookkeeping exemptions are this manifest, plan 02-01 summary and lms STATE.md. This does not authorize arbitrary edits there. Verifier/tests and plan contracts are pinned. To change the verifier or add affected files, amend the frozen batch and repeat review; do not refresh a digest silently.

## Operator decision — APPROVED

- Operator: **vanbui**
- Decision date: **2026-10-23**
- Decision: **APPROVE**
- Reviewed revision: **0a4848079480e4653d770765a31d241de12ac925**
- Record digests confirmed: **all four, as listed in the record table above**
- Whole-batch approval: **true**

The operator approved the whole amended batch in the session of 2026-10-23, after directions 1–4 (outbox replaced, fallback fonts, single bearer credential, storage settings renamed) and the root `LICENSE` were incorporated.

Only a real whole-batch APPROVE plus successful --approved verification permits later plans. HOLD or revision requests keep them blocked. Downstream plans, provisioning/dispatch actions, runtime schema work and ADR acceptance have not started. Risks to review include at-least-once delivery, identity-lock preservation on the job store, the dev-only reset boundary, atomic backend/web credential cutover and unchanged screenshot evidence. No permission is inferred from noninteractive execution.

## Canonical manifest data

## Amendment 1 — file coverage (APPROVED 2026-10-23)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-1.md` on 2026-10-23. It admits files the approved behaviour already requires into plans 02-07, 02-08, 02-09 and 02-13; no behaviour, schema, JDL or specification change. The JSON block below carries the amended coverage, plan digests and record digests; `progressBase` keeps observations 1–10 anchored to the original reviewed revision `0a484807`, and the verifier checks that it lies between the baseline and the amended reviewed revision (control change in the same amendment). Operator vanbui confirmed the amended reviewed revision `f1784b037fe5fe43199c52d3b0440f3cf9fff858`, the four record digests and the two control digests on 2026-10-23 (an earlier confirmation of `7c88abdd` was superseded by the verifier fix). Progress observations 1–10 are unchanged.

## Amendment 2: corrective coverage for 02-07 (APPROVED 2026-10-23)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-2.md` on 2026-10-23. The 02-07 standing gate found 26 human routes still without `idambox-keycloak`. The amendment admits the six files of that correction into 02-07 Task 2, so the correction can be recorded after observation 12. No behaviour, schema, JDL, specification, record or control change. The 02-07 plan digest and coverage change in the JSON block below. Operator vanbui confirmed the amended reviewed revision `459f9e3ac02601d9747fd45b4d4ebf746ba64f99` on 2026-10-23; the four record digests and the two control digests are those confirmed for amendment 1. Progress observations 1–12 are unchanged.

## Amendment 3: the shared-config test fix under 02-07 (APPROVED 2026-10-23)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-3.md` on 2026-10-23. It admits `scripts/lms/check-package-boundaries.test.mjs` into 02-07 Task 2, so the operator's Windows fix (`5f26e9ac`) can be recorded. The 02-07 plan digest and coverage change; nothing else does. Operator vanbui confirmed the amended reviewed revision `9949c8591ee2d4a3c81c430e7bb4129b0a4fefc4` on 2026-10-23.

## Amendment 4: the transport test fix under 02-08 (APPROVED 2026-10-23)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-4.md` on 2026-10-23. It admits `apps/csrm/src/lib/api/transport/server-client.test.ts` into 02-08 Task 2, so the operator's Windows fix (`d92e1459`) can be recorded. The 02-08 plan digest and coverage change; nothing else does. Operator vanbui confirmed the amended reviewed revision `d6ff0379f6ca110d7bc2f0f34678242feb991908` on 2026-10-23.

## Amendment 5: the 02-03 package test under 02-09 (APPROVED 2026-10-23)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-5.md` on 2026-10-23. It admits `scripts/lms/check-package-boundaries.test.mjs` into 02-09 Task 1, so its 02-03 expectations can follow the approved `./semantic-styles` export. The 02-09 plan digest and coverage change; nothing else does. Operator vanbui confirmed the amended reviewed revision `0b5c6872bda8443f38a2e79ad0ed7303687e0d51` on 2026-10-23.

## Amendment 6: identity-consistent fixtures in the 02-10 job tests (APPROVED 2026-10-24)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-6.md` on 2026-10-24. It admits `apps/backend/tests/platform-job-invariants.integration.test.ts` and `apps/backend/tests/platform-job-schema.integration.test.ts` into 02-13 Task 2, so their fixtures stop using the identity job type that the 02-13 identity invariant now refuses. The 02-13 plan digest and coverage change; nothing else does. Operator vanbui confirmed the amended reviewed revision `0c5c9dc79e9b159f5a8ce1f1bb3adf0649f9e6f7` on 2026-10-24.

## Amendment 7: the merge of main into lms and its notification-route correction (APPROVED 2026-10-24)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-7.md` on 2026-10-24, in chat with the orchestrating session, which recorded it. The JSON block below adds `integrations` (merge `b94c2162` after observation 31, with correction `815f8852`) and the new control digests for the verifier change in `26f724ff`. Operator vanbui confirmed the amended reviewed revision `53430695ffd142ca711733c7ce263ecc0f945150` on 2026-10-24. The integration and correction reviews stay attributed to `lms orchestrator session`. Progress observations 1–31 are unchanged.

## Operator confirmation of recorded reviews (2026-10-25)

Operator **vanbui** confirmed on 2026-10-25 that the behaviour reviews recorded as `lms orchestrator session` are accepted as reviewed: progress observations 1–40 and the amendment 7 integration (`b94c2162`) and correction (`815f8852`). This is option B of decision 2 in `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md`. Before confirming, the operator spot-checked six reviewed changes: `815f8852` (notification routes on the shared user bearer), `87a19d43` (`.env.example` mail provider left unset), `5214b8fe` (S3 privacy proven by configuration, not `isPrivate()`), `3fdef6cf` (test fakes merge `extend()`), `59e9d18c` (delivery test trap limited to byte-moving methods) and `fabe2edd` (evidence audit pins the manifest append-only). The recorded observations are unchanged. Observations recorded after 40 need their own confirmation.

## Amendment 8: closing bookkeeping for 02-18 (APPROVED 2026-10-25)

Operator vanbui approved `docs/contract-gaps/lms-platform-packages-amendment-8.md` on 2026-10-25, in chat with the orchestrating session, which recorded it. It admits `apps/backend/README.md` (already named by the web-packages record) into 02-18 Task 1. The 02-18 plan digest and coverage change in the JSON block below; nothing else does. Operator vanbui confirmed the amended reviewed revision `40837e96d90b05e9ed0023843deaaebee9ec2a8b` on 2026-10-25. Progress observations 1–40 are unchanged.

This single JSON block is the verifier input. Human decision bullets above remain pending until the operator deliberately updates both representations. The verifier uses this block; reviewers must inspect the decision itself.

```json
{
  "version": 1,
  "batch": "lms-phase2-02-01",
  "baselineHead": "b8f67d49613c4c7579032eaab44c36d5c8122714",
  "baselineTree": "60e3f69eedb3a8fcf61a54a113b18958a49391cc",
  "initialWorkingTree": {},
  "reviewedRevision": "40837e96d90b05e9ed0023843deaaebee9ec2a8b",
  "progressBase": "0a4848079480e4653d770765a31d241de12ac925",
  "records": {
    "docs/contract-gaps/lms-platform-jobs.md": "32fc644446d0e10210f585b0953f9623339f1c43fa4c8c905a0282121e3aff5a",
    "docs/contract-gaps/lms-platform-keycloak-transition.md": "93a1b592dc806341982ab18e1ad4775ddd958f0b77c0e8c97d6c1dd1ab4e1256",
    "docs/contract-gaps/lms-platform-web-packages.md": "a2606198bf034ccf8623c6884a137c59db2832316ff92d720b719e1ee8b2ba8a",
    "docs/contract-gaps/lms-platform-delivery.md": "142807d1dac0bbeeb947445bd7d392afde1da82c7f481a089c7c72d9ca06295b"
  },
  "controlDigests": {
    "scripts/lms/verify-phase2-contract-batch.mjs": "03049601ccacdf658d79033fd0678d571d01ea2e45fa6fadfd9ef844cb93c40f",
    "scripts/lms/verify-phase2-contract-batch.test.mjs": "1d3b7f0d6fec888089d474ce22fb772c3552045501d489029740664834f0fd52"
  },
  "planDigests": {
    "02-03": "c5170f1f965dd368e395b70a0d26c2230290409f4df79d106782642435355fb0",
    "02-04": "fff6beb343c7b96bda7fbce7c1288fee8b7ff3762a159f55f2b95e497db59ed6",
    "02-05": "91db5efb021e50fa67ca6107781c38d429b5cec33279e8b0baae6018cf0b6ac9",
    "02-06": "413efddd9509da2037b89a979cab9e5b0af3bf22e8c28f811776fde97249511d",
    "02-07": "a2fb4cf13f78f912e9eb9501a9c479e3b3e380641fbdab52d1aac1fa833acb3e",
    "02-08": "6e4d81dc8369d29f155d9eb3c0f8aef883bdb8c910132e20ac03b574e651ce35",
    "02-09": "eb4cd8cb9e916eef8fc33f51c472525f31f2eb2df4379584f95f65fa27249ca4",
    "02-10": "249575828d894b6069b4747c6e9e97448eb87bb15116c47bc0449dc78d1142f9",
    "02-11": "9f582bf784e464ac2e0b121c468a194b39d36b6d9c7ba9e0c885cd0bfe8aeeee",
    "02-12": "3e5b4c1e342fdd9c1d8e30cbc1a020910e51da32a93bdabd81e67889c95dac32",
    "02-13": "a1a05f68865db564abfd7305531bf80905851215dafa930da888ff0761bbfae1",
    "02-14": "86f7e1aef44ec4409a09e537d6521907d5d440b0be78fb2470a244daad1adb99",
    "02-15": "97f283c032c92f936cdd5bdd3d4c936059e87af2381c42627be9be8c4a0581c7",
    "02-16": "c0f55e761555ef864b7c90095eafa8a87c18ddd8e4d4ace4d5aac1bb90381ef5",
    "02-17": "68c291d37df0ead0d117540b16a4e6fd3508472d5dcf04709b88c40b01326e88",
    "02-18": "8f9f2cdad6e52fc7e01270f635395db68982b539cb573e99e2daaec439f0f99f"
  },
  "coverage": {
    "02-03": {
      "pnpm-workspace.yaml": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/typescript-config/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/typescript-config/base.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/typescript-config/nextjs.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "scripts/lms/workspace-packages.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/eslint-config/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/eslint-config/index.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/eslint-config/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "scripts/lms/check-package-boundaries.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "scripts/lms/check-package-boundaries.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-04": {
      "packages/web-auth/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/tsconfig.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/oidc.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/oidc.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/vitest.config.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/return-to.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/return-to.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/index.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-05": {
      "packages/web-auth/src/proxy-refresh.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/web-auth/src/proxy-refresh.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/oidc-session-refresh.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/proxy.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/oidc-auth-options.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/return-to.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/oidc-auth.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/oidc-configuration.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "pnpm-lock.yaml": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-06": {
      "packages/strapi-client/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/strapi-client/tsconfig.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/strapi-client/src/client.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/strapi-client/src/client.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/strapi-client/vitest.config.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/strapi-client/src/schema-fixture.test-d.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/transport/server-client.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "pnpm-lock.yaml": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-07": {
      "apps/backend/src/platform/keycloak-auth-strategy.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-current-user/routes/access.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/lms-transport-identity.unit.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/lms-transport-identity.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "docs/references/specification.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/generated/schema.d.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "docs/adr/0004-strapi-verifies-keycloak-access-tokens.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/lms-transport-contract.unit.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-information-asset/routes/selected.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-control-implementation/routes/csrm-control-implementation.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-request-attachment/routes/request-attachments.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment-request/routes/my-requests.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-ai-run/routes/ai-runs.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-analyst-insight/routes/alerts.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-request-note/routes/request-notes.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment-request/routes/my-request-status-summary.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-analyst-insight/routes/dashboard.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment-request/routes/request-assignment.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-risk/routes/risk-curation.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-analyst-insight/routes/reports.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-risk/routes/csrm-risk.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-administration/routes/csrm-administration.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/api/csrm-information-system/routes/selected.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/src/middlewares/csrm-keycloak-identity.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/transport/server-client.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/transport/server-client.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/transport/server-client-oidc.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/e2e/production-hardening.spec.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/lms-token-binding.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-auth.unit.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-auth.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-routes.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-boundary.unit.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-security.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/lms-effective-access.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/keycloak-identity.integration.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/helpers/iam-live-scim-gate.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/.env.local.example": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "docker/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/config/middlewares.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/keycloak-identity.unit.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/playwright.config.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/helpers/strapi-http-harness.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/served-operations.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/scripts/lms-benchmark/cli.mjs": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "packages/web-auth/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/auth/return-to.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "scripts/lms/check-package-boundaries.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-08": {
      "packages/design-tokens/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/bproton.css": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/semantic.css": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/app/globals.css": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/app/layout.tsx": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/edbright.css": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/theme.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/theme.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "pnpm-lock.yaml": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/src/lib/api/transport/server-client.test.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-09": {
      "packages/eslint-config/semantic-styles.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/eslint-config/semantic-styles.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "scripts/lms/check-semantic-styles.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "apps/csrm/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/fixtures/themes.html": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/fixtures/theme.spec.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/fixtures/playwright.config.ts": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/design-tokens/fixtures/serve.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "pnpm-lock.yaml": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "packages/eslint-config/package.json": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ],
      "scripts/lms/check-package-boundaries.test.mjs": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    },
    "02-10": {
      "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "docs/references/idambox-datamodel.jdl": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-schema.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/helpers/platform-job-runtime.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/database-invariants.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/contracts.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-invariants.unit.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ]
    },
    "02-11": {
      "apps/backend/src/platform/jobs/store.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/payload.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-store.unit.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-store.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/transitions.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-transitions.unit.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-transitions.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ]
    },
    "02-12": {
      "apps/backend/src/platform/jobs/registry.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/config.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/runner.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-runner.unit.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-runner.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/platform/jobs/lifecycle.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-lifecycle.unit.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-lifecycle.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "docs/migration/lms/JOB-RUNNER.md": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ]
    },
    "02-13": {
      "apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/keycloak-sync/outbox.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/database-invariants.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/user-lock.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/register-identity-writes.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/bootstrap/boot-mode.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/platform-job-replacement.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/served-operations.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-database-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-scim-patch.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-write-discipline.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/lms-application-slugs.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-ownership.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-keycloak-sync.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/lms-role-migration.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-scim-routes.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-write-discipline.unit.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-schema-contract.unit.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/helpers/iam-live-scim-gate.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/helpers/iam-postgres-gate.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/helpers/iam-process-runner.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/keycloak-sync/worker.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/keycloak-sync/job-handler.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/platform-job-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ],
      "apps/backend/tests/platform-job-schema.integration.test.ts": [
        "docs/contract-gaps/lms-platform-jobs.md"
      ]
    },
    "02-14": {
      "apps/backend/src/iam/keycloak-sync/job-handler.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/keycloak-sync/outbox.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/keycloak-sync/worker.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/register-identity-writes.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-keycloak-sync.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/database-invariants.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/src/iam/identity/user-lock.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ],
      "apps/backend/tests/platform-keycloak-bootstrap.integration.test.ts": [
        "docs/contract-gaps/lms-platform-keycloak-transition.md"
      ]
    },
    "02-15": {
      "apps/backend/src/platform/mailer/contracts.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/mailer/config.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/mailer/service.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-mailer.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/mailer/resend-transport.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-mailer-provider.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/.env.example": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "docs/migration/lms/PLATFORM-DELIVERY.md": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ]
    },
    "02-16": {
      "apps/backend/src/platform/files/config.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/files/register-storage.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/csrm/files/register-attachment-storage.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage-config.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage-registration.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/csrm/files/attachment-config.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/files/private-local-provider.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/csrm/files/private-local-provider.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/.env.example": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/config/plugins.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/scripts/lms-benchmark/cli.mjs": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/attachment-config.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/attachment-extraction.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/attachment-storage.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/harness-environment.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/helpers/iam-process-runner.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/helpers/strapi-http-harness.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-database-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-identity.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-keycloak-sync.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-ownership.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-scim-auth.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-scim-patch.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-scim-query.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-scim-token.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-service-isolation.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-source-registration.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/iam-write-discipline.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/lms-benchmark.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/csrm/playwright.config.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ]
    },
    "02-17": {
      "apps/backend/src/platform/files/storage-port.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/files/namespace.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage-isolation.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/csrm/files/storage-port.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/platform/files/send-stored-file.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/src/csrm/files/send-stored-file.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage-provider.unit.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/tests/platform-storage-delivery.integration.test.ts": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "docs/migration/lms/PLATFORM-DELIVERY.md": [
        "docs/contract-gaps/lms-platform-delivery.md"
      ]
    },
    "02-18": {
      "scripts/lms/verify-phase2-evidence.mjs": [
        "docs/contract-gaps/lms-platform-jobs.md",
        "docs/contract-gaps/lms-platform-keycloak-transition.md",
        "docs/contract-gaps/lms-platform-web-packages.md",
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "scripts/lms/verify-phase2-evidence.test.mjs": [
        "docs/contract-gaps/lms-platform-jobs.md",
        "docs/contract-gaps/lms-platform-keycloak-transition.md",
        "docs/contract-gaps/lms-platform-web-packages.md",
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md": [
        "docs/contract-gaps/lms-platform-jobs.md",
        "docs/contract-gaps/lms-platform-keycloak-transition.md",
        "docs/contract-gaps/lms-platform-web-packages.md",
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "docs/adr/0008-platform-job-runner-instead-of-pg-boss.md": [
        "docs/contract-gaps/lms-platform-jobs.md",
        "docs/contract-gaps/lms-platform-keycloak-transition.md",
        "docs/contract-gaps/lms-platform-web-packages.md",
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "docs/adr/0009-swappable-design-tokens.md": [
        "docs/contract-gaps/lms-platform-jobs.md",
        "docs/contract-gaps/lms-platform-keycloak-transition.md",
        "docs/contract-gaps/lms-platform-web-packages.md",
        "docs/contract-gaps/lms-platform-delivery.md"
      ],
      "apps/backend/README.md": [
        "docs/contract-gaps/lms-platform-web-packages.md"
      ]
    }
  },
  "baselineFiles": {
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md": null,
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md": null,
    "apps/backend/.env.example": "912dfc2789cff332cc44a6f15e128c6f1cbd76d7b1ec9f14b562123c248daffa",
    "apps/backend/README.md": "c45bcbf7b20cd8c87dbd6627f8546032cd1d43b02bc8a2976bfa51cc12e898f5",
    "apps/backend/config/middlewares.ts": "ebad2b0c3d9eefded3c1439b8755c3456af7ffa5fad0e82c392bd9ddfb8b4aee",
    "apps/backend/config/plugins.ts": "67897d961653fd42f2148388660417093252ae2e82db175579bc9b1d63aaa771",
    "apps/backend/scripts/lms-benchmark/cli.mjs": "ccf28158d285414ca809f742bbe7ccd5f651b6290a8f3ef6b638f8d2cb054a70",
    "apps/backend/src/api/csrm-administration/routes/csrm-administration.ts": "3bfec342f29670efd8bdd074fff7d1f53baabeb378461096ff72e98a12884771",
    "apps/backend/src/api/csrm-ai-run/routes/ai-runs.ts": "632d728cd287a63846326df260d03b05c52fa360f53d5ef7bdcb5226d4452fa6",
    "apps/backend/src/api/csrm-analyst-insight/routes/alerts.ts": "010bc577e6fd8cf44ab9eeba87ac737cb97217c7fb1749cb55ee1338dd41a51f",
    "apps/backend/src/api/csrm-analyst-insight/routes/dashboard.ts": "06bf49d5a86b40f477d85f58d8ddd358750b4658018a5de84b803eb0807c2d72",
    "apps/backend/src/api/csrm-analyst-insight/routes/reports.ts": "0023cd4c62ec97bb6a4b483179733a9c5dc4a37578fa5d7f828ee586e8509a4e",
    "apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts": "bc66f45cee31b83ec08292814521c36d0417a3c71736cba594b8d4587e97a002",
    "apps/backend/src/api/csrm-assessment-request/routes/my-request-status-summary.ts": "1a9da21c8826407740854e2620a4ba32460bb9f67eaf1ed95ee88946903c1823",
    "apps/backend/src/api/csrm-assessment-request/routes/my-requests.ts": "c922aeb89580ae2d70fae50de027cac4a1ea7df94bc4c6ec71b2ff9083064ce8",
    "apps/backend/src/api/csrm-assessment-request/routes/request-assignment.ts": "35ab2cf38fa526de9181e6b64dbc7c276db69163bc2c4a4aa99c56053205fb31",
    "apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts": "3c9f6e22951ecf51005309143694c9e78f01d66089b778f4b516aba159ceeba4",
    "apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts": "47299dc92e804eaca4437622b27ef4c6bd429efed4fb2254bb8d73a8337d2657",
    "apps/backend/src/api/csrm-control-implementation/routes/csrm-control-implementation.ts": "6a8796fdbf62e884dd55f1e5d0d4834900913ddc7d0d6a3e42268d475fce5ac1",
    "apps/backend/src/api/csrm-current-user/routes/access.ts": "7b95b3d7680178a385bad9b8b8165a39051aa1a843916050896fc85f279f6c7d",
    "apps/backend/src/api/csrm-information-asset/routes/selected.ts": "1264a7dd4ee3d33cf9d1d8c89c9e2f36e212a4c9082cd2df42878938620e2e60",
    "apps/backend/src/api/csrm-information-system/routes/selected.ts": "9b90e680d1aaededda64fd99e0d05aba7f2f0fbcbb8644d333bf23b5927347df",
    "apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts": "f6f21860950f69ecd5160222207a2f6c97f837f30a3ff06846afb71b2a3febf7",
    "apps/backend/src/api/csrm-request-attachment/routes/request-attachments.ts": "611e6108d4711a96291670bb5185ad550d92a8b53fddec648c5e5f73e10d1575",
    "apps/backend/src/api/csrm-request-note/routes/request-notes.ts": "856cd3d0fcbccc1284ac94166426fee3195dcdca3e5eb711f7c2eb6ae36d308e",
    "apps/backend/src/api/csrm-risk/routes/csrm-risk.ts": "7f327c2613b5b4a14d2e61bfa01f127834682ce4f994718ce90cb2f33354d362",
    "apps/backend/src/api/csrm-risk/routes/risk-curation.ts": "7d97a74f20574e904d7f52558a95b8c3d016974897c4565724bd2be791c98a6f",
    "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": null,
    "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json": "d7cc35d41272b1a6f70b4dd4dc3ab386db9c0e839992f751d2797e03c3b336d3",
    "apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json": "cbb381cd304be40c5eb52059a9077bc803080ab53faad02486d672c0f53062aa",
    "apps/backend/src/bootstrap/boot-mode.ts": "9a8d6e96b261a64ebb7937b7e36900d5f8db8c817ad148a72efe9dd6344182ec",
    "apps/backend/src/csrm/files/attachment-config.ts": "4fc84058fc22b58012e0cb57e49e45aa02aa1a1dafd84742e9a0706ca8e29832",
    "apps/backend/src/csrm/files/private-local-provider.ts": "cf18c7b1b76bd5175b363143fb3973c55e8a8d7f55e9811246b39b313510f5d9",
    "apps/backend/src/csrm/files/register-attachment-storage.ts": "8cff44e225574015e1124ad7b0f087ec1eb56b32b7c87ecff5871dfc66b5f923",
    "apps/backend/src/csrm/files/send-stored-file.ts": "06ae8b2f1d8fa8b9598325d02ee1231c3cddab5fc58ccdde5340d4d2cd94620f",
    "apps/backend/src/csrm/files/storage-port.ts": "b906cc7800eec33b96f0c6b85bf7cb43a191a872958e6b2d1086f0d0ce117a79",
    "apps/backend/src/iam/identity/database-invariants.ts": "a1647f963a6c3864a49d79de79bfdd9e0f5ef241f186ad72a2b6ca70d13a7a77",
    "apps/backend/src/iam/identity/register-identity-writes.ts": "95e70c6ee1d05d4ade8779ea559c528b4ce686a625c488b1795df5ac63da10ac",
    "apps/backend/src/iam/identity/user-lock.ts": "4d4dc1dac31c717e6a73cfc50d4c7c9032daedb56c7fe8cee87411a6920207e9",
    "apps/backend/src/iam/keycloak-sync/job-handler.ts": null,
    "apps/backend/src/iam/keycloak-sync/outbox.ts": "4bfd59ba30cd4b80cc85cb3c10fc6c1b41dfed79b43140d308863744e5927eed",
    "apps/backend/src/iam/keycloak-sync/worker.ts": "d81ff23bd40a368f4f8bf3f9081dda1556e84ba592c4f975a71eeb4c61ca9487",
    "apps/backend/src/index.ts": "361d5e44608b6357dd661ee0d0d6c2d02c32943a286afb7eca2d783f30873070",
    "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": "e0feb8b75b2eba0cc590fcdc71b34caf5365b00860567bf809f7f1cafefabec5",
    "apps/backend/src/middlewares/csrm-keycloak-identity.ts": "f6a12877d92f7e30d9508f5213f5f910094ff15c8f2718f53170331d97846d30",
    "apps/backend/src/platform/files/config.ts": null,
    "apps/backend/src/platform/files/namespace.ts": null,
    "apps/backend/src/platform/files/private-local-provider.ts": null,
    "apps/backend/src/platform/files/register-storage.ts": null,
    "apps/backend/src/platform/files/send-stored-file.ts": null,
    "apps/backend/src/platform/files/storage-port.ts": null,
    "apps/backend/src/platform/jobs/config.ts": null,
    "apps/backend/src/platform/jobs/contracts.ts": null,
    "apps/backend/src/platform/jobs/database-invariants.ts": null,
    "apps/backend/src/platform/jobs/lifecycle.ts": null,
    "apps/backend/src/platform/jobs/payload.ts": null,
    "apps/backend/src/platform/jobs/registry.ts": null,
    "apps/backend/src/platform/jobs/runner.ts": null,
    "apps/backend/src/platform/jobs/store.ts": null,
    "apps/backend/src/platform/jobs/transitions.ts": null,
    "apps/backend/src/platform/keycloak-auth-strategy.ts": null,
    "apps/backend/src/platform/mailer/config.ts": null,
    "apps/backend/src/platform/mailer/contracts.ts": null,
    "apps/backend/src/platform/mailer/resend-transport.ts": null,
    "apps/backend/src/platform/mailer/service.ts": null,
    "apps/backend/tests/attachment-config.unit.test.ts": "6e1f317a9fa259ced4446c89d97b767c41c14c45fdf4859666ab1d9be0a75c1e",
    "apps/backend/tests/attachment-extraction.unit.test.ts": "c21354eef9af58bdc41169695f0f3df9af5b271ca4030fce2830a399fdcff32d",
    "apps/backend/tests/attachment-storage.unit.test.ts": "d1641fb7dcceadbf8206d23d9f6926f4c23a528670b2d5f63e9ae2f327f4a107",
    "apps/backend/tests/harness-environment.integration.test.ts": "292c6854a3a89b1dfab5c7e6139e85495cd37f187b9aad8913132935d1eb39bd",
    "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": "8f7a3d64f8b6986343f8db853dccdf2bd54175ca1fcb2e7d39399230683deac9",
    "apps/backend/tests/helpers/iam-live-scim-gate.ts": "01f43298353c4eca8514c662cd2ae7e61efaf6473c9210f2e00c2d152afcccef",
    "apps/backend/tests/helpers/iam-postgres-gate.ts": "ef5bfe466f7e2dff29e42910c8a9fb8e89ae74d8a5d0625732226e92d3da7be5",
    "apps/backend/tests/helpers/iam-process-runner.ts": "acb28183952e3fe922603fde1b24bfcea41d069bebcad19dd181e0c5018ed4e2",
    "apps/backend/tests/helpers/platform-job-runtime.ts": null,
    "apps/backend/tests/helpers/strapi-http-harness.ts": "86885c60b259d792f92540a93a3801e8c15f46460a0eacefe13215ea8ed3de53",
    "apps/backend/tests/iam-database-invariants.integration.test.ts": "042f322323e8fe3e953cb686a7e4ca2afc6bae9af645cfe4847f0cf886d4f09e",
    "apps/backend/tests/iam-identity.integration.test.ts": "7d9f1472afc8e7c75a62a03b8fa535a1af8d00ba4464d4179bd3a3ef04ebdc4f",
    "apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts": "a2e02c52448d5c81587d6f3511fb1898f3aabefb3245615d14020233492f2725",
    "apps/backend/tests/iam-keycloak-sync.integration.test.ts": "2e4903316357c58fddc2b7b4afbe7d671b008f58491f7b2383051bfddc1ee427",
    "apps/backend/tests/iam-ownership.integration.test.ts": "838f5d5d6e267768d78ae07d53acba483e49c48557d592eb7ca0cf0c08e4881c",
    "apps/backend/tests/iam-schema-contract.unit.test.ts": "578cac93b146cfa4581fd165c23f2637f40053764c09cf743dc8fd1a09a90046",
    "apps/backend/tests/iam-scim-auth.integration.test.ts": "2d049fc14521f123299b576d48d6cd44e49f2dcef25ff4b055545831bb94a84a",
    "apps/backend/tests/iam-scim-auth.unit.test.ts": "316a9bff57d39e55ba510c17484eeec3db05e7c0c3fe1ccbd83982f8246b149c",
    "apps/backend/tests/iam-scim-boundary.unit.test.ts": "ef00f03547ebcb486dd3b25e6a92dffcbf61ee95c8756a29477cfde7334a8389",
    "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": "82fafe9da303b746aac483216be25d47e4ee5cd0006ec139709e4a7376dd5268",
    "apps/backend/tests/iam-scim-patch.integration.test.ts": "bacfbc933219e671dcdd079bef9bb2eca89af3cf8722eb846084c046f6158ce0",
    "apps/backend/tests/iam-scim-query.integration.test.ts": "3695e3859921a7d5ef4e1d42f931d23c43a4b8f614b44dacd58f4e4aeb8751ad",
    "apps/backend/tests/iam-scim-routes.integration.test.ts": "32e2c755d6aa001747ccde85f57256461d01551880ef1c4f361d7a5c0ba6460b",
    "apps/backend/tests/iam-scim-security.integration.test.ts": "8be9a858beabd2248a5359006424a25e2025d4ba07afec55db2eca7938c183db",
    "apps/backend/tests/iam-scim-token.integration.test.ts": "4a8b2f113e585958b585b9395074f9094bb154691b395199fac2d3e4f4848236",
    "apps/backend/tests/iam-service-isolation.integration.test.ts": "5bd8eac271f880ff9481a50f739c11e9a87e68f5727c26953965ccf65bd9ab79",
    "apps/backend/tests/iam-source-registration.integration.test.ts": "619575683960c3c8f3bcf3a258e44e8591e41269e6dee1e69796210fb7b5a27a",
    "apps/backend/tests/iam-write-discipline.integration.test.ts": "51d5b2ad27e87925630459605e06a0d7b089fa071c1fba03c425caab92284569",
    "apps/backend/tests/iam-write-discipline.unit.test.ts": "91a549981c835e1ef62973be65741ba9c341d995a9312a888cb5ac096c87cf9a",
    "apps/backend/tests/keycloak-identity.integration.test.ts": "7d03cfbbbcc9573362ce2c2e50e8c6e0ae4f8fb27e409220a967e4906f4acc7e",
    "apps/backend/tests/keycloak-identity.unit.test.ts": "05adedfdda6f6d462c56d2e8c48c8e68fd3d8fc98a1cb2790c8b47d54aced18f",
    "apps/backend/tests/lms-application-slugs.integration.test.ts": "0627f05077af8a0a21808dbd68a9e828fb6262d865ef3d39b55c8df9cce6b893",
    "apps/backend/tests/lms-benchmark.unit.test.ts": "59997ed619f427e86f47b6731da59a375b041b74bdaa7ca591724cea4744b522",
    "apps/backend/tests/lms-effective-access.integration.test.ts": "ecb06214d8c832d5aa70cf3a5a5a7004c75baab379095dffadcf5b7a8398602b",
    "apps/backend/tests/lms-role-migration.integration.test.ts": "df0b93701bda0eed845a95b67f2b5e32572269440d79a84ae786758ce79f27da",
    "apps/backend/tests/lms-token-binding.integration.test.ts": "b5191105278563dd7c13cfc89e689ce8047e94bff43279d030ee3e21b0276aba",
    "apps/backend/tests/lms-transport-contract.unit.test.ts": null,
    "apps/backend/tests/lms-transport-identity.integration.test.ts": null,
    "apps/backend/tests/lms-transport-identity.unit.test.ts": null,
    "apps/backend/tests/platform-job-invariants.integration.test.ts": null,
    "apps/backend/tests/platform-job-invariants.unit.test.ts": null,
    "apps/backend/tests/platform-job-lifecycle.integration.test.ts": null,
    "apps/backend/tests/platform-job-lifecycle.unit.test.ts": null,
    "apps/backend/tests/platform-job-replacement.integration.test.ts": null,
    "apps/backend/tests/platform-job-runner.integration.test.ts": null,
    "apps/backend/tests/platform-job-runner.unit.test.ts": null,
    "apps/backend/tests/platform-job-schema.integration.test.ts": null,
    "apps/backend/tests/platform-job-store.integration.test.ts": null,
    "apps/backend/tests/platform-job-store.unit.test.ts": null,
    "apps/backend/tests/platform-job-transitions.integration.test.ts": null,
    "apps/backend/tests/platform-job-transitions.unit.test.ts": null,
    "apps/backend/tests/platform-keycloak-bootstrap.integration.test.ts": null,
    "apps/backend/tests/platform-mailer-provider.unit.test.ts": null,
    "apps/backend/tests/platform-mailer.unit.test.ts": null,
    "apps/backend/tests/platform-storage-config.unit.test.ts": null,
    "apps/backend/tests/platform-storage-delivery.integration.test.ts": null,
    "apps/backend/tests/platform-storage-isolation.integration.test.ts": null,
    "apps/backend/tests/platform-storage-provider.unit.test.ts": null,
    "apps/backend/tests/platform-storage-registration.unit.test.ts": null,
    "apps/backend/tests/platform-storage.unit.test.ts": null,
    "apps/backend/tests/served-operations.integration.test.ts": "83d190ff9798c50212b41673972074211516620ced4cbc2182e86643cf7fa010",
    "apps/backend/types/generated/contentTypes.d.ts": "1dce80f295dd79fb77446ca293633e5678ddd95d13839e2e4713c0ec958214a1",
    "apps/csrm/.env.local.example": "89441977bacf1bb48ddcf864548e9919b26c1edbe65c299fbfafa203c503401c",
    "apps/csrm/README.md": "a902bf2a1ca84d0c1d8b9c8e14e2dff1c6dd8de174e417416a2244d966cfd8ce",
    "apps/csrm/app/globals.css": "bccacd59994ea89268cb09e2dc19e1d4207e28ff6243914ed424e79774b1d48c",
    "apps/csrm/app/layout.tsx": "dd9376d335a617af9484daacce6883a4237fc9ef3782aeb2f06e2b6e2ff0b601",
    "apps/csrm/e2e/production-hardening.spec.ts": "9216d1594e9e7d6fda004366468336d24eef60ab1a45632546ec8ed61500f2d0",
    "apps/csrm/package.json": "ca82b935cb9065dcdbae0e43431c5178f21b88f16b94e79623c29dcc85f78986",
    "apps/csrm/playwright.config.ts": "e4b83c403d492add88e09f24d69c4405eb7ea648faeaa829dc25824a70f338f8",
    "apps/csrm/proxy.ts": "26e8aedb93f27bced65e905ebea75c1c03aeb12a5cfbd14c0789d493e7b0defb",
    "apps/csrm/src/lib/api/generated/schema.d.ts": "bd252a336e986aa3393a5817a8ab0c389222ec8a796c059687bc235b5b2287d5",
    "apps/csrm/src/lib/api/transport/server-client-oidc.test.ts": "2d6cdeb9d62ba50c7bb7e9d7b8a940b6c033b67c30dfef8bf535cc2d1892d38e",
    "apps/csrm/src/lib/api/transport/server-client.test.ts": "d34d26ffa2362bcd97b1d435e0267402281ad602e73c4d0985d886f76a08c658",
    "apps/csrm/src/lib/api/transport/server-client.ts": "4ddf2ec65129f8a52eaf6a43f53359309f15e9959ea24158bf7b1fde05bc05ba",
    "apps/csrm/src/lib/auth/oidc-auth-options.ts": "bdd35f804cc1cf890bcaba4f6619f68157f4f393c9ec44bf42cf13b08c7f6507",
    "apps/csrm/src/lib/auth/oidc-auth.ts": "4a7ad7753ed51094fcc7489dbe1ddc658db680c246a65d0b4eefa9fbd86560eb",
    "apps/csrm/src/lib/auth/oidc-configuration.ts": "f03e110f2ea9dd8356a7bf43902b7b30f46a395234caa5e4f9e3ba5fa4011f16",
    "apps/csrm/src/lib/auth/oidc-session-refresh.ts": "3a03cc2e2f0dcd2029d58b2e37c1e325eba4cb85fb6b997de2b894d2bb77f28f",
    "apps/csrm/src/lib/auth/return-to.ts": "137ca2cb4071433e77813134482b29f715fa1c34983a712a7b347bf2b81b0e9d",
    "docker/README.md": "38bd1883e47a9a6a1efcc6f7cfd8e91571a0ca6989f286659b8a0b977a084be5",
    "docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md": "a4e8e735d50c2ff714777599f66aadeced9ddf9cb7265ac44f5895545932821a",
    "docs/adr/0004-strapi-verifies-keycloak-access-tokens.md": "4909ae619d3c27f5e687d0a6daaf9cd54f008f2f4706b30fe3e41a3b911fc028",
    "docs/adr/0008-platform-job-runner-instead-of-pg-boss.md": "fc695df983b6edfe1563f859abed8313bcd3802c1501dfcc71a56200506294e3",
    "docs/adr/0009-swappable-design-tokens.md": "88cd8ab1fbe8e65ec4fe300b6e6561a653e1b614260b3c630d1dabb909d652ab",
    "docs/migration/lms/JOB-RUNNER.md": null,
    "docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md": null,
    "docs/migration/lms/PLATFORM-DELIVERY.md": null,
    "docs/references/idambox-datamodel.jdl": "37cd153a88e1148456a7f65f744ce31523638b1406b195ce22643a13c3b5e9d5",
    "docs/references/served-operations.json": "41671e4a65e8fb949de921ef74ea9d1b4f09b944b7111aa31e098f91908d8b10",
    "docs/references/specification.json": "d17e4bb817c585b01f427dc0dac244af94f2bfe0105dcb59760ead491eb3bba6",
    "packages/design-tokens/README.md": null,
    "packages/design-tokens/bproton.css": null,
    "packages/design-tokens/edbright.css": null,
    "packages/design-tokens/fixtures/playwright.config.ts": null,
    "packages/design-tokens/fixtures/serve.mjs": null,
    "packages/design-tokens/fixtures/theme.spec.ts": null,
    "packages/design-tokens/fixtures/themes.html": null,
    "packages/design-tokens/package.json": null,
    "packages/design-tokens/semantic.css": null,
    "packages/design-tokens/theme.mjs": null,
    "packages/design-tokens/theme.test.mjs": null,
    "packages/eslint-config/README.md": null,
    "packages/eslint-config/index.mjs": null,
    "packages/eslint-config/package.json": null,
    "packages/eslint-config/semantic-styles.mjs": null,
    "packages/eslint-config/semantic-styles.test.mjs": null,
    "packages/strapi-client/package.json": null,
    "packages/strapi-client/src/client.test.ts": null,
    "packages/strapi-client/src/client.ts": null,
    "packages/strapi-client/src/schema-fixture.test-d.ts": null,
    "packages/strapi-client/tsconfig.json": null,
    "packages/strapi-client/vitest.config.ts": null,
    "packages/typescript-config/base.json": null,
    "packages/typescript-config/nextjs.json": null,
    "packages/typescript-config/package.json": null,
    "packages/web-auth/README.md": null,
    "packages/web-auth/package.json": null,
    "packages/web-auth/src/index.ts": null,
    "packages/web-auth/src/oidc.test.ts": null,
    "packages/web-auth/src/oidc.ts": null,
    "packages/web-auth/src/proxy-refresh.test.ts": null,
    "packages/web-auth/src/proxy-refresh.ts": null,
    "packages/web-auth/src/return-to.test.ts": null,
    "packages/web-auth/src/return-to.ts": null,
    "packages/web-auth/tsconfig.json": null,
    "packages/web-auth/vitest.config.ts": null,
    "pnpm-lock.yaml": "989d8902553e4b93a4021bad040f5c374a7b81506c1b1417785e3df39fe5321c",
    "pnpm-workspace.yaml": "3379c541241e67c5357654987ac8e2f2cd2311fbe0263c71ba9c458269b1ac61",
    "scripts/lms/check-package-boundaries.mjs": null,
    "scripts/lms/check-package-boundaries.test.mjs": null,
    "scripts/lms/check-semantic-styles.mjs": null,
    "scripts/lms/verify-phase2-evidence.mjs": null,
    "scripts/lms/verify-phase2-evidence.test.mjs": null,
    "scripts/lms/workspace-packages.test.mjs": null
  },
  "approval": {
    "operator": "vanbui",
    "date": "2026-10-23",
    "decision": "APPROVE",
    "wholeBatch": true,
    "recordDigestsConfirmed": {
      "docs/contract-gaps/lms-platform-jobs.md": "32fc644446d0e10210f585b0953f9623339f1c43fa4c8c905a0282121e3aff5a",
      "docs/contract-gaps/lms-platform-keycloak-transition.md": "93a1b592dc806341982ab18e1ad4775ddd958f0b77c0e8c97d6c1dd1ab4e1256",
      "docs/contract-gaps/lms-platform-web-packages.md": "a2606198bf034ccf8623c6884a137c59db2832316ff92d720b719e1ee8b2ba8a",
      "docs/contract-gaps/lms-platform-delivery.md": "142807d1dac0bbeeb947445bd7d392afde1da82c7f481a089c7c72d9ca06295b"
    }
  },
  "progress": [
    {
      "sequence": 1,
      "plan": "02-03",
      "task": 1,
      "status": "completed",
      "parent": "53c387a27c108ce971e24380d78a1af02fff3820",
      "revision": "ac02a6f6721ad87024ed5aa2331dd30ce27bcc60",
      "files": {
        "packages/typescript-config/base.json": {
          "before": null,
          "after": "a9941902fdd57e89fe69355bffafd82694afc609190d68a80749a4d694e7b6fd"
        },
        "packages/typescript-config/nextjs.json": {
          "before": null,
          "after": "1d56cc3990637648ee55da77129ffd7dec52ef1bd32e43bd0261dac2a16de3e1"
        },
        "packages/typescript-config/package.json": {
          "before": null,
          "after": "32b95bde0c25a32dd1e052a9f3a650dcd8fee95c59032f61219c7b9d59e73e9d"
        },
        "pnpm-workspace.yaml": {
          "before": "3379c541241e67c5357654987ac8e2f2cd2311fbe0263c71ba9c458269b1ac61",
          "after": "01ce7be98894668702c5eaf160362960ac8f23e1c2751569c67f4a8fc27a15fb"
        },
        "scripts/lms/workspace-packages.test.mjs": {
          "before": null,
          "after": "50dda0e57a023dfdf989a0de04a02058fab5998eae93ebd6a0a7ca1dab6fbb33"
        }
      },
      "diffSha256": "2b27699cb43110a9e0acc5354fe6880b0680d8eae59a0d4eb2939041a4eb53d7",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Adds packages/* to workspace discovery without changing app globs, allowBuilds, overrides or pins, and a private config-only package with strict base and Next extension; no runtime code, dependency or CSRM setting changes.",
        "diffSha256": "2b27699cb43110a9e0acc5354fe6880b0680d8eae59a0d4eb2939041a4eb53d7"
      }
    },
    {
      "sequence": 2,
      "plan": "02-03",
      "task": 2,
      "status": "completed",
      "parent": "1b5b08f3fd48109684e84ea5f3d10f3290f2c681",
      "revision": "f2947e0b5ab8b02c022f0fd55d7bf657a46b0cfd",
      "files": {
        "packages/eslint-config/README.md": {
          "before": null,
          "after": "411e42fb42f4d0ad04f38c32d0b12c06eba0d81682b259123241631e3326b95e"
        },
        "packages/eslint-config/index.mjs": {
          "before": null,
          "after": "7b5559910c52601b9f3d5dcd4ee9966ec19a11bedfce57db9b3a427d6331b395"
        },
        "packages/eslint-config/package.json": {
          "before": null,
          "after": "64555f1348fd0c3a2598f0c7e6b4cc63756d2d0d605aacad102c7c993b23e7c9"
        },
        "scripts/lms/check-package-boundaries.mjs": {
          "before": null,
          "after": "8c6f76971e2a2a84d5725f9fcfe135d1d1f513ef28b741754a367c9414cd0692"
        },
        "scripts/lms/check-package-boundaries.test.mjs": {
          "before": null,
          "after": "2797c6da6293dbd1ecd06bf0f7b1c18a197821e5deb33aa54446d1023685e4aa"
        }
      },
      "diffSha256": "5ad0c3b1e1a7a626183104f25abf7d9f17ec940fcaab36aacfde80eaa193e46e",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Adds a config-only lint package and a standard-library boundary checker that rejects package imports of apps, consumer aliases and generated schemas; no ESLint install, no app or runtime code changed.",
        "diffSha256": "5ad0c3b1e1a7a626183104f25abf7d9f17ec940fcaab36aacfde80eaa193e46e"
      }
    },
    {
      "sequence": 3,
      "plan": "02-04",
      "task": 1,
      "status": "completed",
      "parent": "cc47f2ff5b2264a163d5847f1c799a7fde7c250b",
      "revision": "dc7b97c10e02e027ff53c434793d66b9a9beca71",
      "files": {
        "packages/web-auth/package.json": {
          "before": null,
          "after": "0c49001cd6189f523302ff23981e5b687a79174621e6ce8715bd640028b750e5"
        },
        "packages/web-auth/src/oidc.test.ts": {
          "before": null,
          "after": "af049fa05617db01486282c274a45f6cc1bdf88418fd885c779a378ab4718293"
        },
        "packages/web-auth/src/oidc.ts": {
          "before": null,
          "after": "b7e4931797e31b8c570b640c58e95802dfb5bd5ed0c5d54189010db32d402d72"
        },
        "packages/web-auth/tsconfig.json": {
          "before": null,
          "after": "adf113a633d0dece3204e114a52de8b80d8df00a93697c214c08f81a111b2bfa"
        },
        "packages/web-auth/vitest.config.ts": {
          "before": null,
          "after": "ebaff40d69763c8188ab8fc508686afdcb33edfee088ce61af5c0479a69ad2ef"
        }
      },
      "diffSha256": "0113eeb59467b49d57690ee4dbd2d9c7041ab177eaf6227dccf37c6b70b42397",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Server-only Auth.js/Keycloak factory with behaviour identical to CSRM's oidc-auth-options and keycloak-token-client: same log shapes, Auth.js cookie defaults, 8h JWT, refresh margin and failure cleanup, no tokens in the browser session; nothing consumes it yet.",
        "diffSha256": "0113eeb59467b49d57690ee4dbd2d9c7041ab177eaf6227dccf37c6b70b42397"
      }
    },
    {
      "sequence": 4,
      "plan": "02-04",
      "task": 1,
      "status": "completed",
      "parent": "b95b055b2e58b59fc9631d58e70fbfbfcbbfd7c5",
      "revision": "51753e2064ae6a4c50cba46d13813ca9348f6383",
      "files": {
        "packages/web-auth/package.json": {
          "before": "0c49001cd6189f523302ff23981e5b687a79174621e6ce8715bd640028b750e5",
          "after": "a10f29f3b0084d59af204c7b65fb4d50a86a0b597297607b73e58fe0f5a84aa3"
        }
      },
      "diffSha256": "e3d238f3e4305c9d0e3db70e5cead83d0cf7b699babd9af536d2678363fa8beb",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Adds only the package root export entry pointing at src/index.ts for the public interface; no dependency, script or runtime behaviour changes, and nothing consumes the package yet.",
        "diffSha256": "e3d238f3e4305c9d0e3db70e5cead83d0cf7b699babd9af536d2678363fa8beb"
      }
    },
    {
      "sequence": 5,
      "plan": "02-04",
      "task": 2,
      "status": "completed",
      "parent": "23952093fe5d2bf8cea18828331e86d44043e548",
      "revision": "3b35055166166d4816603c80ec7a08ec1eb23f9b",
      "files": {
        "packages/web-auth/README.md": {
          "before": null,
          "after": "6118a57e79107b950aa139745033331fe28b616cb40d2ceb49464028862645ef"
        },
        "packages/web-auth/src/index.ts": {
          "before": null,
          "after": "87d3cf9cde105eb3e2b908ee331181cc2de69c12109da0d0c5394567ffdb55fc"
        },
        "packages/web-auth/src/return-to.test.ts": {
          "before": null,
          "after": "0d3c7edaf24b9c5ab608702915148297ca875db6a739835b1f85ffba283aaf98"
        },
        "packages/web-auth/src/return-to.ts": {
          "before": null,
          "after": "8158d3747469072f65529926c71dd1cfbe13318153726a774ca46260e85208d6"
        }
      },
      "diffSha256": "d952c5b3ef66a62be9c4bfec331c7bfe9cb311c660ae01bdc3a151e9d9b0eaf2",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Configured return-path validator identical to CSRM's validatedReturnTo under CSRM's policy (differentially checked on 200,022 inputs) plus a root index exporting server-only helpers and the closed session error; no browser token API, nothing consumes it yet.",
        "diffSha256": "d952c5b3ef66a62be9c4bfec331c7bfe9cb311c660ae01bdc3a151e9d9b0eaf2"
      }
    },
    {
      "sequence": 6,
      "plan": "02-04",
      "task": 2,
      "status": "completed",
      "parent": "7e9b393457bcd2be860b1ee8144ed682f420b2b2",
      "revision": "af7b70761d1f3f1cc37fed0a56e2c2a65f475507",
      "files": {
        "packages/web-auth/src/index.ts": {
          "before": "87d3cf9cde105eb3e2b908ee331181cc2de69c12109da0d0c5394567ffdb55fc",
          "after": "5316c5368ee9a9f2b5083d4d846f8bb6b4c19633bbca34668794a070935003a3"
        }
      },
      "diffSha256": "8fb11e737489adaa9b2948e6a6255ab129f3988e46ab5364a4608de0454cd51f",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Adds one root re-export of the proxy refresh helpers named as a package export in the approved web-packages record; the export surface stays server-only and loads nothing beyond what CSRM's refresh path already loads.",
        "diffSha256": "8fb11e737489adaa9b2948e6a6255ab129f3988e46ab5364a4608de0454cd51f"
      }
    },
    {
      "sequence": 7,
      "plan": "02-05",
      "task": 1,
      "status": "completed",
      "parent": "aaf4345cfbc716625ee9bf3866a36325669a55b3",
      "revision": "5f7c45cf4b99ce1f0645997a7394643a21d950e3",
      "files": {
        "apps/csrm/package.json": {
          "before": "ca82b935cb9065dcdbae0e43431c5178f21b88f16b94e79623c29dcc85f78986",
          "after": "de990d9a3485d97cdf26b3a22058649550338daf93a1e8547f696c521b236336"
        },
        "apps/csrm/src/lib/auth/oidc-session-refresh.ts": {
          "before": "3a03cc2e2f0dcd2029d58b2e37c1e325eba4cb85fb6b997de2b894d2bb77f28f",
          "after": "073cc22eefa2269aadeb8259dd3f612e71150b36ad47c408b4ab9785cd026a38"
        },
        "packages/web-auth/src/proxy-refresh.test.ts": {
          "before": null,
          "after": "78a4b012c2351f99ecc65865c1b160cc986f1f84f0b511edf4cd8ab627ad2d9c"
        },
        "packages/web-auth/src/proxy-refresh.ts": {
          "before": null,
          "after": "01118a8cc535aa3b1790fa9dd42b64b7ea5c84aecd6631f36d9fb9142a5d7067"
        }
      },
      "diffSha256": "ff1d3cc343e59b6dfd188cb4f8527c499d79a8a5500ae08bfe902d4e2cb44864",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "Moves the refresh-before-render helper and Set-Cookie application into the package unchanged (same server-action and auth-route skips, lazy next-auth imports, deletion rules); CSRM wraps it with its own configuration and adds the workspace dependency.",
        "diffSha256": "ff1d3cc343e59b6dfd188cb4f8527c499d79a8a5500ae08bfe902d4e2cb44864"
      }
    },
    {
      "sequence": 8,
      "plan": "02-05",
      "task": 2,
      "status": "completed",
      "parent": "cb2ab36198a6ecbaeeca8ffa29a1bad9269309ee",
      "revision": "1c787a1e171597cb42ef2e161ef815f07c7d666f",
      "files": {
        "apps/csrm/src/lib/auth/oidc-auth-options.ts": {
          "before": "bdd35f804cc1cf890bcaba4f6619f68157f4f393c9ec44bf42cf13b08c7f6507",
          "after": "0be3abe762e7e12dd5cc4d57db313966a097c24c85b95b8d55ecfb842a82577e"
        },
        "pnpm-lock.yaml": {
          "before": "989d8902553e4b93a4021bad040f5c374a7b81506c1b1417785e3df39fe5321c",
          "after": "6f601b27556250bc017d7fa54e475f2e1513dd9d403423d455288490d170e191"
        }
      },
      "diffSha256": "c9690afe601516dad68a097b277a4ef406b2412ce4da05062f8f8a9e8e0d9053",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-22",
        "decision": "compatible",
        "acceptedBehavior": "CSRM's Auth.js options now come from the package with application csrm, /sign-in routes and CSRM's fetch transport; exports, session shape, logs and refresh semantics unchanged (6,468 CSRM unit tests pass). Lockfile adds only workspace importers at existing versions.",
        "diffSha256": "c9690afe601516dad68a097b277a4ef406b2412ce4da05062f8f8a9e8e0d9053"
      }
    },
    {
      "sequence": 9,
      "plan": "02-06",
      "task": 1,
      "status": "completed",
      "parent": "280b8afbd8ec098e19a5bc7750f64434a6ca3912",
      "revision": "d7fdfbe6c7bd967c69c307b156a574f8feaf375f",
      "files": {
        "packages/strapi-client/package.json": {
          "before": null,
          "after": "70cb4d039bd60fbd7029724c306190bb1f1c19cf4855cf9cde61a3158b5d10b3"
        },
        "packages/strapi-client/src/client.test.ts": {
          "before": null,
          "after": "979c3bde4ec6863806d5975ad7a926c1470c96ad686a79313233e875d441a0e9"
        },
        "packages/strapi-client/src/client.ts": {
          "before": null,
          "after": "6a422def599154f7b86ba20408ac3693ae186b85bd4e4f85ad0ce388792678ba"
        },
        "packages/strapi-client/tsconfig.json": {
          "before": null,
          "after": "adf113a633d0dece3204e114a52de8b80d8df00a93697c214c08f81a111b2bfa"
        },
        "packages/strapi-client/vitest.config.ts": {
          "before": null,
          "after": "1d26c543f4107f9469431c8cb6f2af5973968f090dc2d20944f8f972b206044f"
        }
      },
      "diffSha256": "8238daf52cf29e41983a4e09072bab42652bcddccdfc57a78c21ccd6cc1082fd",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Generic openapi-fetch constructor parameterised by caller schema with per-request injected headers and fetch, base validation equal to CSRM's, no static token or env credential, credential errors sanitised; nothing consumes it yet.",
        "diffSha256": "8238daf52cf29e41983a4e09072bab42652bcddccdfc57a78c21ccd6cc1082fd"
      }
    },
    {
      "sequence": 10,
      "plan": "02-06",
      "task": 2,
      "status": "completed",
      "parent": "c9cc0db928a7477133d2da785dd644600ee19955",
      "revision": "f910d0d6eb9974b65387b06d190d9b9d066e45cd",
      "files": {
        "apps/csrm/package.json": {
          "before": "de990d9a3485d97cdf26b3a22058649550338daf93a1e8547f696c521b236336",
          "after": "b1d806378c884379f739c37b2176ae5bd32877ef3fea97a6239773c0e61dc378"
        },
        "apps/csrm/src/lib/api/transport/server-client.ts": {
          "before": "4ddf2ec65129f8a52eaf6a43f53359309f15e9959ea24158bf7b1fde05bc05ba",
          "after": "0297b0f5dca0c588338cf573f4855cae68fd0a9d8bd98aac2d716db71a043269"
        },
        "packages/strapi-client/src/schema-fixture.test-d.ts": {
          "before": null,
          "after": "4d1b4828e660b2972fef55e0fc3c532c55265b56cfbf268b797ec61f4c62dea9"
        },
        "pnpm-lock.yaml": {
          "before": "6f601b27556250bc017d7fa54e475f2e1513dd9d403423d455288490d170e191",
          "after": "3f4c29b0f37dccd8a2d245160cb06fef324d176259fe92f2fe5bb037fa9a30e4"
        }
      },
      "diffSha256": "59e2b0c469c07c4be39658a48271a2a6b512fa1a1e1675b2c384430073e8939c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "CSRM delegates REST-base validation to the package with its own error message preserved and keeps its existing header seam (API token plus identity headers) and client construction for 02-07; compile fixture proves schema isolation; all CSRM tests unchanged and passing.",
        "diffSha256": "59e2b0c469c07c4be39658a48271a2a6b512fa1a1e1675b2c384430073e8939c"
      }
    },
    {
      "sequence": 11,
      "plan": "02-07",
      "task": 1,
      "status": "completed",
      "parent": "c397da795293039d31b3dd8f4602e2e72a993b7b",
      "revision": "0552edabe10b70462928adacf31b214c70527207",
      "files": {
        "apps/backend/config/middlewares.ts": {
          "before": "ebad2b0c3d9eefded3c1439b8755c3456af7ffa5fad0e82c392bd9ddfb8b4aee",
          "after": "ee846022f9c3dc4295920de1c99865ff06180ccc8d642d8667b2f64f4f74df2f"
        },
        "apps/backend/scripts/lms-benchmark/cli.mjs": {
          "before": "ccf28158d285414ca809f742bbe7ccd5f651b6290a8f3ef6b638f8d2cb054a70",
          "after": "7ce9fdb4d4c371661a4bc7b133dfc5e13b9721ce4f79b711dce66e94a0b32956"
        },
        "apps/backend/src/api/csrm-administration/routes/csrm-administration.ts": {
          "before": "3bfec342f29670efd8bdd074fff7d1f53baabeb378461096ff72e98a12884771",
          "after": "cd1a69523cb4f78ddf2b721fcc2b2206c3857b12128f4985dea35e2c05c4a96c"
        },
        "apps/backend/src/api/csrm-ai-run/routes/ai-runs.ts": {
          "before": "632d728cd287a63846326df260d03b05c52fa360f53d5ef7bdcb5226d4452fa6",
          "after": "0b884c1ef928b9c7382c5f3c07dbde8c74a9be696678869334983a8a750f4f06"
        },
        "apps/backend/src/api/csrm-analyst-insight/routes/alerts.ts": {
          "before": "010bc577e6fd8cf44ab9eeba87ac737cb97217c7fb1749cb55ee1338dd41a51f",
          "after": "1aab36cd1bd68fd89427291097591913968d0d2b92aaa97251dbf35caf9384d2"
        },
        "apps/backend/src/api/csrm-analyst-insight/routes/dashboard.ts": {
          "before": "06bf49d5a86b40f477d85f58d8ddd358750b4658018a5de84b803eb0807c2d72",
          "after": "eb722183d8fb61f8a4da2a486abfaaac80c31dbf6dcc6b9b913621386b00fede"
        },
        "apps/backend/src/api/csrm-analyst-insight/routes/reports.ts": {
          "before": "0023cd4c62ec97bb6a4b483179733a9c5dc4a37578fa5d7f828ee586e8509a4e",
          "after": "f38f67072d1e79a57035726e0b45ad84d42fb3ec07a4a692478a2d03bd4d5011"
        },
        "apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts": {
          "before": "bc66f45cee31b83ec08292814521c36d0417a3c71736cba594b8d4587e97a002",
          "after": "4005a24bcb0278e70f218bb349fa2cf347296fbaccb1fa9cae7af6929956249b"
        },
        "apps/backend/src/api/csrm-assessment-request/routes/my-request-status-summary.ts": {
          "before": "1a9da21c8826407740854e2620a4ba32460bb9f67eaf1ed95ee88946903c1823",
          "after": "03a835a9bd990c09b739dbbc9b31dba57da4827eabfdaf01f6f4e1d4cf77fe0a"
        },
        "apps/backend/src/api/csrm-assessment-request/routes/my-requests.ts": {
          "before": "c922aeb89580ae2d70fae50de027cac4a1ea7df94bc4c6ec71b2ff9083064ce8",
          "after": "bb2f4caf89f0c2c15a72947af3ac67912623a72737f226cf8b7164f607f520dc"
        },
        "apps/backend/src/api/csrm-assessment-request/routes/request-assignment.ts": {
          "before": "35ab2cf38fa526de9181e6b64dbc7c276db69163bc2c4a4aa99c56053205fb31",
          "after": "6fa4b08e5e368348c10a1bfeb1f378ad0ed5ec34e45a1688914b433bc7a518b2"
        },
        "apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts": {
          "before": "3c9f6e22951ecf51005309143694c9e78f01d66089b778f4b516aba159ceeba4",
          "after": "073a6be874073229e322bb908192b285098ab022253444b02ce7daf68b7c2318"
        },
        "apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts": {
          "before": "47299dc92e804eaca4437622b27ef4c6bd429efed4fb2254bb8d73a8337d2657",
          "after": "5eb35ada10f78f00789aaa882de5bb23d0f8ce1cbf2763d7b536c7359409c623"
        },
        "apps/backend/src/api/csrm-control-implementation/routes/csrm-control-implementation.ts": {
          "before": "6a8796fdbf62e884dd55f1e5d0d4834900913ddc7d0d6a3e42268d475fce5ac1",
          "after": "eb05b9c50b1d413d68c25a837a912339243f55eecb6828c64269b2afb242d7e2"
        },
        "apps/backend/src/api/csrm-current-user/routes/access.ts": {
          "before": "7b95b3d7680178a385bad9b8b8165a39051aa1a843916050896fc85f279f6c7d",
          "after": "c433732341f51680a7d97a7c0a5f7de9748f2bb012bcc443b5278a56e74ee659"
        },
        "apps/backend/src/api/csrm-information-asset/routes/selected.ts": {
          "before": "1264a7dd4ee3d33cf9d1d8c89c9e2f36e212a4c9082cd2df42878938620e2e60",
          "after": "f9c7028c9e40e442971ddb2f583c4b0e7ebb48aadf8f4f61d3a946e7c8552fd0"
        },
        "apps/backend/src/api/csrm-information-system/routes/selected.ts": {
          "before": "9b90e680d1aaededda64fd99e0d05aba7f2f0fbcbb8644d333bf23b5927347df",
          "after": "80865396a36b74dd98a7bc6f89e0e300b8d16bec504f583aa94f8389655f58f7"
        },
        "apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts": {
          "before": "f6f21860950f69ecd5160222207a2f6c97f837f30a3ff06846afb71b2a3febf7",
          "after": "4d6d210b1fbc706f19a4ff3392cb79bb4dbd1dc979ad6a440b277e8cd569ad5a"
        },
        "apps/backend/src/api/csrm-request-attachment/routes/request-attachments.ts": {
          "before": "611e6108d4711a96291670bb5185ad550d92a8b53fddec648c5e5f73e10d1575",
          "after": "e518b1fbe27f69a6aad02357995a27e1086dcb91d1c4f333a36f81aad47be85e"
        },
        "apps/backend/src/api/csrm-request-note/routes/request-notes.ts": {
          "before": "856cd3d0fcbccc1284ac94166426fee3195dcdca3e5eb711f7c2eb6ae36d308e",
          "after": "268d3efe77838e5cf594dc7cb4729e3eb12c1d2441d037ee035a1f5e1cb6d53f"
        },
        "apps/backend/src/api/csrm-risk/routes/csrm-risk.ts": {
          "before": "7f327c2613b5b4a14d2e61bfa01f127834682ce4f994718ce90cb2f33354d362",
          "after": "07f6695c8c4fc0042279e3eccfed300d2a93fe521181d76c1104f3b63d9579f2"
        },
        "apps/backend/src/api/csrm-risk/routes/risk-curation.ts": {
          "before": "7d97a74f20574e904d7f52558a95b8c3d016974897c4565724bd2be791c98a6f",
          "after": "e4a64747115a251deba7cb3ed77e08c1d56fd74fd803922a58893a8c981db3e0"
        },
        "apps/backend/src/index.ts": {
          "before": "361d5e44608b6357dd661ee0d0d6c2d02c32943a286afb7eca2d783f30873070",
          "after": "8aaf8bb0472a904f3a91e81bc65fbd32a6c939da53ee4c0259f8aa14a298339f"
        },
        "apps/backend/src/middlewares/csrm-keycloak-identity.ts": {
          "before": "f6a12877d92f7e30d9508f5213f5f910094ff15c8f2718f53170331d97846d30",
          "after": "a01e9b53cf39ac26f12dea82eaac58f6ff38acc25bb16538343dfb6d728bace8"
        },
        "apps/backend/src/platform/keycloak-auth-strategy.ts": {
          "before": null,
          "after": "348c09e44915debaf09a82812bac3926ba038fac5e951a116b4e2323291ff25a"
        },
        "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": {
          "before": "8f7a3d64f8b6986343f8db853dccdf2bd54175ca1fcb2e7d39399230683deac9",
          "after": "fd37c613bf38a90f3edc6018d24a653efbb765842a787cca6c89bedb7c9b929e"
        },
        "apps/backend/tests/helpers/iam-live-scim-gate.ts": {
          "before": "01f43298353c4eca8514c662cd2ae7e61efaf6473c9210f2e00c2d152afcccef",
          "after": "45b89915b8c61348b184eb34dead3812a0f858b1d29d9de676f345d122db4533"
        },
        "apps/backend/tests/helpers/strapi-http-harness.ts": {
          "before": "86885c60b259d792f92540a93a3801e8c15f46460a0eacefe13215ea8ed3de53",
          "after": "8acb4b3ceff1abf68d0c3f2ceacf7af1c18148ea92f3bbc9eed4495fe3c806db"
        },
        "apps/backend/tests/iam-scim-boundary.unit.test.ts": {
          "before": "ef00f03547ebcb486dd3b25e6a92dffcbf61ee95c8756a29477cfde7334a8389",
          "after": "145d272bae02faaf1ecb9de45a06dee139d87b4eeb2edf07460bced803344c1c"
        },
        "apps/backend/tests/iam-scim-routes.integration.test.ts": {
          "before": "32e2c755d6aa001747ccde85f57256461d01551880ef1c4f361d7a5c0ba6460b",
          "after": "095a161d0ee844f72b6316d4123c00d05cf56c8f71f70de67ceb1989ef94602c"
        },
        "apps/backend/tests/keycloak-identity.integration.test.ts": {
          "before": "7d03cfbbbcc9573362ce2c2e50e8c6e0ae4f8fb27e409220a967e4906f4acc7e",
          "after": "6c0c6f5a03990209dfc2bb900184ba5aa2ea1b5cee22241ea1516d37a8319285"
        },
        "apps/backend/tests/keycloak-identity.unit.test.ts": {
          "before": "05adedfdda6f6d462c56d2e8c48c8e68fd3d8fc98a1cb2790c8b47d54aced18f",
          "after": "b9f8a78d487caea5465556837e4cb89cfbbd3f454d84a0555213ccb5cca0fd52"
        },
        "apps/backend/tests/lms-effective-access.integration.test.ts": {
          "before": "ecb06214d8c832d5aa70cf3a5a5a7004c75baab379095dffadcf5b7a8398602b",
          "after": "da02c9c69b4899fb6a48a52cef4625c6f284ada4811c1c5667af30e41717e439"
        },
        "apps/backend/tests/lms-token-binding.integration.test.ts": {
          "before": "b5191105278563dd7c13cfc89e689ce8047e94bff43279d030ee3e21b0276aba",
          "after": "e2685057eb06cfdf6358d0d3cd0b9c69f935f4e11b18f9137583050598f7e44d"
        },
        "apps/backend/tests/lms-transport-identity.integration.test.ts": {
          "before": null,
          "after": "8db7ec291faccc9ae015f3d37a004ce556e48aa3dd65b3baf7deb6cb6efda832"
        },
        "apps/backend/tests/lms-transport-identity.unit.test.ts": {
          "before": null,
          "after": "6f072b8296fb5c65e83dfbe05f5e77acb7c2a8aa07058354cfcbd81245164f67"
        },
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "83d190ff9798c50212b41673972074211516620ced4cbc2182e86643cf7fa010",
          "after": "4a53641709bf02d8757663337fbd0f4347479b0c060745fa5e125ba419e9e410"
        },
        "apps/csrm/e2e/production-hardening.spec.ts": {
          "before": "9216d1594e9e7d6fda004366468336d24eef60ab1a45632546ec8ed61500f2d0",
          "after": "b52b1c4ca3c35b1e3d98ee683e45bcd9e4d67d95748a3b913a47f798e3f672ca"
        },
        "apps/csrm/playwright.config.ts": {
          "before": "e4b83c403d492add88e09f24d69c4405eb7ea648faeaa829dc25824a70f338f8",
          "after": "4c26cef523704853122303ad3df5737a08ec736a6fb7008244e66479952ab749"
        },
        "apps/csrm/src/lib/api/transport/server-client-oidc.test.ts": {
          "before": "2d6cdeb9d62ba50c7bb7e9d7b8a940b6c033b67c30dfef8bf535cc2d1892d38e",
          "after": "1cdb69f159b615199b7e0ab285cfbea32c08a3006964573a6b1510623cfd4848"
        },
        "apps/csrm/src/lib/api/transport/server-client.test.ts": {
          "before": "d34d26ffa2362bcd97b1d435e0267402281ad602e73c4d0985d886f76a08c658",
          "after": "3dafd5f000eab246eb1667432e3c35d18ffd06c41f1469cc5e82df81382a909e"
        },
        "apps/csrm/src/lib/api/transport/server-client.ts": {
          "before": "0297b0f5dca0c588338cf573f4855cae68fd0a9d8bd98aac2d716db71a043269",
          "after": "734a6d787890b0be4967955d3a8a672772b3ea81f315ff2f62d66fe2ef963ee6"
        },
        "apps/csrm/src/lib/auth/return-to.ts": {
          "before": "137ca2cb4071433e77813134482b29f715fa1c34983a712a7b347bf2b81b0e9d",
          "after": "e3a2c53aa8241c8bdf6e1417e9059e529c6c30345b039c46666a8ec0fe479956"
        },
        "docs/references/served-operations.json": {
          "before": "41671e4a65e8fb949de921ef74ea9d1b4f09b944b7111aa31e098f91908d8b10",
          "after": "c6c47adca7ad4b11a742a503959bb1e1a07fe8e4d9e64189604e3293b2bb1b23"
        },
        "packages/web-auth/package.json": {
          "before": "a10f29f3b0084d59af204c7b65fb4d50a86a0b597297607b73e58fe0f5a84aa3",
          "after": "7ddaca28afa724dd2b8fde51887d4ba07d32afac05d3a724e2ddde4e89336f82"
        }
      },
      "diffSha256": "c772b4d5669ee0915e069fd55f6b9bbb53d38b848bc51bd14ace5bfa1759e859",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "One user bearer per request through the idambox-keycloak strategy (RS256, issuer, audiences, azp-to-application, exactly one active subject); 88 settings plus the operator-approved request core router; refusals 401 without credential and application 403 otherwise; dev bridge guards unchanged; SCIM untouched; matrix 215/215 and 12 identity/SCIM integration files green.",
        "diffSha256": "c772b4d5669ee0915e069fd55f6b9bbb53d38b848bc51bd14ace5bfa1759e859"
      }
    },
    {
      "sequence": 12,
      "plan": "02-07",
      "task": 2,
      "status": "completed",
      "parent": "23e39036da141bf7415fa1e3d2e2af116be76fb0",
      "revision": "42db2505ac6b0f2236bfca178d450b80f5b3cc59",
      "files": {
        "apps/backend/README.md": {
          "before": "c45bcbf7b20cd8c87dbd6627f8546032cd1d43b02bc8a2976bfa51cc12e898f5",
          "after": "5df8741020239eed2b695238c61387a86b45050640f8855d15145bcaed1ccd4b"
        },
        "apps/backend/tests/lms-transport-contract.unit.test.ts": {
          "before": null,
          "after": "29e0ead7ebf8eb79570db025af9539caaa5936714ea649388f7093f2833b8a48"
        },
        "apps/csrm/.env.local.example": {
          "before": "89441977bacf1bb48ddcf864548e9919b26c1edbe65c299fbfafa203c503401c",
          "after": "01d19ff5c34d356076d4aab81c4988221411f7ff56790fec254ef9fed05eb2b9"
        },
        "apps/csrm/README.md": {
          "before": "a902bf2a1ca84d0c1d8b9c8e14e2dff1c6dd8de174e417416a2244d966cfd8ce",
          "after": "108596d2474208f3fab15cff0358f7a0e803b2fc691c1aa91743150d11b43e2b"
        },
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "bd252a336e986aa3393a5817a8ab0c389222ec8a796c059687bc235b5b2287d5",
          "after": "35cb873406fdbe120b484c99c112c4edb7e892ed9b042458b229ba2db0b45f06"
        },
        "docker/README.md": {
          "before": "38bd1883e47a9a6a1efcc6f7cfd8e91571a0ca6989f286659b8a0b977a084be5",
          "after": "f9c49e73c5fbdec1c88ebbf973f504657afa3c093daf258a1e8f7e7f75c28272"
        },
        "docs/adr/0004-strapi-verifies-keycloak-access-tokens.md": {
          "before": "4909ae619d3c27f5e687d0a6daaf9cd54f008f2f4706b30fe3e41a3b911fc028",
          "after": "7a42034af4e77236fccc0c235c2e90ad64e45fbb202ad9d52f8a04428d6bdc78"
        },
        "docs/references/specification.json": {
          "before": "d17e4bb817c585b01f427dc0dac244af94f2bfe0105dcb59760ead491eb3bba6",
          "after": "2afa9b8de775fce8349999c1cc927ec1e57be4cf57c23d245ca353ccc963c4e2"
        }
      },
      "diffSha256": "3e1db5acf6cbc33947ab29a306071ea178923518ffe64393daea9910ebd1db83",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Contract-only: one bearer security scheme on every human operation (129, incl. the operator-approved request core router), SCIM unchanged, obsolete header removed; generated CSRM types change one doc comment with identical declarations; ADR 0004 and READMEs describe the shared bearer; static token removed from the CSRM example.",
        "diffSha256": "3e1db5acf6cbc33947ab29a306071ea178923518ffe64393daea9910ebd1db83"
      }
    },
    {
      "sequence": 13,
      "plan": "02-07",
      "task": 2,
      "status": "completed",
      "parent": "9520687b379932a620948055f5081a0aae696a1a",
      "revision": "46107d1a3055a0799e4312faf39d29580dc529bd",
      "files": {
        "apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts": {
          "before": "4005a24bcb0278e70f218bb349fa2cf347296fbaccb1fa9cae7af6929956249b",
          "after": "247ceb34d820498e92a30407194a984b731067bdadec035c0cf6f5b7287d9eb1"
        },
        "apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts": {
          "before": "4d6d210b1fbc706f19a4ff3392cb79bb4dbd1dc979ad6a440b277e8cd569ad5a",
          "after": "f561ea1f81fb1e43d2f649239b12c7954a1da1ea8dd63874780a89cc86306391"
        },
        "apps/backend/tests/helpers/strapi-http-harness.ts": {
          "before": "8acb4b3ceff1abf68d0c3f2ceacf7af1c18148ea92f3bbc9eed4495fe3c806db",
          "after": "6cabc293b8feb7fcde6f0a148829357de74a6353af593d7db3399b828a0e7d25"
        },
        "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": {
          "before": "82fafe9da303b746aac483216be25d47e4ee5cd0006ec139709e4a7376dd5268",
          "after": "d842a8eef532497cd41f189f72d16af71d372b7a56e4e3185be6e9dc72364e54"
        },
        "apps/backend/tests/lms-transport-identity.unit.test.ts": {
          "before": "6f072b8296fb5c65e83dfbe05f5e77acb7c2a8aa07058354cfcbd81245164f67",
          "after": "bd4903b64ef084bfc8b086af7f2c3497432eb6ee4ef565cd5e16ccd86dc6052f"
        },
        "docs/references/served-operations.json": {
          "before": "c6c47adca7ad4b11a742a503959bb1e1a07fe8e4d9e64189604e3293b2bb1b23",
          "after": "b68885bfb2eb5f3450e21e4f0e11b6152f5f5449c1e81305c09d589d18608f8d"
        }
      },
      "diffSha256": "8bdd25de6f22a3430ce0caec779f5253f73ea9c659ddef9986fc8225b308b8bf",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Amendment 2 correction: the 26 questionnaire, generation, review-queue and revert-to-draft routes that had no auth block select idambox-keycloak with unchanged policies; the regenerated inventory shows all 129 served human routes on the strategy and 21 SCIM routes on source-bearer; the unit test now fails on any served human route left on the Strapi default; the harness binds test subjects below the Document Service and the SCIM lifecycle test compares against the bound row.",
        "diffSha256": "8bdd25de6f22a3430ce0caec779f5253f73ea9c659ddef9986fc8225b308b8bf"
      }
    },
    {
      "sequence": 14,
      "plan": "02-07",
      "task": 2,
      "status": "completed",
      "parent": "4b7dad593222203089078e7abaaa24f3cac23f50",
      "revision": "0c6bc444b4f59852da7f52a855285509ec2d2c54",
      "files": {
        "scripts/lms/check-package-boundaries.test.mjs": {
          "before": "2797c6da6293dbd1ecd06bf0f7b1c18a197821e5deb33aa54446d1023685e4aa",
          "after": "75c784e6f6a2e97e9bc12a064529967de181312766b56d48e9843286a91d183f"
        }
      },
      "diffSha256": "5428520a05c01c5f4350f0872c4a449a4fa962740ca17ee956dfa70bae4b637c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Amendment 3: the operator's Windows fix to the shared-config test is re-applied byte for byte; the resolved eslint-config entry is imported through pathToFileURL, with no assertion change.",
        "diffSha256": "5428520a05c01c5f4350f0872c4a449a4fa962740ca17ee956dfa70bae4b637c"
      }
    },
    {
      "sequence": 15,
      "plan": "02-08",
      "task": 1,
      "status": "completed",
      "parent": "c6b53c7c727e4df2b2a55a9b05368510bec6a92f",
      "revision": "2227b0944fec78050b1868cc7a303539e7385b43",
      "files": {
        "apps/csrm/app/globals.css": {
          "before": "bccacd59994ea89268cb09e2dc19e1d4207e28ff6243914ed424e79774b1d48c",
          "after": "01f97e5ad767f80bfd7ecd49b5c8c7a60a43d3e31d8b6fe655444602a61f2b21"
        },
        "apps/csrm/app/layout.tsx": {
          "before": "dd9376d335a617af9484daacce6883a4237fc9ef3782aeb2f06e2b6e2ff0b601",
          "after": "09b9e63a20d764a9b305d3b5d0a4078688a655cb7a9e435cfe3cf319c6f102b5"
        },
        "apps/csrm/package.json": {
          "before": "b1d806378c884379f739c37b2176ae5bd32877ef3fea97a6239773c0e61dc378",
          "after": "43572793d58c1bb796f068b157050934914576186225bf5a6b713da7f20bec9e"
        },
        "packages/design-tokens/bproton.css": {
          "before": null,
          "after": "4363be7733c55aa946f16c324b7f5b1c99eb31f01fd3c994b30910f32df21212"
        },
        "packages/design-tokens/package.json": {
          "before": null,
          "after": "cb3cac15fe7f4e0c0bfd20531eb6e8597d22f18e4ece6678c690ce8dbea310e2"
        },
        "packages/design-tokens/semantic.css": {
          "before": null,
          "after": "16b0685f945ad5d7cebf15cdf20aecd2762daccdfd0849a9cae4238b9e227de1"
        },
        "pnpm-lock.yaml": {
          "before": "3f4c29b0f37dccd8a2d245160cb06fef324d176259fe92f2fe5bb037fa9a30e4",
          "after": "5ffa825970c0049e94d828ca129f6b846bac17c1b0a86fea55c2e41c9cee2cfe"
        }
      },
      "diffSha256": "9afa95e24b34223c8bf226c15c26662764feb5766caf950dcd769cde2f3a1428",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "BProton token values and the Tailwind v4 alias block move unchanged into @idambox/design-tokens (bproton.css scoped to html[data-theme=bproton], semantic.css); CSRM imports them after Tailwind and sets the theme on its document; the compiled stylesheet differs from the previous build only in that selector. Browser comparison pending in Task 3.",
        "diffSha256": "9afa95e24b34223c8bf226c15c26662764feb5766caf950dcd769cde2f3a1428"
      }
    },
    {
      "sequence": 16,
      "plan": "02-08",
      "task": 2,
      "status": "completed",
      "parent": "d92e14593160c77f888b32491f040cbae68bf465",
      "revision": "fe9954efdf29f1e564958737ce630d501d363352",
      "files": {
        "packages/design-tokens/edbright.css": {
          "before": null,
          "after": "9dbe4b1cf5f7f0d07f7de218db5137e6a7a46fd7aec1c47f56f71bd6ca497363"
        },
        "packages/design-tokens/theme.mjs": {
          "before": null,
          "after": "cb6d02ec0fe83539a0e337c37f152a5bde1165642df165706967e7ef946bb5ef"
        },
        "packages/design-tokens/theme.test.mjs": {
          "before": null,
          "after": "1725730ad7f2b83032e277b713a47e758153963097312f46dd6120c2ae764c56"
        }
      },
      "diffSha256": "fe8bea6e88ece4fc4f38387cd6594312127678731adcdf9e7e898f009447220c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "EdBright defines every BProton semantic name with documented source aliases plus the eight next/font inputs as system stacks (compiled font utilities and preflight resolve to system families first; no font assets); resolveLmsTheme returns edbright only when unset, accepts edbright/bproton exactly and refuses blank, cased or unknown values without echoing them.",
        "diffSha256": "fe8bea6e88ece4fc4f38387cd6594312127678731adcdf9e7e898f009447220c"
      }
    },
    {
      "sequence": 17,
      "plan": "02-08",
      "task": 2,
      "status": "completed",
      "parent": "23524c5190d7876277f682e38aab981140167e8d",
      "revision": "640ef4954ccb6287628a2aa3070c36cb5c1ae9ba",
      "files": {
        "apps/csrm/src/lib/api/transport/server-client.test.ts": {
          "before": "3dafd5f000eab246eb1667432e3c35d18ffd06c41f1469cc5e82df81382a909e",
          "after": "7f34b48a78f0066aee1c2dba3930f89b1d8f455e2127db2cc3efad7f5d98e850"
        }
      },
      "diffSha256": "cbaa63cff858992b40ffcf91dd38d4d54a0989c14b18d0ceb8220a5792687507",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Amendment 4: the operator's Windows fix to the CSRM transport test is re-applied byte for byte; TEMP and TMP are redirected with TMPDIR before the guard is imported and restored afterwards, with no assertion change.",
        "diffSha256": "cbaa63cff858992b40ffcf91dd38d4d54a0989c14b18d0ceb8220a5792687507"
      }
    },
    {
      "sequence": 18,
      "plan": "02-08",
      "task": 3,
      "status": "completed",
      "parent": "fa63692da3bf289bc15bcfb95d3116008a5ce2e4",
      "revision": "a44c2eb654a201a3cbf5fbeeb029e6d6acd837d2",
      "files": {
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md": {
          "before": null,
          "after": "acf05ac6d32aa4ae362a6633bf80eb1e33a926e91d2646bd7f018a9bd029ca62"
        }
      },
      "diffSha256": "373274c7b20ceeea229291a22c2b83563a15189fe468d9436baa0f994c545c7a",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Visual comparison recorded: the frozen 36-cell before set against two after runs of the token-moved tree; date-shift cells and one-level anti-aliasing noise explained cell by cell and accepted by the operator instead of a zero-tolerance pass; manifest, before set, masks and thresholds unchanged.",
        "diffSha256": "373274c7b20ceeea229291a22c2b83563a15189fe468d9436baa0f994c545c7a"
      }
    },
    {
      "sequence": 19,
      "plan": "02-09",
      "task": 1,
      "status": "completed",
      "parent": "565e4d814bac57658b8b85fe5295007b3c08b122",
      "revision": "7ff4255cde892b3b75701be8db09c807fbbe4e5c",
      "files": {
        "apps/csrm/package.json": {
          "before": "43572793d58c1bb796f068b157050934914576186225bf5a6b713da7f20bec9e",
          "after": "0071af74d888622564ae13acaae3b7a94537ad4c1144b1f0865e1d0ddf5921d2"
        },
        "packages/design-tokens/package.json": {
          "before": "cb3cac15fe7f4e0c0bfd20531eb6e8597d22f18e4ece6678c690ce8dbea310e2",
          "after": "3ab8f6c450bb4f5a86ed4e46f8648b3ad68debb0851cea54d4a4b34c14e13efa"
        },
        "packages/eslint-config/package.json": {
          "before": "64555f1348fd0c3a2598f0c7e6b4cc63756d2d0d605aacad102c7c993b23e7c9",
          "after": "62173201c7923ff25a7ca6c202a03da4795806282cf014cdcd0628b0f6c8535a"
        },
        "packages/eslint-config/semantic-styles.mjs": {
          "before": null,
          "after": "33d69d6d13bd5dff2cd21464851cbdbb56c6c0d70427fb2a4b708d12eba259ff"
        },
        "packages/eslint-config/semantic-styles.test.mjs": {
          "before": null,
          "after": "21c37ae33843d176ea2c8c34dd365fa972c583f4d187c03de191374ea0884ec5"
        },
        "pnpm-lock.yaml": {
          "before": "5ffa825970c0049e94d828ca129f6b846bac17c1b0a86fea55c2e41c9cee2cfe",
          "after": "d906b3895afc81cf3e67d03417a8d5666d58e16d61ab2bbd85a4e67b803b1985"
        },
        "scripts/lms/check-semantic-styles.mjs": {
          "before": null,
          "after": "01de4be237978aac0de3fc1d9d5cd69a29d0e6b818464bdf15f3d2716b497f25"
        }
      },
      "diffSha256": "5b09ba7edf27741dfb28b3939a4992a42d0c6dc5c9d92f7226e2a7ed497339af",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Shared semantic-styles scanner (installed TypeScript compiler, no new parser) rejects palette, arbitrary and inline colours and builder/concatenation bypasses (36 negative fixtures fail, 12 positive pass, orchestrator probes caught); exact theme-definition exemptions only; CSRM lint keeps typegen and tsc and scans 469 files with 0 violations; refuses a zero-file CSRM scan; LMS reported absent.",
        "diffSha256": "5b09ba7edf27741dfb28b3939a4992a42d0c6dc5c9d92f7226e2a7ed497339af"
      }
    },
    {
      "sequence": 20,
      "plan": "02-09",
      "task": 1,
      "status": "completed",
      "parent": "641a345cd5c20741fed9665390ad18f692b18343",
      "revision": "5d971a0723acfc4556cd495769239fd0eca6459a",
      "files": {
        "packages/eslint-config/package.json": {
          "before": "62173201c7923ff25a7ca6c202a03da4795806282cf014cdcd0628b0f6c8535a",
          "after": "7238baf346d2f5ce9d99662ee2c58907bcd1c9521693a9cbb256469b0f497fff"
        },
        "scripts/lms/check-package-boundaries.test.mjs": {
          "before": "75c784e6f6a2e97e9bc12a064529967de181312766b56d48e9843286a91d183f",
          "after": "14b7a5a90124db8fcc53279723cc81d1a75b38473d28df11874069c08cb6052a"
        }
      },
      "diffSha256": "c7fc68a6af4de0e487a7f086eaacbeb2fc011bce8ae4a17f37549c4ee6baa0b1",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Amendment 5 correction: the 02-03 package-boundaries test expects the approved ./semantic-styles export (all other subpaths still unexported) and the added rule tests; eslint-config build/typecheck/lint stay single node commands, so all 128 script tests pass.",
        "diffSha256": "c7fc68a6af4de0e487a7f086eaacbeb2fc011bce8ae4a17f37549c4ee6baa0b1"
      }
    },
    {
      "sequence": 21,
      "plan": "02-09",
      "task": 2,
      "status": "completed",
      "parent": "a5018e712d3ea81fe95a94f0d38caf00a703e1f0",
      "revision": "395ad221a76a7f90dddeba58a51fde26edb9b281",
      "files": {
        "packages/design-tokens/README.md": {
          "before": null,
          "after": "fe9a2e0a8472384bdc9f93bfd1ea8edbd2998b49c3a0a4bd764f4eb721fba957"
        },
        "packages/design-tokens/fixtures/playwright.config.ts": {
          "before": null,
          "after": "bc0bde1c0274c4f026c026cddfc1b7cd24acd40b7d4be033bc4392fcda2d32de"
        },
        "packages/design-tokens/fixtures/serve.mjs": {
          "before": null,
          "after": "f82a45c3d1d3870e51c2dbd8e88e929518673fedbfc9e54512df9478d1111756"
        },
        "packages/design-tokens/fixtures/theme.spec.ts": {
          "before": null,
          "after": "8ad2c66e7cff74cc3fcf9f8f6f57edffda32d3deb16455ad97e1f510f60e69c9"
        },
        "packages/design-tokens/fixtures/themes.html": {
          "before": null,
          "after": "6a3b9bb6a5828a0c07d4cc6199a520e630339e6bb001fa38810ea7bb5aac5fb5"
        }
      },
      "diffSha256": "c9891a64695bc6c5f27f008ea99a14a6df0927c3976f65b3ac98e5e0a3c7b99a",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Isolated theme fixture (allowlisted loopback server, package-local pinned Playwright/axe, run-isolated ignored output): four combinations pass in Chromium; EdBright computes to the system stack with no font requests; BProton has zero contrast conflicts; EdBright's five source contrast conflicts are asserted exactly and documented for amended review without changing values.",
        "diffSha256": "c9891a64695bc6c5f27f008ea99a14a6df0927c3976f65b3ac98e5e0a3c7b99a"
      }
    },
    {
      "sequence": 22,
      "plan": "02-10",
      "task": 1,
      "status": "completed",
      "parent": "4c6af8c08f8fc821f3c007d0b7844a4d5c58860b",
      "revision": "baa903355d6cb34444a3cc297a75486cc63fbdb7",
      "files": {
        "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": {
          "before": null,
          "after": "a9b7ee5a5112ac1c5f0f6a88b0db3aff2573dba350fe2267f370e58252b1dc7d"
        },
        "apps/backend/tests/helpers/platform-job-runtime.ts": {
          "before": null,
          "after": "3eb748428281f4f53cbdae10d12fb18101f139442436ac4de7fca38859a87acb"
        },
        "apps/backend/tests/platform-job-schema.integration.test.ts": {
          "before": null,
          "after": "cb052cba06fdc86710673ea708f8690c9e98f05e3952c408b051762daea18f7b"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "1dce80f295dd79fb77446ca293633e5678ddd95d13839e2e4713c0ec958214a1",
          "after": "264729b4c77575156ffba3c43bebbef44e556aa615178fddf11ff04519490429"
        },
        "docs/references/idambox-datamodel.jdl": {
          "before": "37cd153a88e1148456a7f65f744ce31523638b1406b195ce22643a13c3b5e9d5",
          "after": "26954f9f53c2d98037fb59a3a50c7f7a8d16c0f37836062fa82024f1f3a3625a"
        }
      },
      "diffSha256": "3033008648278f206e1968d86a6ef96608a3cae7e03d2eedaa19251584c740c9",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "idambox-job schema, JDL and Strapi-generated types match the approved record exactly (17 fields, three private, one-way user relation, no route); probes pass on SQLite and disposable PostgreSQL 16: defaults, private internal reads and restart retention; no mounted job route (GET 404, mutations 405 as for every unmounted path).",
        "diffSha256": "3033008648278f206e1968d86a6ef96608a3cae7e03d2eedaa19251584c740c9"
      }
    },
    {
      "sequence": 23,
      "plan": "02-10",
      "task": 2,
      "status": "completed",
      "parent": "651ac9f534cd44e00d8ea1c8a8ad436c84ed109c",
      "revision": "306adf7e77560a73c6577c743af1145c22f2721b",
      "files": {
        "apps/backend/src/index.ts": {
          "before": "8aaf8bb0472a904f3a91e81bc65fbd32a6c939da53ee4c0259f8aa14a298339f",
          "after": "6701cec139f9fe9c94491e44e873083735c76ddc7549273ca13ead30ee59f9fa"
        },
        "apps/backend/src/platform/jobs/contracts.ts": {
          "before": null,
          "after": "672e924a595e23606a122d01a97db1d4d917c4314cfc5e3d1f800fc9b2efee42"
        },
        "apps/backend/src/platform/jobs/database-invariants.ts": {
          "before": null,
          "after": "6a2109679946061001b073fd974f8c51e7d1708d0f408c0cb6bb7c9195463cbe"
        },
        "apps/backend/tests/platform-job-invariants.integration.test.ts": {
          "before": null,
          "after": "a25602977e7711d919650fca74058b441d5dba80ac1e5f0ddad87649cf82574c"
        },
        "apps/backend/tests/platform-job-invariants.unit.test.ts": {
          "before": null,
          "after": "d6f08339ff4023b2b682259ef2c2903414e78dc53af34d56f797d96b1fee2c2a"
        }
      },
      "diffSha256": "da987a59eb080ae4f3c7e33b80d717aa430c773885ceb71b1583f49c463e5d9f",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Boot-time job invariants after schema sync in every mode: recomputed scoped keys, duplicate-tuple, state/lease/attempt/generation and user-reference refusals without repair; metadata-named unique and dispatch indexes with verified-equivalent concurrent creation (PostgreSQL catalog columns cast to text); no worker starts before them (password-setup dispatcher moved into bootstrap after the admin-boot return). Unit 45/45; both-engine integration and boot suites 177/179 then 3/3 after the companion fake fix.",
        "diffSha256": "da987a59eb080ae4f3c7e33b80d717aa430c773885ceb71b1583f49c463e5d9f"
      }
    },
    {
      "sequence": 24,
      "plan": "02-11",
      "task": 1,
      "status": "completed",
      "parent": "6910f1d6c04a0db934ffacec0726ab3f2125818c",
      "revision": "1fd27a1718921b8fdf734dc05c69222a36643dee",
      "files": {
        "apps/backend/src/platform/jobs/payload.ts": {
          "before": null,
          "after": "449c5074a06abcc6a620eb135dc57d4dd2f8aa86564a32435380333400fa35c0"
        },
        "apps/backend/src/platform/jobs/store.ts": {
          "before": null,
          "after": "1654fd16b600ab78572761ff93eed4a49c7d4fd6afa32de5c9580434c3e76e8b"
        },
        "apps/backend/tests/platform-job-store.integration.test.ts": {
          "before": null,
          "after": "e435ffb111768be83e5fcfd59114ec5d698947f849ec232d8507f60b97f7dbcf"
        },
        "apps/backend/tests/platform-job-store.unit.test.ts": {
          "before": null,
          "after": "87991c0b549d7b0cd3fc15896e94d9b5e02be4141465dc465464203c9cf33588"
        }
      },
      "diffSha256": "057df0805cdf3b6fb62ab11ff99240f203463e2b6510f24248dbd6fddf95b445",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Scoped enqueue returns one durable identity under concurrent identical calls and refuses digest collisions; atomic conditional claim against fresh database time grants exactly one owner across independent connections, increments generation and attempts only for eligible work, never claims or charges a disabled application's job, and dead-letters an expired final attempt. Proven on SQLite and PostgreSQL 16.",
        "diffSha256": "057df0805cdf3b6fb62ab11ff99240f203463e2b6510f24248dbd6fddf95b445"
      }
    },
    {
      "sequence": 25,
      "plan": "02-11",
      "task": 2,
      "status": "completed",
      "parent": "bcf0506e2251c34e4507da5ee3775ef899b6a0b5",
      "revision": "dcca58576c7ed8951f87d30bdb1ac20e2a88cd95",
      "files": {
        "apps/backend/src/platform/jobs/transitions.ts": {
          "before": null,
          "after": "3e2f1346daec40050c92e75cf1f5de6763ba476d6064d6bce7f174ef8e51d869"
        },
        "apps/backend/tests/platform-job-transitions.integration.test.ts": {
          "before": null,
          "after": "e0a979411ca9a4ba5f43103b68482b10fc89e34d8d3d3adfa6fe2c86adbc5577"
        },
        "apps/backend/tests/platform-job-transitions.unit.test.ts": {
          "before": null,
          "after": "56aa3ad802337eb4620030d65ceff5ce3e36a4baf7feb16bdcb32978c4bba9a9"
        }
      },
      "diffSha256": "a69a1cf850503f10051aa7c7f21ede1116eab3bbce2a6e969188e7d789c5add5",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Renew, complete, retry and cancel share one fence (id, generation, processing, owner, lease strictly after fresh database time; equality is expired) applied after the row lock; stale, superseded or expired callers change zero rows and receive lost-authority. Transitions leave coherent lease and terminal state, retries use capped full-jitter backoff and persist dead-letter on exhaustion with a sanitized code only. Proven on SQLite and PostgreSQL 16 with independent connections.",
        "diffSha256": "a69a1cf850503f10051aa7c7f21ede1116eab3bbce2a6e969188e7d789c5add5"
      }
    },
    {
      "sequence": 26,
      "plan": "02-12",
      "task": 1,
      "status": "completed",
      "parent": "e81abe83485610b3c3b36fece1f2dac4634a8de8",
      "revision": "a179679c5f569ae55d44ec0d75b34c5592433981",
      "files": {
        "apps/backend/src/platform/jobs/config.ts": {
          "before": null,
          "after": "05c32c051eea1ae5269fa93c872047381239cf070ced9017b86ab3a7c3759147"
        },
        "apps/backend/src/platform/jobs/registry.ts": {
          "before": null,
          "after": "2ad7b6d1977740c8be2299ee27a2b21a304786ac4520bdeb8f69f409da4ffd6f"
        },
        "apps/backend/src/platform/jobs/runner.ts": {
          "before": null,
          "after": "de3915b48eea25205b9cd2f402aaec81ffef78ecb1687e1bd79b8e70ed8bebbb"
        },
        "apps/backend/tests/platform-job-runner.integration.test.ts": {
          "before": null,
          "after": "2cb88f8b72f09ba2149733e878c93b8a477e5c15739c93922789012f4a3d6469"
        },
        "apps/backend/tests/platform-job-runner.unit.test.ts": {
          "before": null,
          "after": "88b3a54db54d2d5862b95322c92b2b38ed67ef610ecb7be2b8685ea926763994"
        }
      },
      "diffSha256": "b6a98e65fd90b61bd7c14b4303fb730678d89a8f0ba6fb066aa9ab3df88b3fe2",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Typed registry with an empty production registry, approved bounded runner config, and a single-poll runner: validated payloads reach the registered handler under an attempt deadline and abort signal and finish through fenced transitions; unknown types or invalid payloads fail closed with sanitized codes; an application or handler that becomes ineligible after claim is released through the same fence with the attempt refunded and deferred one poll interval so it cannot starve eligible work. Proven on SQLite and PostgreSQL 16.",
        "diffSha256": "b6a98e65fd90b61bd7c14b4303fb730678d89a8f0ba6fb066aa9ab3df88b3fe2"
      }
    },
    {
      "sequence": 27,
      "plan": "02-12",
      "task": 2,
      "status": "completed",
      "parent": "c6349501cbbd3e6498626b0f6663f90e3107ca24",
      "revision": "fd4fddfd7b1bf5af6bff2b711ce0d498407b452e",
      "files": {
        "apps/backend/src/platform/jobs/lifecycle.ts": {
          "before": null,
          "after": "87eb8c0c916e64102a68eb6d70219809be34889e9bb97d0700da589b140d422e"
        },
        "apps/backend/tests/platform-job-lifecycle.integration.test.ts": {
          "before": null,
          "after": "3c0c07fd09a79a915c365d5b7153ea0187c11c51c0622f98d29ae3b666e3950f"
        },
        "apps/backend/tests/platform-job-lifecycle.unit.test.ts": {
          "before": null,
          "after": "b3b11ab5a72165ac717d4cbecaaab1232cff456a41a6c32652448718a6b80c25"
        },
        "docs/migration/lms/JOB-RUNNER.md": {
          "before": null,
          "after": "ada4118e904eccff7a9b93fb74df143cf4212d9f13cbbdd694b000aab9400e75"
        }
      },
      "diffSha256": "2dfc6d008a95a9c9f5602af87f975a30ac716a61e72dc81b44d2d307e1851df4",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "One non-overlapping job worker per Strapi instance with explicit start and stop: stop aborts the in-flight attempt, stops scheduling and drains for at most one lease interval; a stalled handler keeps the local registration so no second worker starts, while its durable lease expires and is recovered elsewhere; a live foreign lease survives shutdown and restart; exhaustion reaches dead-letter with a bounded code and logs carry only sanitized codes. Schema unchanged; operator guide in docs/migration/lms/JOB-RUNNER.md. Proven on SQLite and PostgreSQL 16.",
        "diffSha256": "2dfc6d008a95a9c9f5602af87f975a30ac716a61e72dc81b44d2d307e1851df4"
      }
    },
    {
      "sequence": 28,
      "plan": "02-13",
      "task": 1,
      "status": "completed",
      "parent": "49fc52dfc23c46b20f6134873983b73017875193",
      "revision": "e48bc3b5f4c47d87d59b0083989266475a453ff9",
      "files": {
        "apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json": {
          "before": "cbb381cd304be40c5eb52059a9077bc803080ab53faad02486d672c0f53062aa",
          "after": null
        },
        "apps/backend/src/bootstrap/boot-mode.ts": {
          "before": "9a8d6e96b261a64ebb7937b7e36900d5f8db8c817ad148a72efe9dd6344182ec",
          "after": "81f7ffc28f0a839e1ce505f6bf143f4695cae811b986e8d30b2ccd412374c634"
        },
        "apps/backend/src/iam/identity/database-invariants.ts": {
          "before": "a1647f963a6c3864a49d79de79bfdd9e0f5ef241f186ad72a2b6ca70d13a7a77",
          "after": "7abd65d6f57709a0777dab35bcd148e6a51f83dffb43092d2ceb818dee158a41"
        },
        "apps/backend/src/iam/identity/register-identity-writes.ts": {
          "before": "95e70c6ee1d05d4ade8779ea559c528b4ce686a625c488b1795df5ac63da10ac",
          "after": "8647edc80d627d35d0fd070c0f13b6b0c15d62f88487b2f26959adbc018e8bd0"
        },
        "apps/backend/src/iam/identity/user-lock.ts": {
          "before": "4d4dc1dac31c717e6a73cfc50d4c7c9032daedb56c7fe8cee87411a6920207e9",
          "after": "b24db374feee57182f64431d03dc415405e4d28c52bb1efe68e7ebf40f85b0ba"
        },
        "apps/backend/src/iam/keycloak-sync/job-handler.ts": {
          "before": null,
          "after": "b1837c973ba699a97066606b78fa0efe2add1988846fbe1d58ef470f5a5313a7"
        },
        "apps/backend/src/iam/keycloak-sync/outbox.ts": {
          "before": "4bfd59ba30cd4b80cc85cb3c10fc6c1b41dfed79b43140d308863744e5927eed",
          "after": "1885ddc12a77bc71f2cd36ffb3f44e22dfe357c852919a4573c519240fd24960"
        },
        "apps/backend/src/iam/keycloak-sync/worker.ts": {
          "before": "d81ff23bd40a368f4f8bf3f9081dda1556e84ba592c4f975a71eeb4c61ca9487",
          "after": "22ec5d6cc30b3f390e6f88e99cce648946cfdb69b54a3a5d510a184accb069fb"
        },
        "apps/backend/src/index.ts": {
          "before": "6701cec139f9fe9c94491e44e873083735c76ddc7549273ca13ead30ee59f9fa",
          "after": "83543df743b98bcdb2bfb3f74e9c8b658440333a6fa6fff4eb34c4866d907f92"
        },
        "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": {
          "before": "e0feb8b75b2eba0cc590fcdc71b34caf5365b00860567bf809f7f1cafefabec5",
          "after": "e6a96b84dee758ce10082cafa168ba2fb00103232ac6c3ff6fd9cf117b72fb1e"
        },
        "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": {
          "before": "fd37c613bf38a90f3edc6018d24a653efbb765842a787cca6c89bedb7c9b929e",
          "after": "cfd74d9a046096b7f4755048fa314b599e43f17d4e37dd704fc1f8033214ef71"
        },
        "apps/backend/tests/helpers/iam-live-scim-gate.ts": {
          "before": "45b89915b8c61348b184eb34dead3812a0f858b1d29d9de676f345d122db4533",
          "after": "babee48338f4c5a1b941c8497f619489ba0962cb49cd867324841c9b14620f2b"
        },
        "apps/backend/tests/helpers/iam-process-runner.ts": {
          "before": "acb28183952e3fe922603fde1b24bfcea41d069bebcad19dd181e0c5018ed4e2",
          "after": "c35563777a842f5c00ea9d3eeafbfa6251b41f5c05e3bdbaa4b68b08f5d8b602"
        },
        "apps/backend/tests/iam-database-invariants.integration.test.ts": {
          "before": "042f322323e8fe3e953cb686a7e4ca2afc6bae9af645cfe4847f0cf886d4f09e",
          "after": "6224782dbbeb516920db54ce345aa1123bf064d87f24da255e2a6d289f05e3cd"
        },
        "apps/backend/tests/iam-keycloak-sync.integration.test.ts": {
          "before": "2e4903316357c58fddc2b7b4afbe7d671b008f58491f7b2383051bfddc1ee427",
          "after": "8adc1f61e8b828e23c9e3b9861708f88f343aafec8f056fbff876d61d8978de0"
        },
        "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": {
          "before": "d842a8eef532497cd41f189f72d16af71d372b7a56e4e3185be6e9dc72364e54",
          "after": "80aad14f95fabd9263ea99d1390bae49470bddb74906ba7c1ccc1db3e6dc7560"
        },
        "apps/backend/tests/iam-scim-patch.integration.test.ts": {
          "before": "bacfbc933219e671dcdd079bef9bb2eca89af3cf8722eb846084c046f6158ce0",
          "after": "b060f87ba0eaa9b85018b329d0ff8afd6709085d8befde40cd77c6eefcd79864"
        },
        "apps/backend/tests/iam-scim-routes.integration.test.ts": {
          "before": "095a161d0ee844f72b6316d4123c00d05cf56c8f71f70de67ceb1989ef94602c",
          "after": "7c80fa74ec1e30b4f915bf65999196674db2862022bfc6d7b36c4855bbea1ce4"
        },
        "apps/backend/tests/iam-write-discipline.integration.test.ts": {
          "before": "51d5b2ad27e87925630459605e06a0d7b089fa071c1fba03c425caab92284569",
          "after": "caa237bd22941334c08d8ee1cc3ec77980f821cd8e9380e73b0e3c2d8c0008d0"
        },
        "apps/backend/tests/platform-job-replacement.integration.test.ts": {
          "before": null,
          "after": "ed4fcaaf1a0a6e6c4f6d5f2035a4dd9ed2ec4e9dd74763bdf03cee7387e6f49a"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "264729b4c77575156ffba3c43bebbef44e556aa615178fddf11ff04519490429",
          "after": "e521ff1f35925879056c3ec41274632ab94376d05004c0f386cce939ee0c7bf9"
        },
        "docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md": {
          "before": "a4e8e735d50c2ff714777599f66aadeced9ddf9cb7265ac44f5895545932821a",
          "after": "e3814df43e2307736f848fde2aff543ca088953fa50f9293ffe7b2be27bb7735"
        }
      },
      "diffSha256": "c9fef99a9c690883959dc985adcb78ec9a7b711e5de58e765ee0f4bba7457c55",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "The keycloak-sync-outbox content type is deleted with no transfer or dual dispatch; identity deactivation enqueues an iam keycloak-sync job in the user-first transaction and a queue failure rolls the user write back; reactivation cancels older generations under the user lock; SQLite reserves writes through an empty idambox-job UPDATE and PostgreSQL keeps user-row-first locking; the IAM handler rechecks inactivity, subject and grants generation before remote calls; authentication failures retry with capped backoff and end in persistent dead-letter as the approved record requires; boot starts one generic worker only when a handler is eligible. 128 identity and job tests pass on SQLite and PostgreSQL 16.",
        "diffSha256": "c9fef99a9c690883959dc985adcb78ec9a7b711e5de58e765ee0f4bba7457c55"
      }
    },
    {
      "sequence": 29,
      "plan": "02-13",
      "task": 2,
      "status": "completed",
      "parent": "7149adb3e19b534a8e30780932f7db2607444b28",
      "revision": "80e705f3d55f445ac3f9fe7c7fac4d6d5e9777e4",
      "files": {
        "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": {
          "before": "cfd74d9a046096b7f4755048fa314b599e43f17d4e37dd704fc1f8033214ef71",
          "after": "0c873715c0228107215d1bf649f4a352118b898866d955122c90149239d8949e"
        },
        "apps/backend/tests/helpers/iam-live-scim-gate.ts": {
          "before": "babee48338f4c5a1b941c8497f619489ba0962cb49cd867324841c9b14620f2b",
          "after": "54858807d2421730e02313006c7f9faabc60ad8f64e18750779a6973dd34d9e4"
        },
        "apps/backend/tests/helpers/iam-postgres-gate.ts": {
          "before": "ef5bfe466f7e2dff29e42910c8a9fb8e89ae74d8a5d0625732226e92d3da7be5",
          "after": "7a93946432c6e30171349328523bdafcb866d9a085d15be787e46e5603deb589"
        },
        "apps/backend/tests/helpers/iam-process-runner.ts": {
          "before": "c35563777a842f5c00ea9d3eeafbfa6251b41f5c05e3bdbaa4b68b08f5d8b602",
          "after": "2fbc69483ceac72445d1548b20831745c51fff9fbd7ae6d3e8b71e29945ae2ca"
        },
        "apps/backend/tests/iam-database-invariants.integration.test.ts": {
          "before": "6224782dbbeb516920db54ce345aa1123bf064d87f24da255e2a6d289f05e3cd",
          "after": "17016c8ba3e8fb67f83ec7e3d9768da08c118193406a233a547a74ed35d3eaa8"
        },
        "apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts": {
          "before": "a2e02c52448d5c81587d6f3511fb1898f3aabefb3245615d14020233492f2725",
          "after": "97aaffaf3684118e32d0ad165d7828b61e823f69fad7729d60c8efd893faf3b4"
        },
        "apps/backend/tests/iam-keycloak-sync.integration.test.ts": {
          "before": "8adc1f61e8b828e23c9e3b9861708f88f343aafec8f056fbff876d61d8978de0",
          "after": "e8c430786ff828de2faf19174f9c76fd48459cfa75448e5aa438a9a75714f5ba"
        },
        "apps/backend/tests/iam-ownership.integration.test.ts": {
          "before": "838f5d5d6e267768d78ae07d53acba483e49c48557d592eb7ca0cf0c08e4881c",
          "after": "beb866b826c22dda79b97884ba4eab4649efe4b972e200ed398d509ec733c4fb"
        },
        "apps/backend/tests/iam-schema-contract.unit.test.ts": {
          "before": "578cac93b146cfa4581fd165c23f2637f40053764c09cf743dc8fd1a09a90046",
          "after": "8235099027d0da1352bcfe835e057c65349731cc15e33b718e24baa2abc8d3f7"
        },
        "apps/backend/tests/iam-scim-lifecycle.integration.test.ts": {
          "before": "80aad14f95fabd9263ea99d1390bae49470bddb74906ba7c1ccc1db3e6dc7560",
          "after": "65df8761fbf18be27219d434450bfb0957d484ce114048ce4ec863d5ff4375d2"
        },
        "apps/backend/tests/iam-scim-patch.integration.test.ts": {
          "before": "b060f87ba0eaa9b85018b329d0ff8afd6709085d8befde40cd77c6eefcd79864",
          "after": "84888b14a3ce80af0145ece920da0aba79b8c42fac6b43879cf002aea39a21d2"
        },
        "apps/backend/tests/iam-scim-routes.integration.test.ts": {
          "before": "7c80fa74ec1e30b4f915bf65999196674db2862022bfc6d7b36c4855bbea1ce4",
          "after": "b29d791a434a0f96dd25a1cfd86e4db2b7709220c908f8371eb316b3361bb07d"
        },
        "apps/backend/tests/iam-write-discipline.integration.test.ts": {
          "before": "caa237bd22941334c08d8ee1cc3ec77980f821cd8e9380e73b0e3c2d8c0008d0",
          "after": "e2227cf4ea97da207e67044db7eaee781c31b3147e90b29203660ac02e62c02b"
        },
        "apps/backend/tests/iam-write-discipline.unit.test.ts": {
          "before": "91a549981c835e1ef62973be65741ba9c341d995a9312a888cb5ac096c87cf9a",
          "after": "04f242ec2e2340ce0712c078e81b2b3188c033707412d91113d5233568d083ae"
        },
        "apps/backend/tests/lms-application-slugs.integration.test.ts": {
          "before": "0627f05077af8a0a21808dbd68a9e828fb6262d865ef3d39b55c8df9cce6b893",
          "after": "5ded94f35c89212758fb672b43287c8a9dd8a25ae19084991f8a220e3f9d3739"
        },
        "apps/backend/tests/lms-role-migration.integration.test.ts": {
          "before": "df0b93701bda0eed845a95b67f2b5e32572269440d79a84ae786758ce79f27da",
          "after": "a41ab7fbb8636419f6730077c540e0f02f735793090b89ddf495c6ed8711acb7"
        },
        "apps/backend/tests/platform-job-invariants.integration.test.ts": {
          "before": "a25602977e7711d919650fca74058b441d5dba80ac1e5f0ddad87649cf82574c",
          "after": "39d1b7b3ea4c936c4235296af19ee83272c468fb41484ede21de48464d6b15b8"
        },
        "apps/backend/tests/platform-job-schema.integration.test.ts": {
          "before": "cb052cba06fdc86710673ea708f8690c9e98f05e3952c408b051762daea18f7b",
          "after": "71eddb755b0ee3623d062d2a279e22d1e92e990944a492d26be49a0893a4c96e"
        },
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "4a53641709bf02d8757663337fbd0f4347479b0c060745fa5e125ba419e9e410",
          "after": "b1794afb847cee61f974f6ebf20ee6dfd5f2fd4c459f7890b755067681e01729"
        },
        "docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md": {
          "before": null,
          "after": "011cd088d6b0be09b36d23d2427b5ff85769415e1aa36e10436c64e5f4a98c0f"
        }
      },
      "diffSha256": "454b686963e7ccc491c435a50971e2cc4f565cfd23a544210961cf4af892f949",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Every identity test and helper moves onto idambox-job with no assertion lost (worker unit 12 to 25, role migration 56 to 58); the two 02-10 job tests use non-identity fixture types under amendment 6; the previous-release upgrade proves pending outbox work is not transferred and queued jobs survive the role migration; KEYCLOAK-JOB-TRANSITION.md records the assertion map, an inventory with no executable legacy consumer, the dead-letter behaviour change and the unrun development reset runbook. 411 identity and job tests pass on PostgreSQL 16; role migration also on SQLite.",
        "diffSha256": "454b686963e7ccc491c435a50971e2cc4f565cfd23a544210961cf4af892f949"
      }
    },
    {
      "sequence": 30,
      "plan": "02-14",
      "task": 1,
      "status": "completed",
      "parent": "e1acc96c23522bee1a0b071414020f0e2222540a",
      "revision": "75562ef59a05bd21ef68536f4ce5888a550c140c",
      "files": {
        "apps/backend/src/iam/identity/register-identity-writes.ts": {
          "before": "8647edc80d627d35d0fd070c0f13b6b0c15d62f88487b2f26959adbc018e8bd0",
          "after": "8fe8d717524ccd03876137653e3cc169a5ef70c2bd618743b9205e11f79ab470"
        },
        "apps/backend/tests/iam-keycloak-sync.integration.test.ts": {
          "before": "e8c430786ff828de2faf19174f9c76fd48459cfa75448e5aa438a9a75714f5ba",
          "after": "ce0fc0fc1564d9e317e77a04d98a170dd3446907b0e8b02f07abf7eae20a5c31"
        }
      },
      "diffSha256": "0cfa485b134fb51f8f6b540ad463e70f6c6f208c1c5d580f87eff7fbbac9c876",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "User deletion refuses while any job references the user by userDocumentId or relation, in every status. A Document Service disable commits the user write and one pending iam/keycloak-sync job together; one runner poll disables and ends sessions under the fence and completes. Reactivation cancels pending and claimed work atomically and refuses late completion; subject or grants-generation change cancels stale work with no remote call; IAM revocation stays eligible with LMS and CSRM disabled; provisioning off starts no worker. SQLite 36/0/1 and PostgreSQL 449/449 across the identity and job suites.",
        "diffSha256": "0cfa485b134fb51f8f6b540ad463e70f6c6f208c1c5d580f87eff7fbbac9c876"
      }
    },
    {
      "sequence": 31,
      "plan": "02-14",
      "task": 2,
      "status": "completed",
      "parent": "0dd48fadb3d1aa84e9c39aaff548881ece8dacf0",
      "revision": "2806bc804daca7f0618fa95e0e6c6814dad9ac92",
      "files": {
        "apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts": {
          "before": "97aaffaf3684118e32d0ad165d7828b61e823f69fad7729d60c8efd893faf3b4",
          "after": "46bc26def391dbdec59e4d7e8f8f133d851eba9d47e4924708d24daeb8b0ca0c"
        },
        "apps/backend/tests/platform-keycloak-bootstrap.integration.test.ts": {
          "before": null,
          "after": "58f0a5149a17ad1ba2cf14fb86cd0d567586c9d10c3ed4446cbd396857a3c2ce"
        }
      },
      "diffSha256": "c269c165a0acd8c2822976537327e82cffef2ef6a8aee8682633e9daa0066e48",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-23",
        "decision": "compatible",
        "acceptedBehavior": "Normal and administration boot refuse job and identity invariant violations before seeds or workers; administration boot starts no worker while eligible; an eligible normal boot registers exactly one worker and destroy stops it once; reboot recovers an expired lease, dead-letters an expired final attempt and preserves a live foreign lease. Worker unit tests keep all six scenarios and add stale ownership with no remote call, subjectless completion without a client, capped-jitter retry to dead-letter, provisioning-only eligibility across LMS/CSRM flags, and non-overlapping dispatch with restart. No production change. PostgreSQL 488/488 across identity, job, bootstrap and token CLI suites; SQLite worker 11/11 and bootstrap 6/0/1.",
        "diffSha256": "c269c165a0acd8c2822976537327e82cffef2ef6a8aee8682633e9daa0066e48"
      }
    },
    {
      "sequence": 32,
      "plan": "02-15",
      "task": 1,
      "status": "completed",
      "parent": "0f17d69bac0d1241d1e5699736e5b16ad5ef42fd",
      "revision": "e4222e2a37bd1307cb34cf16583f025d57608b9a",
      "files": {
        "apps/backend/src/platform/mailer/config.ts": {
          "before": null,
          "after": "b6ebf7ee3df2cb1e1d37654f25ac562c332f8380e832ace97e1bd9784e052c92"
        },
        "apps/backend/src/platform/mailer/contracts.ts": {
          "before": null,
          "after": "2cff46e9de4b33ec9d5c3948989a8bb78970c830afe5423cd11ea38d9c86684b"
        },
        "apps/backend/src/platform/mailer/service.ts": {
          "before": null,
          "after": "49cc7baf6bc78a7dbbfd65cd39b32359001ce45c2278f4cbb09fa55d316713ee"
        },
        "apps/backend/tests/platform-mailer.unit.test.ts": {
          "before": null,
          "after": "52af3dfa84a06034efc7ed714020b128abb149ed0710b9d9e295e652230c971a"
        }
      },
      "diffSha256": "2cec78a87aa3af6efe2e623c1b42de08935883bf1da82259f32a76a4d2c2c208",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "One shared mailer validates to, subject, html, text and an optional from, resolves the configured sender and sends through an injected transport. The stub is the default only in development and test and always reports provider stub. Unset production, invalid sender or a missing real key is nonfatal at creation and fails each send with MAIL_NOT_CONFIGURED, never success. Recipient and sender are single mailboxes of at most 320 bytes, the subject at most 998 bytes with no control characters, bodies at most 1 MiB combined; transport results are closed to four error codes and are never retried. 7/7 unit tests.",
        "diffSha256": "2cec78a87aa3af6efe2e623c1b42de08935883bf1da82259f32a76a4d2c2c208"
      }
    },
    {
      "sequence": 33,
      "plan": "02-15",
      "task": 2,
      "status": "completed",
      "parent": "847b0dd3cbcf04439d798a23be0707cbfa467894",
      "revision": "87a19d43885d32dc5d87b723463f6074959d9a9d",
      "files": {
        "apps/backend/.env.example": {
          "before": "912dfc2789cff332cc44a6f15e128c6f1cbd76d7b1ec9f14b562123c248daffa",
          "after": "651f60330feddbe2227ecdeada2d6f672991fe7aed0fc5c57f540bcdb74fbe4c"
        },
        "apps/backend/src/platform/mailer/resend-transport.ts": {
          "before": null,
          "after": "dcf4e82817da39ded204d93024834558a4402db10ef30dae3f519f9c9274111e"
        },
        "apps/backend/tests/platform-mailer-provider.unit.test.ts": {
          "before": null,
          "after": "cf5fd1f4cde7242adfc14e199b1a951f5c74bf920cfed9b195eb06da4f05ea15"
        },
        "docs/migration/lms/PLATFORM-DELIVERY.md": {
          "before": null,
          "after": "1bcaf03e95f4a70784a49940aac7e4f421c283192e9b23de97b324136104e4cd"
        }
      },
      "diffSha256": "b5b2e726a563b416e550fcb0524c192a08d864ba289dba3538c86e75dac34183",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "The Resend-compatible transport serializes only from, to, subject, html and text into one POST through an injected HTTP function with Bearer authorization and redirects refused; there is no default client and no live call. A 10000 ms deadline covers the request and streamed body reads, even when the client ignores abort; at most 64 KiB is read; success needs 2xx JSON with a nonempty id. Every failure maps to the four closed codes with no key, recipient or provider body. No automatic retry. The example environment adds the three mail keys with the provider unset. 17/17 mailer tests.",
        "diffSha256": "b5b2e726a563b416e550fcb0524c192a08d864ba289dba3538c86e75dac34183"
      }
    },
    {
      "sequence": 34,
      "plan": "02-16",
      "task": 1,
      "status": "completed",
      "parent": "d12a91f77a4fd48e24700a96315fe51bb878596d",
      "revision": "5214b8fe618508be3ff676e8815b0ba6505d68fa",
      "files": {
        "apps/backend/src/csrm/files/register-attachment-storage.ts": {
          "before": "8cff44e225574015e1124ad7b0f087ec1eb56b32b7c87ecff5871dfc66b5f923",
          "after": "1001a92af826025da82abbc4ce97f1b21874a5f2db4d6ed95e78ec3e4f2c40c6"
        },
        "apps/backend/src/platform/files/config.ts": {
          "before": null,
          "after": "b98e9ff2b15d7e1a88212494d8a861b7523780cea5258eb36b896638e1a985ac"
        },
        "apps/backend/src/platform/files/register-storage.ts": {
          "before": null,
          "after": "afb315d00cb6347032ef9d3e00024fe19846c750c3e5e338ced4bf4b37037434"
        },
        "apps/backend/tests/platform-storage-config.unit.test.ts": {
          "before": null,
          "after": "beb71f5ea95fb8558e3ee957baed21e327885fcf65c9bf5a8dff831701010201"
        },
        "apps/backend/tests/platform-storage-registration.unit.test.ts": {
          "before": null,
          "after": "2889c7b02dc56a375276f2ddb25aeed63a21b0a2e92f032357516e4b1bb3d5a9"
        }
      },
      "diffSha256": "3bc663fee52c18492f3a00f6f70ce99bdf5a0b4ed235e12aa25e6fa125095b2c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "Shared platform storage config and registration: any of the six removed CSRM_ATTACHMENT_* storage keys, even empty or beside its replacement, refuses before defaults, plugin access or registration, naming only the removed and replacement key. Replacement-only config keeps .tmp/attachments in development, ap-southeast-2 as the S3 default and unavailable storage elsewhere; local roots inside the public folder, nonhttps endpoints and incomplete S3 refuse. Registration unmounts upload content-API routes, installs the private local provider once and fails closed on mutation failure. Review removed a check requiring the aws-s3 provider's isPrivate() true, which is false for the approved ACL-free bucket and would refuse every production S3 boot. 101/101 new tests; five attachment-storage fixtures await Task 2.",
        "diffSha256": "3bc663fee52c18492f3a00f6f70ce99bdf5a0b4ed235e12aa25e6fa125095b2c"
      }
    },
    {
      "sequence": 35,
      "plan": "02-16",
      "task": 2,
      "status": "completed",
      "parent": "41c3fc1c7a5c3027d5aad658464565472aaa88c2",
      "revision": "941e617d171c3d7144e68debc83cd71381e6fc53",
      "files": {
        "apps/backend/.env.example": {
          "before": "651f60330feddbe2227ecdeada2d6f672991fe7aed0fc5c57f540bcdb74fbe4c",
          "after": "57baf1d07af98cdb5ac543e9bf3f8e3645d7dd8006cb4404d79c1e1227a9deb3"
        },
        "apps/backend/config/plugins.ts": {
          "before": "67897d961653fd42f2148388660417093252ae2e82db175579bc9b1d63aaa771",
          "after": "760e9d909d60df76ef5e292af8ee2f7200f680e17908965837bb067f508c5b9a"
        },
        "apps/backend/scripts/lms-benchmark/cli.mjs": {
          "before": "7ce9fdb4d4c371661a4bc7b133dfc5e13b9721ce4f79b711dce66e94a0b32956",
          "after": "eb79aa55d2f110801149d3abb536c7299f24cff71bbc6b98d97a14d57873e1a0"
        },
        "apps/backend/src/csrm/files/attachment-config.ts": {
          "before": "4fc84058fc22b58012e0cb57e49e45aa02aa1a1dafd84742e9a0706ca8e29832",
          "after": "ea087ce11f97a43f4f72e926b030f2158e4dedc61a7f2add0fa56f128856e1f5"
        },
        "apps/backend/src/csrm/files/private-local-provider.ts": {
          "before": "cf18c7b1b76bd5175b363143fb3973c55e8a8d7f55e9811246b39b313510f5d9",
          "after": "808ac5c747cbcd3fa5137b185338fc07fb14e933ddae82fdca114955971c2f7a"
        },
        "apps/backend/src/index.ts": {
          "before": "83543df743b98bcdb2bfb3f74e9c8b658440333a6fa6fff4eb34c4866d907f92",
          "after": "b577570a2710cb7188345f3293bc5512b1bd5c3603cb53e5eef43acc1c86bc07"
        },
        "apps/backend/src/platform/files/private-local-provider.ts": {
          "before": null,
          "after": "3678b830fb571b5b764ecd20b2047c38e3e824cfb9b35dc0e2b84029e2946cc6"
        },
        "apps/backend/tests/attachment-config.unit.test.ts": {
          "before": "6e1f317a9fa259ced4446c89d97b767c41c14c45fdf4859666ab1d9be0a75c1e",
          "after": "e8fd062dcd4538049da748d550b95e4b022e6896b4700e7e3b260c9dc4406580"
        },
        "apps/backend/tests/attachment-storage.unit.test.ts": {
          "before": "d1641fb7dcceadbf8206d23d9f6926f4c23a528670b2d5f63e9ae2f327f4a107",
          "after": "a9b542d43ed870e2496184ee1d867ea24538c279386b1a0187dcf8781eb8eee1"
        },
        "apps/backend/tests/harness-environment.integration.test.ts": {
          "before": "292c6854a3a89b1dfab5c7e6139e85495cd37f187b9aad8913132935d1eb39bd",
          "after": "eabc81d88efb4b9f54a1109e7f456477dbdcae4930c096d40b66dc1d5e956fdf"
        },
        "apps/backend/tests/helpers/iam-live-keycloak-gate.ts": {
          "before": "0c873715c0228107215d1bf649f4a352118b898866d955122c90149239d8949e",
          "after": "4811e36285011ee101279c94af02bb240034fa087693096125632dc33f3740cc"
        },
        "apps/backend/tests/helpers/iam-process-runner.ts": {
          "before": "2fbc69483ceac72445d1548b20831745c51fff9fbd7ae6d3e8b71e29945ae2ca",
          "after": "a89ff29f947388b816b03771bbb01f5580c1b3024bba3db13a305d5dcfff5395"
        },
        "apps/backend/tests/helpers/strapi-http-harness.ts": {
          "before": "705b2e52e7f3d39c6b6688a426a0529ef6b6b87a3ce684f7e7b9bb9f8793cde4",
          "after": "cbb2bed44f72da8159df90c993af49b104559c97512bd9a5f5939d1099a908ce"
        },
        "apps/backend/tests/iam-database-invariants.integration.test.ts": {
          "before": "17016c8ba3e8fb67f83ec7e3d9768da08c118193406a233a547a74ed35d3eaa8",
          "after": "a181178ed54d626dff37ac6db650a19a9855adef2d163476d34ff26b66bd7c1e"
        },
        "apps/backend/tests/iam-identity.integration.test.ts": {
          "before": "7d9f1472afc8e7c75a62a03b8fa535a1af8d00ba4464d4179bd3a3ef04ebdc4f",
          "after": "3b754333d1ef11d8817f3581d18927987a3491fed2f1617a72b5ec8f129e94be"
        },
        "apps/backend/tests/iam-keycloak-sync.integration.test.ts": {
          "before": "ce0fc0fc1564d9e317e77a04d98a170dd3446907b0e8b02f07abf7eae20a5c31",
          "after": "584f03f0b8ee108dabf099d738b438ee2b32fc2791bca89fcaef8764babdefec"
        },
        "apps/backend/tests/iam-ownership.integration.test.ts": {
          "before": "beb866b826c22dda79b97884ba4eab4649efe4b972e200ed398d509ec733c4fb",
          "after": "21ce5f9961fa6f6810b3ed0e0be417345b2a89c9b4af9093abc9517e06c4aa6f"
        },
        "apps/backend/tests/iam-scim-auth.integration.test.ts": {
          "before": "2d049fc14521f123299b576d48d6cd44e49f2dcef25ff4b055545831bb94a84a",
          "after": "42e3543310b6908c46c69c406a502530c172c203493f32a6b7a494fb7be92bb7"
        },
        "apps/backend/tests/iam-scim-patch.integration.test.ts": {
          "before": "84888b14a3ce80af0145ece920da0aba79b8c42fac6b43879cf002aea39a21d2",
          "after": "3349a161c3ecaec0539f8583e7277da4d7945461af80c4a41c442802f0d34afd"
        },
        "apps/backend/tests/iam-scim-query.integration.test.ts": {
          "before": "3695e3859921a7d5ef4e1d42f931d23c43a4b8f614b44dacd58f4e4aeb8751ad",
          "after": "de307190af154a0a559fd970f47850fee4ffb481784cabff0ab9471ea3435562"
        },
        "apps/backend/tests/iam-scim-token.integration.test.ts": {
          "before": "4a8b2f113e585958b585b9395074f9094bb154691b395199fac2d3e4f4848236",
          "after": "066a01d8ab25d666039efa01916a5555244ab13ae107a677b24565944e554a66"
        },
        "apps/backend/tests/iam-service-isolation.integration.test.ts": {
          "before": "5bd8eac271f880ff9481a50f739c11e9a87e68f5727c26953965ccf65bd9ab79",
          "after": "2c2aeb7cfa0aa5cecc9f65dc67b2bb7c2775e4a6095aa191ab2fe5f9f8b4ddd6"
        },
        "apps/backend/tests/iam-source-registration.integration.test.ts": {
          "before": "619575683960c3c8f3bcf3a258e44e8591e41269e6dee1e69796210fb7b5a27a",
          "after": "d2b5a4cadae67de2360bfd45bd95977066e3a02cb43d0320f38abd204033a334"
        },
        "apps/backend/tests/iam-write-discipline.integration.test.ts": {
          "before": "e2227cf4ea97da207e67044db7eaee781c31b3147e90b29203660ac02e62c02b",
          "after": "d37606fc46bab3d3179e8418ec8e71498fea3ea90213f233bf72b05b1bfc6277"
        },
        "apps/backend/tests/lms-benchmark.unit.test.ts": {
          "before": "59997ed619f427e86f47b6731da59a375b041b74bdaa7ca591724cea4744b522",
          "after": "e51fd57c3f45acf64cfd278ab008240e9df0e2fb6dc952798a4a55248597391b"
        },
        "apps/csrm/playwright.config.ts": {
          "before": "4c26cef523704853122303ad3df5737a08ec736a6fb7008244e66479952ab749",
          "after": "1feda922ae7384e68dd6ad2f55625be18356d4bd4a949bb6dc1257d7a71a5c2b"
        }
      },
      "diffSha256": "cced4e99607daafea165c28dcbb59d63c7a01db91484ced5fd8161a18c6a8b45",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "Boot installs the shared private storage exactly once after CSRM attachment and scanner validation, before identity and grant registration; plugins.ts takes the S3 block from the shared config. The generic private local provider moves to platform/files with a CSRM re-export; existing csrm_ keys stay valid (a subset of the plugin key pattern), with the same URL prefix, modes and no-overwrite writes. Every tracked use of the six storage settings in the listed files now names IDAMBOX_PRIVATE_*, assertions unchanged in meaning; the five Task 1 attachment-storage fixtures are corrected. Scanner, ClamAV and CSRM_ENVIRONMENT settings unchanged; tracked Keycloak flags stay false. 205/205 unit tests, 1 Windows skip.",
        "diffSha256": "cced4e99607daafea165c28dcbb59d63c7a01db91484ced5fd8161a18c6a8b45"
      }
    },
    {
      "sequence": 36,
      "plan": "02-17",
      "task": 1,
      "status": "completed",
      "parent": "011e42d6e31842602205f1a1a450e908b9811054",
      "revision": "138323a83b7979d221592036627b1ef4d94b346d",
      "files": {
        "apps/backend/src/csrm/files/storage-port.ts": {
          "before": "b906cc7800eec33b96f0c6b85bf7cb43a191a872958e6b2d1086f0d0ce117a79",
          "after": "b94ba241154ef7c43e63158424ee83fe3a8e0194292a54c1bfa6a4f172ce5784"
        },
        "apps/backend/src/platform/files/namespace.ts": {
          "before": null,
          "after": "ac39327b7b285f9ac6e9c7753e2a1fdb159620b24e642a8fa8447af43aaccd21"
        },
        "apps/backend/src/platform/files/storage-port.ts": {
          "before": null,
          "after": "80241b287f3e66acd3ee85ba265371d09f38743ac2db01b605b96174a13e23fb"
        },
        "apps/backend/tests/platform-storage-isolation.integration.test.ts": {
          "before": null,
          "after": "734860e43f9e56e78adddf3020c9f4d23df3e6ab8ea9a2de875041c75e2eac95"
        },
        "apps/backend/tests/platform-storage.unit.test.ts": {
          "before": null,
          "after": "4ef3bc522a5d5767edd5c53cdf857c3aec6aabc666a889950c1bde778fd44ffc"
        }
      },
      "diffSha256": "2760fabcf37923bad8dca328220412f937081acecde14a3bcfe6ad14dfd640a9",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "The shared storage port captures a validated application from trusted server code; new keys are <application>/<32 hex> locally and <application>/files/<32 hex> on S3. Only canonical unencoded keys inside the expected namespace are accepted, so a foreign, legacy, traversal or encoded key and any ownership metadata on put are refused before the transport is reached; new consumers get closed PrivateStorageError codes. CSRM runs in compatibility mode with unchanged csrm_ keys, flat local layout, csrm/attachments S3 root, error vocabulary and missing-remove refusal. Unit 11/11; CSRM attachment-storage 18/18; isolation integration 1/1 on real Strapi; request-attachments integration 49/49.",
        "diffSha256": "2760fabcf37923bad8dca328220412f937081acecde14a3bcfe6ad14dfd640a9"
      }
    },
    {
      "sequence": 37,
      "plan": "02-17",
      "task": 2,
      "status": "completed",
      "parent": "f76d25d54b9ed4453d5b07011d6100c5dea5976e",
      "revision": "59e9d18c59a2d40ffb38a18cb896d0939a347e64",
      "files": {
        "apps/backend/src/csrm/files/send-stored-file.ts": {
          "before": "06ae8b2f1d8fa8b9598325d02ee1231c3cddab5fc58ccdde5340d4d2cd94620f",
          "after": "928d2851b1f77d39add45cac0ddbfc72ed2e52b8525e7a716489983a30c3a3ea"
        },
        "apps/backend/src/platform/files/send-stored-file.ts": {
          "before": null,
          "after": "29d9e893d518f0ec588e5be908d0cc5bc65069b61cdb385c9a57d78303ad32a4"
        },
        "apps/backend/tests/platform-storage-delivery.integration.test.ts": {
          "before": null,
          "after": "76cc0d285873f873735ec9359569fcbb1b9acec89aec5567ea112c81e05a2632"
        },
        "apps/backend/tests/platform-storage-provider.unit.test.ts": {
          "before": null,
          "after": "d0560bd842c5006715253d023e93e0aa7f9ec75c7a3991c7ddf63c49a4778f75"
        },
        "docs/migration/lms/PLATFORM-DELIVERY.md": {
          "before": "1bcaf03e95f4a70784a49940aac7e4f421c283192e9b23de97b324136104e4cd",
          "after": "aabec7d8a1616d48f0e62ec95987c7c7c18531054bbd5fd26edbefa0f8639aba"
        }
      },
      "diffSha256": "40469e4c0030194fe8584e720c2a8868b2ce20488745f9b3dfb49fb57d0c3f6e",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "Digest verification, Content-Disposition encoding and the four hardening headers move unchanged to platform/files/send-stored-file.ts; CSRM re-exports them and keeps authorization, record scope, scan and quarantine refusals and error mapping. createSignedPrivateReader, for non-CSRM namespaces, requests a 60 s signed URL, accepts only HTTPS with X-Amz-Signature, refuses redirects and bounds the read to 60000 ms and 26214400 bytes, with closed errors and no default HTTP client. Review narrowed the delivery test's provider trap to byte-moving methods, since Strapi reads the provider to sign populated media. Provider unit 7/7; delivery integration 2/2; request-attachments 49/49; quarantine 10/10.",
        "diffSha256": "40469e4c0030194fe8584e720c2a8868b2ce20488745f9b3dfb49fb57d0c3f6e"
      }
    },
    {
      "sequence": 38,
      "plan": "02-18",
      "task": 1,
      "status": "completed",
      "parent": "6f69e76056d4524c02152258ecdfc985833f22f1",
      "revision": "04bf4f71385859b8f2fabda85cf7daad8ee1957f",
      "files": {
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md": {
          "before": null,
          "after": "bb6d43e9c23ebdc50d2c4966459fef436a0ac8fe9dc164ab9f04c70a93c9bab2"
        },
        "scripts/lms/verify-phase2-evidence.mjs": {
          "before": null,
          "after": "213cca15a2dff043ab955de51f639b685db8e90c5cabeb274361311c3d186997"
        },
        "scripts/lms/verify-phase2-evidence.test.mjs": {
          "before": null,
          "after": "ad8222ebce6e929b87ca0b079273abf8ed67e8f2a7fe675c879cd79ba3c48d00"
        }
      },
      "diffSha256": "95a01802019509e487728e0cd1de7ed4d204703eb13b02c716f0fcf9829b1361",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "A read-only, fail-closed verifier pins 46 committed evidence sources and maps PKG-01..08 and P2-01..25 to recorded commits, commands and counts; --all exits nonzero while any item is pending or failed and prints only ids and reasons. 02-EVIDENCE.md records the table honestly: 14 pending (package builds, PostgreSQL provenance, development reset, human review confirmation, contrast decision, README amendment, reused per-plan gates, ADRs) and P2-12 failed (zero-tolerance visual comparison, operator-accepted). No ADR or requirement status changed. 13/13 tests.",
        "diffSha256": "95a01802019509e487728e0cd1de7ed4d204703eb13b02c716f0fcf9829b1361"
      }
    },
    {
      "sequence": 39,
      "plan": "02-18",
      "task": 1,
      "status": "completed",
      "parent": "3968dfb78f555a4cb43fad2884bc0d441a476b38",
      "revision": "66a3c2a88337b67144be7c3d264a2d16e1b5b55d",
      "files": {
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md": {
          "before": "bb6d43e9c23ebdc50d2c4966459fef436a0ac8fe9dc164ab9f04c70a93c9bab2",
          "after": "1b1c58542332f90e33884eac63a23f7bc1935251a0d9201dbd05cf1824fa78ed"
        }
      },
      "diffSha256": "7d7abb550989ac2b38ea2fd9062336015492e7ec8f5d2077a4baf609d80daae4",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-25",
        "decision": "compatible",
        "acceptedBehavior": "Adds the orchestrator's runs at 3968dfb7 to the Phase 2 evidence: every package build, typecheck, lint and test script passes (design-tokens 7/7, eslint-config 64/64, strapi-client 36/36, web-auth 104/104), and the nine PostgreSQL-variant backend files ran on disposable PostgreSQL 16.13 with one-time credentials and exact commands, 326/326 with none skipped. The original 02-10..14 records are left as they were; the model paragraph describes the append-only manifest pin.",
        "diffSha256": "7d7abb550989ac2b38ea2fd9062336015492e7ec8f5d2077a4baf609d80daae4"
      }
    },
    {
      "sequence": 40,
      "plan": "02-18",
      "task": 1,
      "status": "completed",
      "parent": "9f8d214b0b32df030c342bad6268e1eb5a8acfac",
      "revision": "fabe2eddf17f2ee4c46a783fcc86b10c92a191c4",
      "files": {
        "scripts/lms/verify-phase2-evidence.mjs": {
          "before": "213cca15a2dff043ab955de51f639b685db8e90c5cabeb274361311c3d186997",
          "after": "25704ef52dd013d113aecc63a3b04bab0d45ace79900c89f07fef2c39109e578"
        }
      },
      "diffSha256": "35a3f4a3ecee6f92fa358b68ad81630f8c21fa15c99d69f42eb574a6933c6315",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-25",
        "decision": "compatible",
        "acceptedBehavior": "The evidence audit pins the batch manifest append-only: its first 39 observations must match a pinned digest and every non-progress field must match exactly, so recording later observations no longer invalidates the snapshot while rewriting one still fails. The model is re-pinned at 9f8d214b with 47 sources; PACKAGE-BUILDS, RUNTIME-PROVENANCE, PKG-01 and P2-16 become RECORDED from the orchestrator runs, P2-19 and P2-23 keep only their decision items, and P2-12 stays FAILED. 13/13 tests.",
        "diffSha256": "35a3f4a3ecee6f92fa358b68ad81630f8c21fa15c99d69f42eb574a6933c6315"
      }
    },
    {
      "sequence": 41,
      "plan": "02-18",
      "task": 1,
      "status": "completed",
      "parent": "f48ffcad90c5853d91a843cecb632463a3f65bd8",
      "revision": "b1f85755032b43c93808dfed2f9cc9f4afc44688",
      "files": {
        "apps/backend/README.md": {
          "before": "5df8741020239eed2b695238c61387a86b45050640f8855d15145bcaed1ccd4b",
          "after": "b4ea6cd9e67293f239fff3d7e964716a491ca5e47ce1e3302506bdd678cb2bd4"
        }
      },
      "diffSha256": "17ba248af93192a739205a46add9d60b1f48092443c9bca4eda3fb8bdd665030",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-25",
        "decision": "compatible",
        "acceptedBehavior": "Under amendment 8, apps/backend/README.md names the six storage settings IDAMBOX_PRIVATE_STORAGE, _LOCAL_DIR, _S3_BUCKET, _S3_REGION, _S3_KMS_KEY_ID and _S3_ENDPOINT, matching the 02-16 rename and the boot refusal of the removed names. It is the same 16-line change as the reverted 41c3fc1c. CSRM_ATTACHMENT_SCANNER and the ClamAV settings are unchanged. Documentation only.",
        "diffSha256": "17ba248af93192a739205a46add9d60b1f48092443c9bca4eda3fb8bdd665030"
      }
    },
    {
      "sequence": 42,
      "plan": "02-18",
      "task": 1,
      "status": "completed",
      "parent": "e29a06cf51b184546ba0669fc242e6155ba50e54",
      "revision": "32dc380d61580c38b448f851c234f0357ec42b76",
      "files": {
        "scripts/lms/verify-phase2-evidence.mjs": {
          "before": "25704ef52dd013d113aecc63a3b04bab0d45ace79900c89f07fef2c39109e578",
          "after": "5754191d140c1b0d234ae056657a440df408eb26fb50ceacef59efd024bb0c0a"
        },
        "scripts/lms/verify-phase2-evidence.test.mjs": {
          "before": "ad8222ebce6e929b87ca0b079273abf8ed67e8f2a7fe675c879cd79ba3c48d00",
          "after": "3e41d374d425aa1b5a3d6f67bcac805c591e9cdd3847b48b9fbe68b3900bde29"
        }
      },
      "diffSha256": "e3c43bd1ac131a28d9402db60f88869aee557f59a492fd693f9bc83a8816da66",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-25",
        "decision": "compatible",
        "acceptedBehavior": "The evidence audit gains an ACCEPTED status for operator-accepted exceptions: printed with operator and date, never RECORDED, not blocking, and FAILED when the operator or date is missing or a session placeholder. The model is re-pinned at e29a06cf (45 sources, 41 observations): P2-18 and PKG-06 recorded from the development reset, P2-03 and P2-19 from the operator's review confirmation, P2-21 and PKG-08 from the README rename, P2-25 ready; P2-12, P2-14, PKG-04 and P2-23 accepted by vanbui on 2026-10-25. STATE, REQUIREMENTS and the two ADRs are no longer pinned, since Task 2 and the close-out write them. 14/14 tests.",
        "diffSha256": "e3c43bd1ac131a28d9402db60f88869aee557f59a492fd693f9bc83a8816da66"
      }
    },
    {
      "sequence": 43,
      "plan": "02-18",
      "task": 2,
      "status": "completed",
      "parent": "9e071d65661b154c09f331d16e854f8972466ead",
      "revision": "0ee5a2897a87da210f274b8d3a647c27b5c892f0",
      "files": {
        "docs/adr/0008-platform-job-runner-instead-of-pg-boss.md": {
          "before": "fc695df983b6edfe1563f859abed8313bcd3802c1501dfcc71a56200506294e3",
          "after": "3e9bc1e9bffa53ca6db6a42634050741a1ea454e18889c4d9cfbd33f4cfa7940"
        },
        "docs/adr/0009-swappable-design-tokens.md": {
          "before": "88cd8ab1fbe8e65ec4fe300b6e6561a653e1b614260b3c630d1dabb909d652ab",
          "after": "c87aa7e6090caedd8a0ece4d8667933e158d84ef358605ce460feef5f07d85c6"
        }
      },
      "diffSha256": "7bc940df18ca0b29838f50c86ae6aeac09f4fd16e534ce59909c543fb96f7809",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-25",
        "decision": "compatible",
        "acceptedBehavior": "After verify-phase2-evidence --all reported no blocking item, ADR 0008 and ADR 0009 are marked Accepted (2026-10-25, operator vanbui). Their acceptance sections cite what was implemented, the 02-17 standing gate at 0d0e2989, the current-tree PostgreSQL 326/326 at 3968dfb7, the development reset and the review confirmation. They also record the accepted limits and exceptions: one job per poll, editable private fields in admin, the 10-attempt Keycloak dead-letter, reused per-plan gates, the visual evidence accepted as final and the five EdBright contrast pairs deferred to Phase 5 criterion 6. Remaining consumers: writing-feedback in Phase 7, the apps/lms codemod and theme switch in Phase 5.",
        "diffSha256": "7bc940df18ca0b29838f50c86ae6aeac09f4fd16e534ce59909c543fb96f7809"
      }
    }
  ],
  "integrations": [
    {
      "afterSequence": 31,
      "revision": "b94c2162c6d6644351aa24398e07d0fae6feeb73",
      "firstParent": "8a49cc575bc1e73e6ff9b9382390caeefb529075",
      "source": "6f7d806fcd61356d4e2d0f675f42645c3cb3e1af",
      "diffSha256": "57d47008c877e0c75fb1933deafffca3759eb3f8a7cf1787d029c43ea7aa69b5",
      "files": {
        "apps/backend/src/api/csrm-assessment-request/services/request-assignment.ts": {
          "before": "711c7b609a8a3b3592d10c099917870d06c916a45d4a46961495962b4811f51c",
          "after": "9155ab4be656b3a72b6b62662b00c30f03e271db2f6aff9ddf0bb68131d08328"
        },
        "apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts": {
          "before": "7a73501b206a1487b05c412f5d3c59162c45f2a8c502ab17aebe188156e2819b",
          "after": "ace23bef0227785ff29a733fdddf243012a6c640b2a03cff937b17827c7f30bf"
        },
        "apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts": {
          "before": "06fe46a9a82ac54c0af4e4beafc90d4d5b525f111b0f2b13ecd77e688992ac4e",
          "after": "1a9d697539582d503ebe9a5017cadef1bc8420cb2fa69e68ca1344a54f394a26"
        },
        "apps/backend/src/api/csrm-notification/content-types/csrm-notification/schema.json": {
          "before": null,
          "after": "0836b341602a1d1671c559d8848c89ba129804c33dbedabf98c95a7f54168bfb"
        },
        "apps/backend/src/api/csrm-notification/controllers/notifications.ts": {
          "before": null,
          "after": "4feb715bdb4d3087039617893e059b1afa6db2496eb94141c84c1fcc21bf7072"
        },
        "apps/backend/src/api/csrm-notification/notification-facts.ts": {
          "before": null,
          "after": "3ce1ddca2ddcc21d60a911a75163da0a1420b8dcc5b6b47834e62e38c4a16344"
        },
        "apps/backend/src/api/csrm-notification/notification-kinds.ts": {
          "before": null,
          "after": "b9e491b5cd68658102cd85818d98da8a52b187c5c0b580c0e73fd41f5aad58a4"
        },
        "apps/backend/src/api/csrm-notification/operations.ts": {
          "before": null,
          "after": "4903af39bcd2399f18f2d5e660664be256d03666f08752e96f5199bf1c8f3e52"
        },
        "apps/backend/src/api/csrm-notification/routes/notifications.ts": {
          "before": null,
          "after": "aa2cdeee9d3d3bb3ad7778924bdb6ffaadf339c7d7702cda6be9a96c1a311e51"
        },
        "apps/backend/src/api/csrm-notification/services/notification-projection.ts": {
          "before": null,
          "after": "8e1a8854b1d5a301d909e10521296eb4cb643e768626dba950541a6c1a71963b"
        },
        "apps/backend/src/api/csrm-notification/services/notification-repository.ts": {
          "before": null,
          "after": "d468dfc4ba587c2301d3f9515d67d07023ea0d0b4ee666d1d7cde5416d816922"
        },
        "apps/backend/src/api/csrm-notification/services/notification-service.ts": {
          "before": null,
          "after": "763df474d6b878b6bb5f131168e62af1b1e94d136c242462fd58c215192e3b20"
        },
        "apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts": {
          "before": "535e59578746690817d013ede05acd3a8e644a09f2e87ba507995aa5ec075039",
          "after": "247829503f8d26e8aeea6e401190e077f2f10cf6bd5033b2e8438cf7255cda61"
        },
        "apps/backend/src/api/csrm-questionnaire/services/questionnaire-workflow.ts": {
          "before": "6278212c9da81f5e26991d92fb94c5d6680dfde0a14c93c6f15c2292af15d4f9",
          "after": "5eb54b218a7094bf120f737721615bbaf1c967dd0c1c5bf249c0761b0bdd3f35"
        },
        "apps/backend/src/api/csrm-request-note/services/request-notes.ts": {
          "before": "45cdc380ea4aaed62f281baff677d4359d15a19580fdd051ce5d23dff45aa059",
          "after": "696f17c297652341ae42fb989dabf75e6917900847d00fb0c3a0295ab23f0a29"
        },
        "apps/backend/tests/helpers/strapi-http-harness.ts": {
          "before": "6cabc293b8feb7fcde6f0a148829357de74a6353af593d7db3399b828a0e7d25",
          "after": "705b2e52e7f3d39c6b6688a426a0529ef6b6b87a3ce684f7e7b9bb9f8793cde4"
        },
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "35cb873406fdbe120b484c99c112c4edb7e892ed9b042458b229ba2db0b45f06",
          "after": "cfc282bcb4f1fb41f3ad073df2a3dbc94f1ac39ffd6a14be3d6b375999fdb5c6"
        },
        "docs/references/idambox-csrm-role-function-api-catalogue.json": {
          "before": "9ae4a4f5f611a3efa79ad43acb6e93eec7889f133461a74765c55a9a61f017c1",
          "after": "a07b350508c5f1a48309880c86a9e4148d1a9907e19e1379f5bb6e4f71d31333"
        },
        "docs/references/served-operations.json": {
          "before": "b68885bfb2eb5f3450e21e4f0e11b6152f5f5449c1e81305c09d589d18608f8d",
          "after": "f9261b025b9cd9185eea35c4b6fb9111b2821d8e30e6f09f87bdf7cd5e7cde74"
        },
        "docs/references/specification.json": {
          "before": "2afa9b8de775fce8349999c1cc927ec1e57be4cf57c23d245ca353ccc963c4e2",
          "after": "655e9b638f6a8d7b9a5a7a5f67468009f8e08f3846f7f39f6165aff2376a0cf5"
        }
      },
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-10-24",
        "decision": "compatible",
        "acceptedBehavior": "Merge of main brings CSRM Phase 19.1 notifications: the csrm-notification type, routes and services, notification hooks in four CSRM workflows, three catalogued operations and test-harness helpers. Every LMS Phase 2 change on these files is preserved (the merged files equal main, which already holds the lms branch); only additions, no Phase 2 contract altered. The merged routes break the approved single-bearer rule and are corrected below.",
        "diffSha256": "57d47008c877e0c75fb1933deafffca3759eb3f8a7cf1787d029c43ea7aa69b5"
      },
      "corrections": [
        {
          "parent": "be6351d1225ad88b089bd17fd810d53385dec3a2",
          "revision": "815f88522fd8fd109121b52f89d0471325aed70f",
          "diffSha256": "a29e293b88ec1342f72333ca89d1a56cc20932be0a3a8c95788fe88903a9fb40",
          "files": {
            "apps/backend/src/api/csrm-notification/routes/notifications.ts": {
              "before": "aa2cdeee9d3d3bb3ad7778924bdb6ffaadf339c7d7702cda6be9a96c1a311e51",
              "after": "11817b94597587a3f7aa05195d6f8efa5b9d82176202678c57dc6695641fe70b"
            },
            "apps/backend/tests/lms-role-migration.integration.test.ts": {
              "before": "a41ab7fbb8636419f6730077c540e0f02f735793090b89ddf495c6ed8711acb7",
              "after": "a4bf5d383805c87c85fd8743abbbf17435e1c6a359b64067115ebc5192b2bbdc"
            },
            "apps/backend/tests/lms-transport-identity.unit.test.ts": {
              "before": "bd4903b64ef084bfc8b086af7f2c3497432eb6ee4ef565cd5e16ccd86dc6052f",
              "after": "019c545bc0d72e71106024fc08c0b7f9a249a569339d072212d93270a506e1ca"
            },
            "apps/backend/types/generated/contentTypes.d.ts": {
              "before": "e521ff1f35925879056c3ec41274632ab94376d05004c0f386cce939ee0c7bf9",
              "after": "2e723ea2680d028837117fe9af1ededc9f4801d68a8a6c4608711a5baa0b7306"
            },
            "docs/references/served-operations.json": {
              "before": "f9261b025b9cd9185eea35c4b6fb9111b2821d8e30e6f09f87bdf7cd5e7cde74",
              "after": "df76bcffd0fc66d585e345bdab29d1f319c68c7df274f2cab82c56e5f1a726be"
            },
            "docs/references/specification.json": {
              "before": "655e9b638f6a8d7b9a5a7a5f67468009f8e08f3846f7f39f6165aff2376a0cf5",
              "after": "7bd3d7bf8913048fa3e48a473a8b983d0501facbb421a5129718faf93625ef23"
            }
          },
          "contractReview": {
            "operator": "lms orchestrator session",
            "date": "2026-10-24",
            "decision": "compatible",
            "acceptedBehavior": "Applies the approved keycloak-transition rule to the merged notification routes: they select idambox-keycloak, the specification gives the three operations the user bearer, and the inventory lists 132 human routes, none on content-api-token. The role upgrade test keeps every previous grant and member and admits only Functions created by this release seed; the generated content types add the notification type. No policy, grant or schema change.",
            "diffSha256": "a29e293b88ec1342f72333ca89d1a56cc20932be0a3a8c95788fe88903a9fb40"
          }
        }
      ]
    }
  ]
}
```
