# Phase 4 LMS endpoints: whole-batch approval manifest

**Status: AMENDMENT 14 APPROVED 2026-11-09 by operator vanbui (whole amended batch, reviewed revision `b43572d1`).** Amendment 13 was APPROVED 2026-11-09 by operator vanbui at reviewed revision `5ac9df14`; observation 45 ran under it. Amendment 14 (record lms-endpoint-verification, section "Amendment 14") returns the whole amended batch to review. Amendment 12 was APPROVED 2026-11-08 by operator vanbui at reviewed revision `06ea49e1`; observation 44 ran under it. Amendment 13 (record lms-endpoint-verification, section "Amendment 13") returns the whole amended batch to review. Amendment 11 was APPROVED 2026-11-08 by operator vanbui at reviewed revision `a2c6e909`; observations 42-43 ran under it. Amendment 12 (record lms-endpoint-verification, section "Amendment 12") returns the whole amended batch to review. Amendment 10 was APPROVED 2026-11-08 by operator vanbui at reviewed revision `9d9e966e`; observation 41 ran under it. Amendment 11 (record lms-endpoint-verification, section "Amendment 11") returns the whole amended batch to review. Amendment 9 was APPROVED 2026-11-08 by operator vanbui at reviewed revision `83ed9cc2`; observations 38-40 ran under it. Amendment 10 (record lms-endpoint-verification, section "Amendment 10") returns the whole amended batch to review. Amendment 8 was APPROVED 2026-11-08 by operator vanbui at reviewed revision `3da8f705`; observations 32-37 ran under it. Amendment 9 (record lms-endpoint-verification, section "Amendment 9") returns the whole amended batch to review. Amendment 7 was APPROVED 2026-11-07 by operator vanbui at reviewed revision `83872ec8`; observations 27-31 ran under it. Amendment 8 (record lms-endpoint-verification, section "Amendment 8") returns the whole amended batch to review. Amendment 6 was APPROVED 2026-11-07 by operator vanbui at reviewed revision `3fb20b6d`; observations 17-26 ran under it. Amendment 7 (record lms-endpoint-verification, section "Amendment 7") returns the whole amended batch to review. Amendment 5 was APPROVED 2026-11-07 by operator vanbui at reviewed revision `6905780f`; observations 15-16 ran under it. Amendment 6 (record lms-endpoint-verification, section "Amendment 6") returns the whole amended batch to review. Amendment 4 was APPROVED 2026-11-07 by operator vanbui at reviewed revision `1d8d5d83`; observation 14 is unchanged by it and no observation ran after it. Amendment 5 (record lms-endpoint-verification, section "Amendment 5") returns the whole amended batch to review. Amendment 3 was APPROVED 2026-11-07 by operator vanbui at reviewed revision `907a4a4a`; observations 13-14 ran under it. Amendment 4 (record lms-endpoint-verification, section "Amendment 4") returns the whole amended batch to review. Amendment 2 was APPROVED 2026-11-06 by operator vanbui at reviewed revision `b1bc289a`; observations 8-12 ran under it. Amendment 3 (record lms-endpoint-verification, section "Amendment 3") returns the whole amended batch to review. Amendment 1 was APPROVED 2026-11-06 by operator vanbui at reviewed revision `4c689f45`; observations 1-7 ran under it. Amendment 2 (record lms-endpoint-verification, section "Amendment 2") returns the whole amended batch to review. The first whole batch was APPROVED 2026-11-06 by operator vanbui at reviewed revision `9251e37a`; 04-02 tasks 1-3 ran under it (progress observations 1-3, chained from `progressBase`). Amendment 1 (record lms-endpoint-verification, section "Amendment 1") returns the whole amended batch to review. Affected workstreams: csrm, lms, iam. Prepared for 04-01 Tasks1/2; Task3 is the blocking operator checkpoint. No approval is requested or recorded by preparation. Passing controls, historical acceptance, elapsed time and context/planning supply no decision.

The initially observed working tree was clean at baselineHead 326e5b72cf3a7da20ee23c56c89bc7f83a775c94 (tree a4b0228236c67c082c4fe64bfef25e2b69810b91). The orchestrator supplied this baseline for preparation; no fetch, merge or remote-freshness claim occurs here. Any further shared-backend reconciliation belongs to the orchestrator and must return to review before material changes. reviewedRevision stays PENDING_REVIEW_COMMIT. The orchestrator commits the complete proposals/controls for review; the actual reviewed commit, operator identity, calendar date and whole-batch APPROVE or HOLD must come from attributable operator action. Later plans require both approved and implementation preflight.

## Decisions flagged for explicit operator attention

1. Correct only the stale LMS access key GET:/api/v1/current_user/effective_access -> GET:/api/v1/me/access; retain current-user/get-access, application=lms/client binding and platform route. No legacy alias.
2. Add five FunctionAPIs: function.classes.classes.api.03/.04 (module list/detail), function.classes.materials.api.04/.05 (recording/homework-video), function.practice.practice.api.04 (materialize). Total43 grants,42 protected LMS operations,3 public,1 admin,1 existing platform row:47. Roles2/Functions15 unchanged.
3. Trusted release/reset/approval transitions use private target/actor/transaction/field/revision-bound authority. Ordinary document/database/bulk/admin bypasses stay closed. Human publish alone releases reviewed writing; reset fences stale jobs; approval is separately authorized.
4. Add private lms-public-rate-limit-bucket infrastructure UID api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket: four exact fields, physical unique bucketKey, no CRUD/grants, maximum24h expired retention, shared database limits and HMAC keys, no raw IP/contact. Exclude infrastructure from business JDL;30 historical domain types plus1 infrastructure.
5. Add private lms-question-attempt.requestKey string/max255/non-null, cross-engine uniqueness and one exact JDL line; server hash of owner/requestId, deterministic legacy backfill, lifetime tied to attempt. Identical retries apply mastery once; altered replay conflicts.
6. Freeze ordered test/question/option/passage/duration definitions after first attempt using shared parent locks, including bulk/component/inverse paths; no snapshot schema. Server clocks govern deadlines; no retakes.
7. Register POST /lms/enrolments/{enrolmentId}/approve directly as type-admin with prefix /lms and action uid lms.enrolment.approve -> admin::lms.enrolment.approve. Require admin session, hasPermissions and matching auth scope; no Student/Tutor approval grant. Create-only identity intent never adopts by public email; remote-success/local-failure requires restricted reconciliation and operator recovery.
8. Read PHASES.md Phase4 as requiring publish and approval backend services here; Phase7/8 later interfaces do not defer them or alter accepted identity/human-release decisions.
9. Amend existing boot/model/reference/scope tests only in exact owning tasks:43 grants, exact custom routes/policies, exact requestKey JDL composition,31 UID/schema allowlist. Preserve accepted Phase3 record/control bytes and unrelated checks.
10. Public form retains supported private lead fields only,16KiB pre-parser cap, identical accepted/duplicate acknowledgment; no public identity/profile/provider write. Limiter thresholds60/min IP reads,5/15min IP forms,3/hour normalized contact; exact trusted-peer one-hop forwarding only.
11. Feedback request/latest remain scope-checked unavailable/no-job contracts until later eligible worker delivery. CSRM generated shared types gain additive declarations with specification; other CSRM behavior/grants remain compatible.
12. **Amendment 1:** 04-02 gains Task 4 (shared contract tests grade the pending and served Phase 4 delta from the approved ledger; served-operations inventory regenerated), and every route-serving plan regenerates `docs/references/served-operations.json` in its last task. Tests and inventory only; CSRM assertions, counts and digests unchanged.
13. **Amendment 2:** 04-03 gains Task 4: the served-operations inventory keeps LMS routes in their own `lms` section (served and pending, graded as before), so the CSRM authorization matrix and every other consumer of `served`/`specOnly` see their pre-Phase-4 set unchanged. LMS matrix completeness waits for 04-16.
14. **Amendment 3:** 04-05 gains Task 3: the Phase 3 video-type guard in `lms-domain-content.integration.test.ts` admits exactly the reviewed `controllers/playback.ts` and `routes/playback.ts` in `lms-class-recording`; `lms-homework-video` stays schema-only. One test file.
15. **Amendment 4:** 04-06 gains Task 3: the `own-in-progress-attempt` and `practice-attempt-create` scope rules read the approved request fields (`answers[].questionId`; `questionSetId`, `itemId`, `questionId`), as 04-06 Task 1 did for `submission-create` (`homeworkId`), and `lms-record-scope.unit.test.ts` sends those fields with every refusal case kept. Two files.
16. **Amendment 5:** four route-adding tasks gain the ledger router or controller their routes need: 04-06 Task 2 the submission router and controller, 04-07 Task 2 the Tutor writing router, 04-09 Task 2 the attempts router, 04-10 Task 1 the attempts controller. Task file lists only; each path is already covered for its plan.
17. **Amendment 6:** 04-06 gains Task 4: the Phase 3 record-scope integration test sends `answers[].questionId` in its two attempt-save calls, matching amendment 4. One test file.
18. **Amendment 7:** 04-10 gains Task 3: the grading package declares its own build tooling (`@idambox/typescript-config`, `@types/node`, `typescript` dev dependencies; tsconfig extends the shared config by package name, no path into `apps/backend`), so it passes the workspace boundary check. Three files: the package's `package.json` and `tsconfig.json`, and `pnpm-lock.yaml`.
19. **Amendment 8:** 04-11 gains Task 4: the Phase 3 model unit stubs in `lms-domain-content`, `lms-domain-online-test` and `lms-domain-writing` gain the `hook` member that the approved retry-key beforeSync registration calls, and `lms-domain-invariants.integration.test.ts` names the approved seventeenth index `lms_question_attempts_request_key_uq`. Four test files; every existing assertion kept.
20. **Amendment 9:** 04-13 gains Task 4: `lms-domain-invariants.integration.test.ts` names the approved eighteenth index `lms_public_rate_limit_buckets_bucket_key_uq`. One test file; every existing assertion kept.
21. **Amendment 10:** 04-14 gains Task 3: the public body middleware `lms-public-body.ts` strips the raw request text that the shared parser attaches to a malformed-JSON error, so submitted personal data never reaches the error log; the enrolment test restores its malformed-JSON row; and `lms-learner-profile/routes/progress.ts` writes its three routes literally so the shared contract check passes again. Three files; every existing assertion kept.
22. **Amendment 11:** 04-15 Task 1 declares the approval action with pluginName `admin` (the installed framework derives `admin::lms.enrolment.approve` only that way) from the register lifecycle, so the admin boot cleanup keeps stored grants; its handler is the named `directApprovalHandler` behind the LMS app gate; the two boot unit test fakes gain stubs; and the shared contract check reads an admin route with its router prefix and a named handler. Four extra files; no ledger, spec or catalogue change.
23. **Amendment 12:** served projections match the approved response schemas: `projection.ts` omits empty (null) values and serves stored rubrics as the parsed criterion list; the ledger, specification and shared schemas gain the optional Tutor safe-person `students` (class) and `student` (Tutor submission view) that the Phase 3 projection table already serves; CSRM generated types gain the two optional declarations; two existing tests follow. 04-16 Task 1 gains six files; no operation, grant, scope or schema count changes.
24. **Amendment 13:** the nested `submissions` items of the three Student homework responses become `anyOf` the draft and released submission shapes, as rows 17 and 18 already are, so a released own submission keeps its approved release projection; specification, shared schemas and CSRM generated types follow. 04-16 Task 2 gains three files; no production code, operation, grant, scope or schema count changes.
25. **Amendment 14:** the shared endpoint runtime's close waits, bounded at 10 s, until its database pool is idle before destroying a boot, so Strapi's post-commit document-event lookups settle and the mandatory PostgreSQL endpoint proof completes. 04-17 Task 1 gains one test helper; no test expectation, production code, operation, grant, scope or schema changes.

## Seven exact-byte records

| Record | SHA-256 |
|---|---|
| [lms-endpoint-contract.md](lms-endpoint-contract.md) | `e380cf51b099aaceeb4c4413cd89665ec036391709e7116cec983134e6d9f81b` |
| [lms-endpoint-scope-media.md](lms-endpoint-scope-media.md) | `c9bb9821449189d7d8943bd56a289be3075ea4162aaf8ab18d9072eee5f44a00` |
| [lms-writing-transitions.md](lms-writing-transitions.md) | `977a25ecbd24f72ee6117da8cf56f25c05345ade5c24fb1d2117afcdd07095d5` |
| [lms-attempt-grading.md](lms-attempt-grading.md) | `658a92b8f4b5c10ae79da3a12cd7fabacc40c2c198e58baaa9c5986f67b189c3` |
| [lms-practice-progress-api.md](lms-practice-progress-api.md) | `af0dbbe66860b975e756e65a2ef272bf37aada1c29fc12faf37dc6c2744c50aa` |
| [lms-public-enrolment-api.md](lms-public-enrolment-api.md) | `de3e499ff4b71ef0e3c6daa89fa7d6d0b4f151ea9b5a0b4eb0538be91e63c11a` |
| [lms-endpoint-verification.md](lms-endpoint-verification.md) | `65a2393f3f896426e5bacf1455a262b0165f6b2b0e8466443e44c2ef2d0afbb7` |

## Coverage and verification protocol

The JSON block binds exact records, both controls,16 implementation plans, every files_modified path, baseline file digests/nulls, all47 operations,38 physical source handlers and their read-only inspected hashes, and93 named schema definitions. operationCoverageDigest is SHA-256 of recursively key-sorted JSON with array order retained. The same complete JSON is in lms-endpoint-contract.md; disagreement or deletion fails. Source hashes are inspection evidence: verification never opens or writes a source checkout.

--pending verifies all bindings, clean baseline snapshot, absence of progress/approval and drift; grants nothing. --approved requires the whole attributed decision, real reviewed revision in ancestry and immutable manifest/record/control binding. It verifies approval only; --implementation 04-NN additionally verifies serial task-scoped progress and the restored implementation tree. Both commands are mandatory before every later task.

Progress follows the Phase3 sequence/plan/task/status/parent/revision/files before-after/diffSha256/compatible contractReview protocol. Only the final observation may be in-progress. Later-plan progress cannot authorize an earlier preflight. No-change files cannot change even through an integration. Shared integrations require exact merge-parent/source bytes, explicit compatible review and renewed immutable-manifest review; the verifier performs no integration itself.

Only this manifest and exact per-plan summary files are bookkeeping exceptions. Summaries record actual results and limits, never contract deltas. STATE/ROADMAP/configuration are not preparation outputs. Every material record/control/plan/operation/path/schema amendment returns to whole-batch review. Unlisted contract-surface drift, escaping/symbolic file inputs, missing records and partial approval fail closed.

Full backend baseline: NOT RUN here by explicit execution scope; orchestrator owns it. Control tests and pending verification establish review integrity, never HTTP/storage/identity correctness. Full backend and final04-17 CSRM/performance/PostgreSQL gates remain outstanding. No approval-dependent proof is claimed. Task3 stays pending;04-02..04-17 remain blocked.

## Operator decision

First batch: APPROVED 2026-11-06 by operator vanbui at reviewed revision `9251e37af8e41c926475a7d6aeba7b82adc6885c` (flagged decisions 1-11). Amendment 1: APPROVED 2026-11-06 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `4c689f459897da032c7500b1a6aaac64df0bef03`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 1") and recorded there at the operator's instruction. Observations 1-7 ran under it and chain from progressBase. Amendment 2: APPROVED 2026-11-06 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `b1bc289a50453583d74bf3870a3b1211a6ff9633`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 2") and recorded there at the operator's instruction. Observations 8-12 ran under it and chain from progressBase. Amendment 3: APPROVED 2026-11-07 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `907a4a4a65a3d4d94dc47639699d0cd0b91d241e`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 3") and recorded there at the operator's instruction. Observations 13-14 ran under it and chain from progressBase. Amendment 4: APPROVED 2026-11-07 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `1d8d5d831c00c6d9dbc78687684c127ee5c081b6`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 4") and recorded there at the operator's instruction. Amendment 5: APPROVED 2026-11-07 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `6905780f7c2b87e197760fccddda595352ce23c5`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 5") and recorded there at the operator's instruction. Observations 15-16 ran under it and chain from progressBase. Amendment 6: APPROVED 2026-11-07 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `3fb20b6d79dc637679e29f671cddf2fa5330cfa4`, with all seven record digests confirmed. The decision was given in the orchestrating session ("I approve", in answer to the amendment 6 approval question) and recorded there at the operator's instruction. Observations 17-26 ran under it and chain from progressBase. Amendment 7: APPROVED 2026-11-07 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `83872ec8fd1d9153298084fdf7dd0a3d33b39e5f`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 7") and recorded there at the operator's instruction. Observations 27-31 ran under it. Amendment 8: APPROVED 2026-11-08 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `3da8f705d7e081b891e0a54bf631d5e7c990912b`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 8") and recorded there at the operator's instruction. Observations 32-37 ran under it. Amendment 9: APPROVED 2026-11-08 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `83ed9cc20a3b56c601b71bc4c68dcfd83f52e36a`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 9") and recorded there at the operator's instruction. Observations 38-40 ran under it. Amendment 10: APPROVED 2026-11-08 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `9d9e966e1c242064cf8ca143f18c17a8f49fd3c5`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 10") and recorded there at the operator's instruction. Observation 41 ran under it. Amendment 11: APPROVED 2026-11-08 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `a2c6e909854ee9278c9ebb7bc58296b316e80bad`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 11") and recorded there at the operator's instruction. Observations 42-43 ran under it. Amendment 12: APPROVED 2026-11-08 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `06ea49e19a082c118fe5169d0754533304d9e7af`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 12") and recorded there at the operator's instruction. Observation 44 ran under it. Amendment 13: APPROVED 2026-11-09 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `5ac9df14763f8c194f1339eccb1a0e6a77f6db63`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 13") and recorded there at the operator's instruction. Observation 45 ran under it. Amendment 14: APPROVED 2026-11-09 by operator vanbui, the whole amended batch exactly as recorded at reviewed revision `b43572d113209c0898edbfcd21c1515740be4990`, with all seven record digests confirmed. The decision was given in the orchestrating session ("Approve amendment 14") and recorded there at the operator's instruction.

```json
{
  "version": 1,
  "batch": "lms-phase4-04-01",
  "baselineHead": "326e5b72cf3a7da20ee23c56c89bc7f83a775c94",
  "baselineTree": "a4b0228236c67c082c4fe64bfef25e2b69810b91",
  "initialWorkingTree": {},
  "reviewedRevision": "b43572d113209c0898edbfcd21c1515740be4990",
  "records": {
    "docs/contract-gaps/lms-endpoint-contract.md": "0303f2860ec8f1b34a46d43905c69b78a77b530145692c7c5ea7411ea54a5c51",
    "docs/contract-gaps/lms-endpoint-scope-media.md": "c9bb9821449189d7d8943bd56a289be3075ea4162aaf8ab18d9072eee5f44a00",
    "docs/contract-gaps/lms-writing-transitions.md": "b2ea36f59727c4f336de39dda6116e80744297e7d714bb63b3a9d76713de1dd5",
    "docs/contract-gaps/lms-attempt-grading.md": "cdaa95bd0fd400a4880df13cd4f26a5dd5d879cc3e21a8e1db751503fb577bcf",
    "docs/contract-gaps/lms-practice-progress-api.md": "af0dbbe66860b975e756e65a2ef272bf37aada1c29fc12faf37dc6c2744c50aa",
    "docs/contract-gaps/lms-public-enrolment-api.md": "de3e499ff4b71ef0e3c6daa89fa7d6d0b4f151ea9b5a0b4eb0538be91e63c11a",
    "docs/contract-gaps/lms-endpoint-verification.md": "0b5959c22ce67f931ae9efb9e628df4b967a7c6524b7ed80ec36fbe6c2d88e9f"
  },
  "controlDigests": {
    "scripts/lms/verify-phase4-contract-batch.mjs": "88f98d1e92c4e0c250f436dd0e97bb96b59abc735cb9d8f832040b461ccfdf7d",
    "scripts/lms/verify-phase4-contract-batch.test.mjs": "55a46697b96f67b91523d2684c2c38b65e9b99dbe12a98e90aaa2bcf92061c7f"
  },
  "planDigests": {
    "04-02": "d2a272ee55e8799fa6aa86180f3e269d69acc3130ff564e0707195ab2c586619",
    "04-03": "e8a9eba2f1b446a92a569d51afe8f481d203b8cca657fe2893fc9729067a8272",
    "04-04": "05ad2dc8382c9a89b9a6dd87aeb17e3497b4ee4f3a801c38e2017ad30a12fe7c",
    "04-05": "5f240c4aaa90e32a533b9e1578b50300f892377961a89b9f7cd8a03a7a9b0ba9",
    "04-06": "4eda8042a481754ac7b371506f677f450f1edd0c3ded8e3dae192061f06aeb67",
    "04-07": "b7b4161f3c5f7b4a193852abd63fed8a9ec773ab27ee40b7c7d5d3716f7c5e0b",
    "04-08": "27e7d194b4fe8d0250a50af1272a2dcaa6e3cb0b073eb005992525e20d690d6b",
    "04-09": "de107eebe270d4bf02efe20383189b0d9b21d812e0dc1fa93b33020be1e82ba5",
    "04-10": "e1ace6cefda5fd23bb12f80224983de53f72620d75bc918221bb27b6a4fb2f03",
    "04-11": "b6b19873ab14865f41a6e2419d2f77dd9408856424d82b40a990fcf0cb7d049d",
    "04-12": "db951708c97ba29b4d03bd52ee71840cbe12a245cba5733c6127ef323258f9fe",
    "04-13": "8c460fd7d84a83383d0d8014b5634e1f6201244189b4dcf9d806e60111fb7d62",
    "04-14": "bd7d0ee6aa1b30facebd749ba3def7f3c4cba4c54e90d57ceaad9d31bf9de767",
    "04-15": "794f1704414fac9808278e7dd1bb0bc2fbcbb4cb518d8591cb44abe712a38b95",
    "04-16": "bf1bc5521ba672a52a898f24fe6bf36837473b14edafa96d0415aec8bad3fc0a",
    "04-17": "22a5a413f8de8347e53f103e4bb438451f63480ffc12e1d197d22702e26b50ac"
  },
  "coverage": {
    "04-02": {
      "docs/references/specification.json": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/csrm/src/lib/api/generated/schema.d.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "scripts/lms/check-phase4-contract.mjs": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "scripts/lms/check-phase4-contract.test.mjs": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/lms/http/schemas.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/bootstrap/seed-lms-data.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/lms/scope/operations.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/tests/lms-domain-seeds.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/tests/lms-record-scope.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/tests/lms-domain-boot.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/lms/scope/filters.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/src/policies/lms-record-scope.ts": [
        "docs/contract-gaps/lms-endpoint-contract.md"
      ],
      "apps/backend/tests/served-operations.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/contract-catalogue.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-transport-contract.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-03": {
      "apps/backend/src/api/lms-class/routes/academic.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-class/controllers/academic.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/http/academic.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/helpers/lms-endpoint-runtime.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-endpoints-academic.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/filters.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/membership.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-domain-model.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-domain-boot.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-domain-reference.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/served-operations.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-04": {
      "apps/backend/src/api/lms-announcement/routes/announcements.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-announcement/controllers/announcements.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/http/announcements.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-endpoints-content.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-material/routes/materials.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-material/controllers/materials.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/http/materials.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-05": {
      "apps/backend/src/api/lms-material/routes/private-files.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-material/controllers/private-files.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/media/file-owners.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/tests/lms-endpoints-media.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-class-recording/routes/playback.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/api/lms-class-recording/controllers/playback.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/media/video-provider.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "apps/backend/src/lms/media/playback.ts": [
        "docs/contract-gaps/lms-endpoint-scope-media.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-content.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-06": {
      "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/writing/student.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-writing-transitions.md",
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/api/lms-writing-homework/routes/homework.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/api/lms-writing-homework/controllers/homework.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/writing/reads.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-record-scope.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-record-scope.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-07": {
      "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/writing/transitions.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/model/writing.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/writing/feedback-jobs.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-writing-transitions.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-08": {
      "packages/online-test-grading/package.json": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "packages/online-test-grading/tsconfig.json": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "packages/online-test-grading/src/index.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "packages/online-test-grading/src/grading.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "packages/online-test-grading/src/grading.test.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/model/online-test.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/model/attempt.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/tests/lms-endpoints-attempt-freeze.integration.test.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/attempts/definition-lock.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ]
    },
    "04-09": {
      "apps/backend/src/api/lms-online-test/routes/attempts.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/api/lms-online-test/controllers/attempts.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/attempts/start-save.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-10": {
      "apps/backend/src/lms/attempts/submit-result.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/api/lms-online-test/routes/attempts.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/package.json": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "pnpm-lock.yaml": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "apps/backend/src/api/lms-online-test/controllers/attempts.ts": [
        "docs/contract-gaps/lms-attempt-grading.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "packages/online-test-grading/package.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "packages/online-test-grading/tsconfig.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-11": {
      "apps/backend/src/api/lms-question-set/routes/practice.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/api/lms-question-set/controllers/practice.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/practice/operations.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/tests/lms-endpoints-practice.integration.test.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/model/practice.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "docs/references/idambox-datamodel.jdl": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/tests/lms-domain-model.unit.test.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-content.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-online-test.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-writing.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-12": {
      "apps/backend/src/api/lms-learner-profile/routes/progress.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/api/lms-learner-profile/controllers/progress.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/progress/aggregates.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/tests/lms-endpoints-progress.integration.test.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/bootstrap/ensure-lms-indexes.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/api/lms-online-test/routes/attempts.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/api/lms-online-test/controllers/attempts.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "apps/backend/src/lms/scope/filters.ts": [
        "docs/contract-gaps/lms-practice-progress-api.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-13": {
      "apps/backend/src/api/lms-public-rate-limit-bucket/content-types/lms-public-rate-limit-bucket/schema.json": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/public/limiter.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/api/lms-campus/routes/public-selection.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/api/lms-campus/controllers/public-selection.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/tests/lms-endpoints-public.integration.test.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/middlewares/lms-public-body.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/config/middlewares.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/model/uids.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/tests/lms-domain-model.unit.test.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-14": {
      "apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/enrolment/pending.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/http/schemas.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/src/middlewares/lms-public-body.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/src/api/lms-learner-profile/routes/progress.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-15": {
      "apps/backend/src/lms/enrolment/admin-routes.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/enrolment/approve.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/lms/model/people.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/tests/lms-endpoints-approval.integration.test.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/keycloak/provision-idambox-user.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "apps/backend/src/iam/identity/write-context.ts": [
        "docs/contract-gaps/lms-public-enrolment-api.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/ai-run-boot.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/keycloak-provisioning.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "scripts/lms/check-phase4-contract.mjs": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "scripts/lms/check-phase4-contract.test.mjs": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-16": {
      "apps/backend/tests/lms-authorization-matrix.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/helpers/lms-endpoint-runtime.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "docs/references/served-operations.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "scripts/lms/check-phase4-contract.mjs": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-endpoints-contract.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-endpoints-concurrency.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "scripts/lms/check-phase4-contract.test.mjs": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "docs/references/specification.json": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/src/lms/http/schemas.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/csrm/src/lib/api/generated/schema.d.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-release-projection.unit.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    },
    "04-17": {
      ".planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ],
      "apps/backend/tests/helpers/lms-endpoint-runtime.ts": [
        "docs/contract-gaps/lms-endpoint-verification.md"
      ]
    }
  },
  "baselineFiles": {
    "apps/backend/tests/ai-run-boot.unit.test.ts": "c4ac7b0f7f98a415f210fd35b661d297cc7bd4b05c246d123f960dac0bf7b770",
    "apps/backend/tests/keycloak-provisioning.unit.test.ts": "61ed5a0bbf31326f62a9122f13990e5e89832528419df796e05992d585751023",
    ".planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md": null,
    "apps/backend/config/middlewares.ts": "ee846022f9c3dc4295920de1c99865ff06180ccc8d642d8667b2f64f4f74df2f",
    "apps/backend/package.json": "de4787fa0f017c4a352020b17bf9b7d0910933c76d749cb952a273d002051f2b",
    "apps/backend/src/api/application/content-types/application/schema.json": "30c3fd19c05aa98be80c344811702bac714e55517d947ec45e28ae81106a372b",
    "apps/backend/src/api/csrm-current-user/routes/access.ts": "c433732341f51680a7d97a7c0a5f7de9748f2bb012bcc443b5278a56e74ee659",
    "apps/backend/src/api/function-api/content-types/function-api/schema.json": "323192a456e231f9b3a3946add9b623b15d328285ee75802b9f520146029c64e",
    "apps/backend/src/api/function/content-types/function/schema.json": "3db72a2692724ee164934a1acbe27c32b2d6d0742c72edf652aa29f4d0eda6c2",
    "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": "a9b7ee5a5112ac1c5f0f6a88b0db3aff2573dba350fe2267f370e58252b1dc7d",
    "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json": "d7cc35d41272b1a6f70b4dd4dc3ab386db9c0e839992f751d2797e03c3b336d3",
    "apps/backend/src/api/lms-announcement/controllers/announcements.ts": null,
    "apps/backend/src/api/lms-announcement/routes/announcements.ts": null,
    "apps/backend/src/api/lms-campus/controllers/public-selection.ts": null,
    "apps/backend/src/api/lms-campus/routes/public-selection.ts": null,
    "apps/backend/src/api/lms-class-recording/controllers/playback.ts": null,
    "apps/backend/src/api/lms-class-recording/routes/playback.ts": null,
    "apps/backend/src/api/lms-class/controllers/academic.ts": null,
    "apps/backend/src/api/lms-class/routes/academic.ts": null,
    "apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts": null,
    "apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts": null,
    "apps/backend/src/api/lms-learner-profile/controllers/progress.ts": null,
    "apps/backend/src/api/lms-learner-profile/routes/progress.ts": null,
    "apps/backend/src/api/lms-material/controllers/materials.ts": null,
    "apps/backend/src/api/lms-material/controllers/private-files.ts": null,
    "apps/backend/src/api/lms-material/routes/materials.ts": null,
    "apps/backend/src/api/lms-material/routes/private-files.ts": null,
    "apps/backend/src/api/lms-online-test/controllers/attempts.ts": null,
    "apps/backend/src/api/lms-online-test/routes/attempts.ts": null,
    "apps/backend/src/api/lms-public-rate-limit-bucket/content-types/lms-public-rate-limit-bucket/schema.json": null,
    "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": "36fad215ce87e2499d9a079504caf30df7eb6450a655757cc447474ada9c5549",
    "apps/backend/src/api/lms-question-set/controllers/practice.ts": null,
    "apps/backend/src/api/lms-question-set/routes/practice.ts": null,
    "apps/backend/src/api/lms-writing-homework/controllers/homework.ts": null,
    "apps/backend/src/api/lms-writing-homework/routes/homework.ts": null,
    "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts": null,
    "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts": null,
    "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts": null,
    "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts": null,
    "apps/backend/src/api/role/content-types/role/schema.json": "94541d7d3a15a88afa90cbcb3d3fde7b6e203427795a7a7baeaecebfd3587f33",
    "apps/backend/src/bootstrap/ensure-lms-indexes.ts": "561c82e9d800bfad5f460a13bcb8b7d330508ce2316ba04c3c029450ffc48fb2",
    "apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json": "a07b350508c5f1a48309880c86a9e4148d1a9907e19e1379f5bb6e4f71d31333",
    "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": "b45e111882a977e2a2ef075ea85301ad7457a8b7a787e95d36c57df546475889",
    "apps/backend/src/bootstrap/seed-lms-data.ts": "4922be8f5d2452e3018413da59247e13178f76066653e1f7834c3a548cba0300",
    "apps/backend/src/iam/identity/write-context.ts": "c6af40aaa564ef698a36993e6b1e0883584fde59baea0514a7c01b5c1fa04de8",
    "apps/backend/src/index.ts": "c3921d10b6d575cbb1a5a883f48558dcc7148a9135f09f6d71156e97ad1748cf",
    "apps/backend/src/keycloak/provision-idambox-user.ts": "d739576134de7b2da909c871901ffdd4cd284ae8a021734689e29ba4305d4a4a",
    "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": "e6a96b84dee758ce10082cafa168ba2fb00103232ac6c3ff6fd9cf117b72fb1e",
    "apps/backend/src/lms/attempts/definition-lock.ts": null,
    "apps/backend/src/lms/attempts/start-save.ts": null,
    "apps/backend/src/lms/attempts/submit-result.ts": null,
    "apps/backend/src/lms/enrolment/admin-routes.ts": null,
    "apps/backend/src/lms/enrolment/approve.ts": null,
    "apps/backend/src/lms/enrolment/pending.ts": null,
    "apps/backend/src/lms/http/academic.ts": null,
    "apps/backend/src/lms/http/announcements.ts": null,
    "apps/backend/src/lms/http/materials.ts": null,
    "apps/backend/src/lms/http/schemas.ts": null,
    "apps/backend/src/lms/media/file-owners.ts": null,
    "apps/backend/src/lms/media/playback.ts": null,
    "apps/backend/src/lms/media/video-provider.ts": null,
    "apps/backend/src/lms/model/attempt.ts": "074a99c1cd8b2f0b7b4c8dd8e5f1a3934a414c079ca5f150c958be6633c13228",
    "apps/backend/src/lms/model/database-invariants.ts": "f87a4a245f97c961a3c18fff763f18946d033a3e4d4fa87ec29e0610f5c520ce",
    "apps/backend/src/lms/model/online-test.ts": "7c5165f464b759dc0953858cbd4ff6f262c47db96fd535da4a37394e73a14a33",
    "apps/backend/src/lms/model/people.ts": "a46b6ced2f3a908776e86ed6f65630d595eba2552a1c944de3fd1237071e38e2",
    "apps/backend/src/lms/model/practice.ts": "6ad76f834d60d34741f3ffc40a35432ab6c43f7e8549309c38f25b2f5d7c16cf",
    "apps/backend/src/lms/model/uids.ts": "75482ee784311183b7eb5038c7c3c227822e51735f5e6470e06e19d60e4b1236",
    "apps/backend/src/lms/model/writing.ts": "3c001950f124aa23b7d132a7c7aafb693315ab180b7c79bc7d7dbff8a491d385",
    "apps/backend/src/lms/practice/operations.ts": null,
    "apps/backend/src/lms/progress/aggregates.ts": null,
    "apps/backend/src/lms/public/limiter.ts": null,
    "apps/backend/src/lms/register.ts": "31f29085f33db244ce1ac5228f4dc602e7a49a22b7adff110b101a18e01a45bc",
    "apps/backend/src/lms/scope/filters.ts": "338488ec1392e17bbeecc063c0927c60a30a6af690ff3172996c581f5789f53d",
    "apps/backend/src/lms/scope/membership.ts": "0cd883eade251ac89cd2f09b1cf85975d0e69e92d65cc21b8c57dc08e1924a70",
    "apps/backend/src/lms/scope/operations.ts": "fa08cabe0cc92dd502379843d1aee9b6f2b01df4490e3cd85529c2c8f9437210",
    "apps/backend/src/lms/scope/predicates.ts": "c478f344d29920619173ef84d36030f825de5291acf8cd8cfbc40e30b8fb3dd9",
    "apps/backend/src/lms/scope/projection.ts": "f0532dad5ca0ed7ca58e3399f12dd11afaa0d43884e0470bccdad4d6b93b0888",
    "apps/backend/src/lms/writing/feedback-jobs.ts": null,
    "apps/backend/src/lms/writing/reads.ts": null,
    "apps/backend/src/lms/writing/student.ts": null,
    "apps/backend/src/lms/writing/transitions.ts": null,
    "apps/backend/src/middlewares/lms-public-body.ts": null,
    "apps/backend/src/policies/lms-record-scope.ts": "9df2b245cfd212b3bf585498b117ed92d93f026b8972c5ceb89692928190f3e3",
    "apps/backend/tests/helpers/lms-endpoint-runtime.ts": null,
    "apps/backend/tests/lms-authorization-matrix.integration.test.ts": null,
    "apps/backend/tests/lms-domain-boot.integration.test.ts": "a5b5ac6517ab941ce8da07408e62a67a08f24a7e4dc83cc1fde65ab5523dbe5e",
    "apps/backend/tests/lms-domain-model.unit.test.ts": "165f8207412f5701d235a5c50fa53906cb8eb83f4dab0f7e5174409ed78e027c",
    "apps/backend/tests/lms-domain-reference.integration.test.ts": "a67e1c662662d167d8bba657cc89e3bd750134b07c8acf513e0f9e39d5145b93",
    "apps/backend/tests/lms-domain-seeds.integration.test.ts": "dffaad5e7ccbccefb2da247b96f7ec822a19ee34f417516a02e419ad7ed35c55",
    "apps/backend/tests/lms-endpoints-academic.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-approval.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-attempt-freeze.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-concurrency.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-content.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-contract.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-media.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-practice.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-progress.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-public.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": null,
    "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts": null,
    "apps/backend/tests/lms-record-scope.integration.test.ts": "cea705aa829e113bdca995fe2003765e7cd19f0dd2eba5562d6e29c15e5cc5c1",
    "apps/backend/tests/lms-record-scope.unit.test.ts": "858cd2009511b908ab17816affa6d5318dc0b42161befb67ea1436456e718012",
    "apps/csrm/src/lib/api/generated/schema.d.ts": "cfc282bcb4f1fb41f3ad073df2a3dbc94f1ac39ffd6a14be3d6b375999fdb5c6",
    "docs/contract-gaps/lms-domain-academic-content.md": "704e56c65e45be7a6b971ad9d92c15c14f06becf0702d0162952cc205bffd4bd",
    "docs/contract-gaps/lms-domain-invariants-indexes.md": "a206247fcbabd95e8121f68cbb86995f3355e53878c6a756afb887406e773ef1",
    "docs/contract-gaps/lms-domain-jdl.md": "aca7e10943edde4d61a190f76b0402ca697d59e36078122344b3a0c8eb904588",
    "docs/contract-gaps/lms-domain-model-approval.md": "bdd7fc990ca4e3d83e1f25eb412d3de6def5fae06c49cc3cca5c579403b3982d",
    "docs/contract-gaps/lms-domain-practice-people-audit.md": "309ecaabf59f0d13682d2ddd68dfd9b3c7ba7c3ec1c0e0279ebeb15e7a921279",
    "docs/contract-gaps/lms-domain-record-scope.md": "0f27bc03a364d47669255cdfc67c87effe00b683192afaadec7c85cc8d41e799",
    "docs/contract-gaps/lms-domain-seeds-people.md": "311c67ff5ac3da2f045e3031df1f3a4787f9f73e949e67d56987f28f79c6fc6a",
    "docs/contract-gaps/lms-domain-writing-tests.md": "acfa9d2a528cd54509121bc9fddccff11f935b9bde03b361eee14c2a1ca4471c",
    "docs/references/idambox-csrm-role-function-api-catalogue.json": "a07b350508c5f1a48309880c86a9e4148d1a9907e19e1379f5bb6e4f71d31333",
    "docs/references/idambox-datamodel.jdl": "4d2632896cd75ce6bb31fd719146cfee2436908c931b6339e14c838bbfad2f51",
    "docs/references/served-operations.json": "df76bcffd0fc66d585e345bdab29d1f319c68c7df274f2cab82c56e5f1a726be",
    "docs/references/specification.json": "7bd3d7bf8913048fa3e48a473a8b983d0501facbb421a5129718faf93625ef23",
    "packages/online-test-grading/package.json": null,
    "packages/online-test-grading/src/grading.test.ts": null,
    "packages/online-test-grading/src/grading.ts": null,
    "packages/online-test-grading/src/index.ts": null,
    "packages/online-test-grading/tsconfig.json": null,
    "pnpm-lock.yaml": "d906b3895afc81cf3e67d03417a8d5666d58e16d61ab2bbd85a4e67b803b1985",
    "scripts/lms/check-phase4-contract.mjs": null,
    "scripts/lms/check-phase4-contract.test.mjs": null,
    "scripts/lms/verify-phase3-contract-batch.mjs": "1c5e0c9b845597be9647c47525423e3b3fa8524629c5feb395da66145dc736bc",
    "scripts/lms/verify-phase3-contract-batch.test.mjs": "15ece08b0156d80848e819b26b4a6ceeb1f0d1f3b506f7a2e969b15b8e1c2b50",
    "apps/backend/tests/served-operations.integration.test.ts": "b1794afb847cee61f974f6ebf20ee6dfd5f2fd4c459f7890b755067681e01729",
    "apps/backend/tests/contract-catalogue.integration.test.ts": "dae95a8dcb15ceeae115c93f162aaf907656bd2cf1dedf7d4784f3ee86fa38e1",
    "apps/backend/tests/lms-transport-contract.unit.test.ts": "29e0ead7ebf8eb79570db025af9539caaa5936714ea649388f7093f2833b8a48",
    "apps/backend/tests/lms-domain-content.integration.test.ts": "2ebb419edf376acd1bd643a32caf44cfe42f1d543c4e55fc12266b1052cefd4d",
    "apps/backend/tests/lms-domain-content.unit.test.ts": "3d1bcfa6b11c502774db0dc9f371cf07a5a43cf665446728f1e5ebf0d498fb63",
    "apps/backend/tests/lms-domain-online-test.unit.test.ts": "6a1de844d9d5ca6fcec1e0fadf30174e9c79578e9fb1cb1d154ef689e95c837c",
    "apps/backend/tests/lms-domain-writing.unit.test.ts": "38a7b3fa858e9045e42aaa5f5ddc00d219a3be16ffca51d01a78e7e1eb29f42b",
    "apps/backend/tests/lms-domain-invariants.integration.test.ts": "db65ce72d1bc7ef8e12fa701d32b6b13185980b71ab2c0edb51c517ed0075a1f",
    "apps/backend/tests/lms-release-projection.unit.test.ts": "e964f083838b28fa552bd8f0b05fc1ffb097f42bd7b7bd2f64d256e63f1f7fda"
  },
  "operationCoverage": {
    "operations": [
      {
        "row": "01",
        "sourceDisposition": "`me`, `strapi/lmsuser/me`",
        "method": "GET",
        "path": "/api/v1/me/access",
        "specPath": "/v1/me/access",
        "operationId": "current-user/get-access",
        "functionId": "function.dashboard.dashboard",
        "functionAPI": "function.dashboard.dashboard.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "access",
          "kind": "self",
          "student": "self",
          "tutor": "self"
        },
        "scopeRequirement": "Existing requested-application admission and access response",
        "projection": "existing platform access",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "application": {
              "const": "lms"
            }
          }
        },
        "response": {
          "existingRef": "#/paths/~1v1~1me~1access/get/responses",
          "projection": "existing platform access"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-02",
        "routeFiles": [
          "apps/backend/src/api/csrm-current-user/routes/access.ts"
        ],
        "httpTests": [
          "scripts/lms/check-phase4-contract.test.mjs",
          "apps/backend/tests/lms-domain-seeds.integration.test.ts",
          "apps/backend/tests/lms-record-scope.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Correct stale catalogue/registry key; prove no legacy alias and no platform route change",
        "servedStatus": "existing",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/csrm-current-user/controllers/access.ts",
        "handler": "api::csrm-current-user.access.get"
      },
      {
        "row": "02",
        "sourceDisposition": "`strapi/lmsuser/me`",
        "method": "GET",
        "path": "/api/v1/lms/me/profile",
        "specPath": "/v1/lms/me/profile",
        "operationId": "lms/get-profile",
        "functionId": "function.profile.profile",
        "functionAPI": "function.profile.profile.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "learner-profile",
          "kind": "self",
          "student": "self",
          "tutor": "self"
        },
        "scopeRequirement": "Own profile; no writable identity fields",
        "projection": "learner-profile",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetProfileResponse",
          "projection": "learner-profile",
          "fields": [
            "documentId",
            "contactPhone",
            "guardianName",
            "guardianEmail",
            "guardianPhone",
            "gender",
            "dateOfBirth",
            "homeAddress",
            "daySchool",
            "daySchoolLevel",
            "points",
            "enrolmentSource",
            "campus"
          ],
          "branchRules": "Own profile; no writable identity fields"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Own/missing/foreign profile",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.getProfile"
      },
      {
        "row": "03",
        "sourceDisposition": "Profile update service",
        "method": "PUT",
        "path": "/api/v1/lms/me/profile",
        "specPath": "/v1/lms/me/profile",
        "operationId": "lms/update-profile",
        "functionId": "function.profile.profile",
        "functionAPI": "function.profile.profile.api.02",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "learner-profile",
          "kind": "write",
          "student": "self",
          "tutor": "self"
        },
        "scopeRequirement": "Own learner fields only",
        "projection": "learner-profile",
        "request": {
          "name": "LmsUpdateProfileRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "contactPhone": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "guardianName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "guardianEmail": {
                    "type": "string",
                    "maxLength": 254
                  },
                  "guardianPhone": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "gender": {
                    "enum": [
                      "MALE",
                      "FEMALE",
                      "NON_BINARY",
                      "PREFER_NOT_TO_SAY"
                    ]
                  },
                  "dateOfBirth": {
                    "type": "string",
                    "format": "date"
                  },
                  "homeAddress": {
                    "type": "string",
                    "maxLength": 1000
                  },
                  "daySchool": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "daySchoolLevel": {
                    "enum": [
                      "Y1",
                      "Y2",
                      "Y3",
                      "Y4",
                      "Y5",
                      "Y6",
                      "Y7",
                      "Y8",
                      "Y9",
                      "Y10",
                      "Y11",
                      "Y12"
                    ]
                  }
                },
                "required": []
              }
            }
          }
        },
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsUpdateProfileResponse",
          "projection": "learner-profile",
          "fields": [
            "documentId",
            "contactPhone",
            "guardianName",
            "guardianEmail",
            "guardianPhone",
            "gender",
            "dateOfBirth",
            "homeAddress",
            "daySchool",
            "daySchoolLevel",
            "points",
            "enrolmentSource",
            "campus"
          ],
          "branchRules": "Own learner fields only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Reject identity/points/campus/owner forgery",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.updateProfile"
      },
      {
        "row": "04",
        "sourceDisposition": "`strapi/classes`",
        "method": "GET",
        "path": "/api/v1/lms/classes",
        "specPath": "/v1/lms/classes",
        "operationId": "lms/list-classes",
        "functionId": "function.classes.classes",
        "functionAPI": "function.classes.classes.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "class",
          "kind": "collection",
          "student": "member-classes",
          "tutor": "tutored-classes"
        },
        "scopeRequirement": "Enrolled/tutored classes; nested safe summaries",
        "projection": "class",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            }
          }
        },
        "response": {
          "name": "LmsListClassesResponse",
          "projection": "class",
          "fields": [
            "documentId",
            "className",
            "description",
            "startDate",
            "endDate",
            "classDayTime",
            "zoomLink",
            "coverImage",
            "subjectLevel",
            "academicPeriod",
            "modules"
          ],
          "branchRules": "Enrolled/tutored classes; nested safe summaries"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Scope before count/page, no-enrolment",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.listClasses"
      },
      {
        "row": "05",
        "sourceDisposition": "`strapi/classes/[documentId]`",
        "method": "GET",
        "path": "/api/v1/lms/classes/{classId}",
        "specPath": "/v1/lms/classes/{classId}",
        "operationId": "lms/get-class",
        "functionId": "function.classes.classes",
        "functionAPI": "function.classes.classes.api.02",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "class",
          "kind": "entity",
          "student": "member-class",
          "tutor": "tutored-class"
        },
        "scopeRequirement": "Complete class membership; private links only members",
        "projection": "class",
        "request": null,
        "parameters": {
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetClassResponse",
          "projection": "class",
          "fields": [
            "documentId",
            "className",
            "description",
            "startDate",
            "endDate",
            "classDayTime",
            "zoomLink",
            "coverImage",
            "subjectLevel",
            "academicPeriod",
            "modules"
          ],
          "branchRules": "Complete class membership; private links only members"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Foreign class, nested disclosure",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.getClass"
      },
      {
        "row": "06",
        "sourceDisposition": "`strapi/announcements`",
        "method": "GET",
        "path": "/api/v1/lms/announcements",
        "specPath": "/v1/lms/announcements",
        "operationId": "lms/list-announcements",
        "functionId": "function.classes.announcements",
        "functionAPI": "function.classes.announcements.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "announcement",
          "kind": "collection",
          "student": "student-announcements",
          "tutor": "tutor-announcements"
        },
        "scopeRequirement": "Target class and audience, scoped list",
        "projection": "announcement",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListAnnouncementsResponse",
          "projection": "announcement",
          "fields": [
            "documentId",
            "title",
            "body",
            "startDate",
            "endDate",
            "targetAudience",
            "image"
          ],
          "branchRules": "Target class and audience, scoped list"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-04",
        "routeFiles": [
          "apps/backend/src/api/lms-announcement/routes/announcements.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-content.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Tutor-only visibility, pagination",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-announcement/controllers/announcements.ts",
        "handler": "announcements.listAnnouncements"
      },
      {
        "row": "07",
        "sourceDisposition": "`strapi/announcements/[documentId]`",
        "method": "GET",
        "path": "/api/v1/lms/announcements/{announcementId}",
        "specPath": "/v1/lms/announcements/{announcementId}",
        "operationId": "lms/get-announcement",
        "functionId": "function.classes.announcements",
        "functionAPI": "function.classes.announcements.api.02",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "announcement",
          "kind": "entity",
          "student": "student-announcement",
          "tutor": "tutor-announcement"
        },
        "scopeRequirement": "Target class and audience; projected media references",
        "projection": "announcement",
        "request": null,
        "parameters": {
          "announcementId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsGetAnnouncementResponse",
          "projection": "announcement",
          "fields": [
            "documentId",
            "title",
            "body",
            "startDate",
            "endDate",
            "targetAudience",
            "image"
          ],
          "branchRules": "Target class and audience; projected media references"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-04",
        "routeFiles": [
          "apps/backend/src/api/lms-announcement/routes/announcements.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-content.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Foreign/audience mismatch",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-announcement/controllers/announcements.ts",
        "handler": "announcements.getAnnouncement"
      },
      {
        "row": "08",
        "sourceDisposition": "`strapi/materials`",
        "method": "GET",
        "path": "/api/v1/lms/materials",
        "specPath": "/v1/lms/materials",
        "operationId": "lms/list-materials",
        "functionId": "function.classes.materials",
        "functionAPI": "function.classes.materials.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "material",
          "kind": "collection",
          "student": "student-module-content",
          "tutor": "tutor-module-content"
        },
        "scopeRequirement": "Module \u2192 class scope; safe file links",
        "projection": "material",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListMaterialsResponse",
          "projection": "material",
          "fields": [
            "documentId",
            "title",
            "description",
            "pdf"
          ],
          "branchRules": "Module \u2192 class scope; safe file links"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-04",
        "routeFiles": [
          "apps/backend/src/api/lms-material/routes/materials.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-content.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Forged query/populate/filters",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-material/controllers/materials.ts",
        "handler": "materials.listMaterials"
      },
      {
        "row": "09",
        "sourceDisposition": "`strapi/materials/[documentId]`",
        "method": "GET",
        "path": "/api/v1/lms/materials/{materialId}",
        "specPath": "/v1/lms/materials/{materialId}",
        "operationId": "lms/get-material",
        "functionId": "function.classes.materials",
        "functionAPI": "function.classes.materials.api.02",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "material",
          "kind": "entity",
          "student": "student-material",
          "tutor": "tutor-material"
        },
        "scopeRequirement": "Material \u2192 module \u2192 class",
        "projection": "material",
        "request": null,
        "parameters": {
          "materialId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetMaterialResponse",
          "projection": "material",
          "fields": [
            "documentId",
            "title",
            "description",
            "pdf"
          ],
          "branchRules": "Material \u2192 module \u2192 class"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-04",
        "routeFiles": [
          "apps/backend/src/api/lms-material/routes/materials.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-content.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Broken/foreign parent",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-material/controllers/materials.ts",
        "handler": "materials.getMaterial"
      },
      {
        "row": "10",
        "sourceDisposition": "`image-proxy`, `pdf-proxy`, `image-grant/refresh`, `video-proxy` byte branch",
        "method": "GET",
        "path": "/api/v1/lms/files/{fileId}",
        "specPath": "/v1/lms/files/{fileId}",
        "operationId": "lms/get-file",
        "functionId": "function.classes.materials",
        "functionAPI": "function.classes.materials.api.03",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "file",
          "kind": "entity",
          "student": "student-file",
          "tutor": "tutor-file"
        },
        "scopeRequirement": "Upload owner chain and resource scope before bytes",
        "projection": "authorized bounded private bytes",
        "request": null,
        "parameters": {
          "fileId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsPrivateFileResponse",
          "content": "application/octet-stream (stored safe mime)",
          "headers": [
            "Content-Type",
            "Content-Disposition",
            "Cache-Control: private, no-store"
          ],
          "projection": "authorized bounded private bytes"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-05",
        "routeFiles": [
          "apps/backend/src/api/lms-material/routes/private-files.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-media.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Real PDF/cover/announcement/homework/question/passage/option upload links, orphan/foreign denial",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-material/controllers/private-files.ts",
        "handler": "private-files.getFile"
      },
      {
        "row": "11",
        "sourceDisposition": "`strapi/writing-homework`",
        "method": "GET",
        "path": "/api/v1/lms/writing_homeworks",
        "specPath": "/v1/lms/writing_homeworks",
        "operationId": "lms/list-writing-homeworks",
        "functionId": "function.homework.homework",
        "functionAPI": "function.homework.homework.api.01",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-homework",
          "kind": "collection",
          "student": "student-homeworks"
        },
        "scopeRequirement": "Enrolled classes; own nested submissions only",
        "projection": "writing-homework",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListWritingHomeworksResponse",
          "projection": "writing-homework",
          "fields": [
            "documentId",
            "title",
            "writingType",
            "promptText",
            "startDate",
            "endDate",
            "dueDate",
            "promptImage",
            "criteria",
            "submissions"
          ],
          "branchRules": "Enrolled classes; own nested submissions only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No Tutor-global Student view",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
        "handler": "homework.listWritingHomeworks"
      },
      {
        "row": "12",
        "sourceDisposition": "`strapi/writing-homework/[documentId]`",
        "method": "GET",
        "path": "/api/v1/lms/writing_homeworks/{homeworkId}",
        "specPath": "/v1/lms/writing_homeworks/{homeworkId}",
        "operationId": "lms/get-writing-homework",
        "functionId": "function.homework.homework",
        "functionAPI": "function.homework.homework.api.02",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-homework",
          "kind": "entity",
          "student": "student-homework"
        },
        "scopeRequirement": "Homework \u2192 module \u2192 class; release projection",
        "projection": "writing-homework",
        "request": null,
        "parameters": {
          "homeworkId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetWritingHomeworkResponse",
          "projection": "writing-homework",
          "fields": [
            "documentId",
            "title",
            "writingType",
            "promptText",
            "startDate",
            "endDate",
            "dueDate",
            "promptImage",
            "criteria",
            "submissions"
          ],
          "branchRules": "Homework \u2192 module \u2192 class; release projection"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Own/other submission nesting",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
        "handler": "homework.getWritingHomework"
      },
      {
        "row": "13",
        "sourceDisposition": "`strapi/writing-homework-feed`",
        "method": "GET",
        "path": "/api/v1/lms/writing_homeworks/feed",
        "specPath": "/v1/lms/writing_homeworks/feed",
        "operationId": "lms/get-writing-homework-feed",
        "functionId": "function.homework.homework",
        "functionAPI": "function.homework.homework.api.03",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-homework",
          "kind": "collection",
          "student": "student-open-homeworks"
        },
        "scopeRequirement": "Own eligible open homework",
        "projection": "writing-homework",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsGetWritingHomeworkFeedResponse",
          "projection": "writing-homework",
          "fields": [
            "documentId",
            "title",
            "writingType",
            "promptText",
            "startDate",
            "endDate",
            "dueDate",
            "promptImage",
            "criteria",
            "submissions"
          ],
          "branchRules": "Own eligible open homework"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Static path precedes parameter matcher",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
        "handler": "homework.getWritingHomeworkFeed"
      },
      {
        "row": "14",
        "sourceDisposition": "`strapi/writing-homework-submissions`",
        "method": "POST",
        "path": "/api/v1/lms/writing_submissions",
        "specPath": "/v1/lms/writing_submissions",
        "operationId": "lms/create-writing-submission",
        "functionId": "function.homework.submission",
        "functionAPI": "function.homework.submission.api.01",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "create",
          "student": "submission-create"
        },
        "scopeRequirement": "Derive Student and admitted homework; draft projection",
        "projection": "writing-submission",
        "request": {
          "name": "LmsCreateWritingSubmissionRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "homeworkId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "submissionText": {
                    "type": "string",
                    "maxLength": 100000
                  }
                },
                "required": [
                  "homeworkId"
                ]
              }
            }
          }
        },
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsCreateWritingSubmissionResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Derive Student and admitted homework; draft projection"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Forged owner/status/release; create races",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
        "handler": "student-writing.createWritingSubmission"
      },
      {
        "row": "15",
        "sourceDisposition": "`strapi/writing-homework-submissions/[submissionId]`",
        "method": "PUT",
        "path": "/api/v1/lms/writing_submissions/{submissionId}",
        "specPath": "/v1/lms/writing_submissions/{submissionId}",
        "operationId": "lms/update-writing-submission",
        "functionId": "function.homework.submission",
        "functionAPI": "function.homework.submission.api.02",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "write",
          "student": "own-draft-submission"
        },
        "scopeRequirement": "Own draft; text only",
        "projection": "writing-submission",
        "request": {
          "name": "LmsUpdateWritingSubmissionRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "submissionText": {
                    "type": "string",
                    "maxLength": 100000
                  }
                },
                "required": [
                  "submissionText"
                ]
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsUpdateWritingSubmissionResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Own draft; text only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Submitted/released edit denied",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
        "handler": "student-writing.updateWritingSubmission"
      },
      {
        "row": "16",
        "sourceDisposition": "Submission lifecycle service",
        "method": "POST",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/submit",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/submit",
        "operationId": "lms/submit-writing-submission",
        "functionId": "function.homework.submission",
        "functionAPI": "function.homework.submission.api.03",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "action",
          "student": "own-submittable-submission"
        },
        "scopeRequirement": "Own valid parent; service handles draft or completed retry",
        "projection": "writing-submission",
        "request": {
          "name": "LmsSubmitWritingSubmissionRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {},
                "required": []
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsSubmitWritingSubmissionResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Own valid parent; service handles draft or completed retry"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Submit idempotence/audit and membership race",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
        "handler": "student-writing.submitWritingSubmission"
      },
      {
        "row": "17",
        "sourceDisposition": "`strapi/writing-homework-submissions`",
        "method": "GET",
        "path": "/api/v1/lms/writing_submissions",
        "specPath": "/v1/lms/writing_submissions",
        "operationId": "lms/list-writing-submissions",
        "functionId": "function.submissions.read",
        "functionAPI": "function.submissions.read.api.01",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "collection",
          "student": "own-submissions",
          "tutor": "tutored-submissions"
        },
        "scopeRequirement": "Own or linked-class records; owner-first projection",
        "projection": "writing-submission",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListWritingSubmissionsResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Own or linked-class records; owner-first projection"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Dual branches, counts and nested secrecy",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
        "handler": "student-writing.listWritingSubmissions"
      },
      {
        "row": "18",
        "sourceDisposition": "`strapi/writing-homework-submissions/[submissionId]`",
        "method": "GET",
        "path": "/api/v1/lms/writing_submissions/{submissionId}",
        "specPath": "/v1/lms/writing_submissions/{submissionId}",
        "operationId": "lms/get-writing-submission",
        "functionId": "function.submissions.read",
        "functionAPI": "function.submissions.read.api.02",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "entity",
          "student": "student-submission",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Own Student view even if Tutor; reviewed released fields only",
        "projection": "writing-submission",
        "request": null,
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetWritingSubmissionResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Own Student view even if Tutor; reviewed released fields only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-06",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Advisory drafts never in Student view",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
        "handler": "student-writing.getWritingSubmission"
      },
      {
        "row": "19",
        "sourceDisposition": "`strapi/online-tests`",
        "method": "GET",
        "path": "/api/v1/lms/online_tests",
        "specPath": "/v1/lms/online_tests",
        "operationId": "lms/list-online-tests",
        "functionId": "function.tests.tests",
        "functionAPI": "function.tests.tests.api.01",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "online-test",
          "kind": "collection",
          "student": "student-tests"
        },
        "scopeRequirement": "Own class/valid entrance assignment; no answer hints",
        "projection": "online-test",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            }
          }
        },
        "response": {
          "name": "LmsListOnlineTestsResponse",
          "projection": "online-test",
          "fields": [
            "documentId",
            "title",
            "testType",
            "deliveryMode",
            "durationSeconds",
            "startDate",
            "endDate",
            "dueDate",
            "passages",
            "questions"
          ],
          "branchRules": "Own class/valid entrance assignment; no answer hints"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-09",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Other Student submitted does not disclose answers",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.listOnlineTests"
      },
      {
        "row": "20",
        "sourceDisposition": "`strapi/online-tests/[id]/start`",
        "method": "POST",
        "path": "/api/v1/lms/online_tests/{testId}/attempts",
        "specPath": "/v1/lms/online_tests/{testId}/attempts",
        "operationId": "lms/start-online-test-attempt",
        "functionId": "function.tests.tests",
        "functionAPI": "function.tests.tests.api.02",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "attempt",
          "kind": "create",
          "student": "attempt-create"
        },
        "scopeRequirement": "Derive owner; resume unique attempt; safe player response",
        "projection": "online-test-attempt",
        "request": {
          "name": "LmsStartOnlineTestAttemptRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {},
                "required": []
              }
            }
          }
        },
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsStartOnlineTestAttemptResponse",
          "projection": "online-test-attempt",
          "fields": [
            "documentId",
            "attemptStatus",
            "startedAt",
            "elapsedSeconds",
            "answers"
          ],
          "branchRules": "Derive owner; resume unique attempt; safe player response"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-09",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Concurrent starts, freeze/definition race, server timer",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.startOnlineTestAttempt"
      },
      {
        "row": "21",
        "sourceDisposition": "`strapi/online-tests/[id]/attempt`",
        "method": "PUT",
        "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}",
        "specPath": "/v1/lms/online_tests/{testId}/attempts/{attemptId}",
        "operationId": "lms/save-online-test-attempt",
        "functionId": "function.tests.tests",
        "functionAPI": "function.tests.tests.api.03",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "attempt",
          "kind": "write",
          "student": "own-in-progress-attempt"
        },
        "scopeRequirement": "Owned same-test in-progress; answers only",
        "projection": "online-test-attempt",
        "request": {
          "name": "LmsSaveOnlineTestAttemptRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "answers": {
                    "type": "array",
                    "maxItems": 1000,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "questionId",
                        "selectedOptionIndices"
                      ],
                      "properties": {
                        "questionId": {
                          "type": "string",
                          "pattern": "^[a-z0-9]{24}$"
                        },
                        "selectedOptionIndices": {
                          "type": "array",
                          "uniqueItems": true,
                          "items": {
                            "type": "integer",
                            "minimum": 0
                          }
                        }
                      }
                    }
                  }
                },
                "required": [
                  "answers"
                ]
              }
            }
          }
        },
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsSaveOnlineTestAttemptResponse",
          "projection": "online-test-attempt",
          "fields": [
            "documentId",
            "attemptStatus",
            "startedAt",
            "elapsedSeconds",
            "answers"
          ],
          "branchRules": "Owned same-test in-progress; answers only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-09",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Forged score/parent, deadline, option range",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.saveOnlineTestAttempt"
      },
      {
        "row": "22",
        "sourceDisposition": "`strapi/online-tests/[id]/submit`",
        "method": "POST",
        "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit",
        "specPath": "/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit",
        "operationId": "lms/submit-online-test-attempt",
        "functionId": "function.tests.tests",
        "functionAPI": "function.tests.tests.api.04",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "attempt",
          "kind": "action",
          "student": "own-submittable-attempt"
        },
        "scopeRequirement": "Owned same-test; grading transaction or completed retry",
        "projection": "online-test-attempt",
        "request": {
          "name": "LmsSubmitOnlineTestAttemptRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "answers": {
                    "type": "array",
                    "maxItems": 1000,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "questionId",
                        "selectedOptionIndices"
                      ],
                      "properties": {
                        "questionId": {
                          "type": "string",
                          "pattern": "^[a-z0-9]{24}$"
                        },
                        "selectedOptionIndices": {
                          "type": "array",
                          "uniqueItems": true,
                          "items": {
                            "type": "integer",
                            "minimum": 0
                          }
                        }
                      }
                    }
                  }
                },
                "required": []
              }
            }
          }
        },
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsSubmitOnlineTestAttemptResponse",
          "projection": "online-test-attempt",
          "fields": [
            "documentId",
            "attemptStatus",
            "startedAt",
            "elapsedSeconds",
            "answers"
          ],
          "branchRules": "Owned same-test; grading transaction or completed retry"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-10",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Rollback, save/submit race, duplicate audit",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.submitOnlineTestAttempt"
      },
      {
        "row": "23",
        "sourceDisposition": "`strapi/online-tests/[id]/result`, analysis service",
        "method": "GET",
        "path": "/api/v1/lms/online_tests/{testId}/result",
        "specPath": "/v1/lms/online_tests/{testId}/result",
        "operationId": "lms/get-online-test-result",
        "functionId": "function.tests.tests",
        "functionAPI": "function.tests.tests.api.05",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "attempt",
          "kind": "entity",
          "student": "own-submitted-attempt"
        },
        "scopeRequirement": "Own submitted attempt; result includes authorized analysis",
        "projection": "online-test-attempt",
        "request": null,
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetOnlineTestResultResponse",
          "projection": "online-test-attempt",
          "fields": [
            "documentId",
            "attemptStatus",
            "startedAt",
            "elapsedSeconds",
            "answers"
          ],
          "branchRules": "Own submitted attempt; result includes authorized analysis"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-10",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No separate analysis endpoint needed; deny other/presubmit",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.getOnlineTestResult"
      },
      {
        "row": "24",
        "sourceDisposition": "`strapi/question-sets`",
        "method": "GET",
        "path": "/api/v1/lms/question_sets",
        "specPath": "/v1/lms/question_sets",
        "operationId": "lms/list-question-sets",
        "functionId": "function.practice.practice",
        "functionAPI": "function.practice.practice.api.01",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "question-set",
          "kind": "collection",
          "student": "own-question-sets"
        },
        "scopeRequirement": "Own sets/subject chain",
        "projection": "question-set",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            }
          }
        },
        "response": {
          "name": "LmsListQuestionSetsResponse",
          "projection": "question-set",
          "fields": [
            "documentId",
            "name",
            "subjectLevel",
            "items"
          ],
          "branchRules": "Own sets/subject chain"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-11",
        "routeFiles": [
          "apps/backend/src/api/lms-question-set/routes/practice.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No foreign items through nesting/counts",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
        "handler": "practice.listQuestionSets"
      },
      {
        "row": "25",
        "sourceDisposition": "`strapi/question-sets/by-subject/[subjectId]/practice`",
        "method": "GET",
        "path": "/api/v1/lms/practice/{subjectId}",
        "specPath": "/v1/lms/practice/{subjectId}",
        "operationId": "lms/get-practice",
        "functionId": "function.practice.practice",
        "functionAPI": "function.practice.practice.api.02",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "question-set",
          "kind": "collection",
          "student": "own-practice-sets"
        },
        "scopeRequirement": "Own due items, deterministic order",
        "projection": "question-set",
        "request": null,
        "parameters": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            }
          }
        },
        "response": {
          "name": "LmsGetPracticeResponse",
          "projection": "question-set",
          "fields": [
            "documentId",
            "name",
            "subjectLevel",
            "items"
          ],
          "branchRules": "Own due items, deterministic order"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-11",
        "routeFiles": [
          "apps/backend/src/api/lms-question-set/routes/practice.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No write-on-read materialisation; subject mismatch",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
        "handler": "practice.getPractice"
      },
      {
        "row": "26",
        "sourceDisposition": "`strapi/question-sets/by-subject/[subjectId]/practice-submit`",
        "method": "POST",
        "path": "/api/v1/lms/practice/{subjectId}/attempts",
        "specPath": "/v1/lms/practice/{subjectId}/attempts",
        "operationId": "lms/create-practice-attempt",
        "functionId": "function.practice.practice",
        "functionAPI": "function.practice.practice.api.03",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "practice-attempt",
          "kind": "create",
          "student": "practice-attempt-create"
        },
        "scopeRequirement": "Owned set/item/question; server correctness",
        "projection": "question-attempt",
        "request": {
          "name": "LmsCreatePracticeAttemptRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "requestId": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 128,
                    "pattern": "^[A-Za-z0-9_-]+$"
                  },
                  "questionSetId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "itemId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "questionId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "selectedOptionIndices": {
                    "type": "array",
                    "uniqueItems": true,
                    "items": {
                      "type": "integer",
                      "minimum": 0
                    }
                  }
                },
                "required": [
                  "requestId",
                  "questionSetId",
                  "itemId",
                  "questionId",
                  "selectedOptionIndices"
                ]
              }
            }
          }
        },
        "parameters": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsCreatePracticeAttemptResponse",
          "projection": "question-attempt",
          "fields": [
            "documentId",
            "isCorrect",
            "attemptedAt",
            "selectedOptionIndices",
            "selectedOptionTexts"
          ],
          "branchRules": "Owned set/item/question; server correctness"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-11",
        "routeFiles": [
          "apps/backend/src/api/lms-question-set/routes/practice.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Retry key, conflict payload, single mastery application",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
        "handler": "practice.createPracticeAttempt"
      },
      {
        "row": "27",
        "sourceDisposition": "`strapi/kp-mastery`, backend mastery/combined helpers",
        "method": "GET",
        "path": "/api/v1/lms/progress/mastery",
        "specPath": "/v1/lms/progress/mastery",
        "operationId": "lms/get-mastery",
        "functionId": "function.progress.progress",
        "functionAPI": "function.progress.progress.api.01",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "progress",
          "kind": "aggregate",
          "student": "own-progress"
        },
        "scopeRequirement": "Own eligible submitted work; aggregate only",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "from": {
              "type": "string",
              "format": "date-time"
            },
            "to": {
              "type": "string",
              "format": "date-time"
            }
          }
        },
        "response": {
          "name": "LmsGetMasteryResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "mastery",
            "knowledgePointId",
            "correct",
            "total"
          ],
          "branchRules": "Own eligible submitted work; aggregate only"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-12",
        "routeFiles": [
          "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Port meaningful mastery fixtures and empty semantics",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
        "handler": "progress.getMastery"
      },
      {
        "row": "28",
        "sourceDisposition": "`strapi/score-trend`",
        "method": "GET",
        "path": "/api/v1/lms/progress/score_trend",
        "specPath": "/v1/lms/progress/score_trend",
        "operationId": "lms/get-score-trend",
        "functionId": "function.progress.progress",
        "functionAPI": "function.progress.progress.api.02",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "progress",
          "kind": "aggregate",
          "student": "own-progress"
        },
        "scopeRequirement": "Own eligible scores; only approved cohort aggregate summaries",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "from": {
              "type": "string",
              "format": "date-time"
            },
            "to": {
              "type": "string",
              "format": "date-time"
            }
          }
        },
        "response": {
          "name": "LmsGetScoreTrendResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "date",
            "score",
            "totalPoints"
          ],
          "branchRules": "Own eligible scores; only approved cohort aggregate summaries"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-12",
        "routeFiles": [
          "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Foreign-class changes cannot alter unauthorized cohort",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
        "handler": "progress.getScoreTrend"
      },
      {
        "row": "29",
        "sourceDisposition": "`strapi/subject-level-score-stats`",
        "method": "GET",
        "path": "/api/v1/lms/progress/subject_level_stats",
        "specPath": "/v1/lms/progress/subject_level_stats",
        "operationId": "lms/get-subject-level-stats",
        "functionId": "function.progress.progress",
        "functionAPI": "function.progress.progress.api.03",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "progress",
          "kind": "aggregate",
          "student": "own-progress"
        },
        "scopeRequirement": "Own eligible submitted work",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "from": {
              "type": "string",
              "format": "date-time"
            },
            "to": {
              "type": "string",
              "format": "date-time"
            }
          }
        },
        "response": {
          "name": "LmsGetSubjectLevelStatsResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "subjectId",
            "levelId",
            "count",
            "meanScore"
          ],
          "branchRules": "Own eligible submitted work"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-12",
        "routeFiles": [
          "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Invalid date/subject/level filters, null/empty",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
        "handler": "progress.getSubjectLevelStats"
      },
      {
        "row": "30",
        "sourceDisposition": "`strapi/writing-homework-submissions/counts`",
        "method": "GET",
        "path": "/api/v1/lms/writing_submissions/counts",
        "specPath": "/v1/lms/writing_submissions/counts",
        "operationId": "lms/get-writing-submission-counts",
        "functionId": "function.marking.queue",
        "functionAPI": "function.marking.queue.api.01",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "aggregate",
          "tutor": "tutored-submissions"
        },
        "scopeRequirement": "Linked-class submitted work",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsGetWritingSubmissionCountsResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "submitted",
            "unreleased",
            "released"
          ],
          "branchRules": "Linked-class submitted work"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Empty and foreign-class invariance",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.getWritingSubmissionCounts"
      },
      {
        "row": "31",
        "sourceDisposition": "Tutor marking service",
        "method": "PUT",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/marking",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/marking",
        "operationId": "lms/update-writing-marking",
        "functionId": "function.marking.workspace",
        "functionAPI": "function.marking.workspace.api.01",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "write",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Linked class, submitted and unreleased; reviewed field allowlist",
        "projection": "writing-submission",
        "request": {
          "name": "LmsUpdateWritingMarkingRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "expectedUpdatedAt": {
                    "type": "string",
                    "format": "date-time"
                  },
                  "tutorFeedback": {
                    "type": "string",
                    "maxLength": 100000
                  },
                  "tutorCorrection": {
                    "type": "string",
                    "maxLength": 100000
                  },
                  "tutorRubric": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "criterionId",
                        "points"
                      ],
                      "properties": {
                        "criterionId": {
                          "type": "string",
                          "pattern": "^[a-z0-9]{24}$"
                        },
                        "points": {
                          "type": "number",
                          "minimum": 0
                        }
                      }
                    }
                  },
                  "finalScore": {
                    "type": "number",
                    "minimum": 0
                  }
                },
                "required": [
                  "expectedUpdatedAt"
                ]
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsUpdateWritingMarkingResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Linked class, submitted and unreleased; reviewed field allowlist"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Stale revision, released edit, forbidden field",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.updateWritingMarking"
      },
      {
        "row": "32",
        "sourceDisposition": "Source feedback request handler",
        "method": "POST",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs",
        "operationId": "lms/request-writing-feedback",
        "functionId": "function.marking.workspace",
        "functionAPI": "function.marking.workspace.api.02",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "action",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Admission/scope first; documented unavailable until eligible handler",
        "projection": "closed unavailable error after admission/scope; no success/job payload",
        "request": {
          "name": "LmsRequestWritingFeedbackRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {},
                "required": []
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsRequestWritingFeedbackResponse",
          "projection": "closed unavailable error after admission/scope; no success/job payload",
          "fields": [],
          "branchRules": "Admission/scope first; documented unavailable until eligible handler"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No job creation; no provider execution; unauthorized caller refused before unavailable",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.requestWritingFeedback"
      },
      {
        "row": "33",
        "sourceDisposition": "Source feedback status service",
        "method": "GET",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest",
        "operationId": "lms/get-latest-writing-feedback",
        "functionId": "function.marking.workspace",
        "functionAPI": "function.marking.workspace.api.03",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "job",
          "kind": "entity",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Linked class; safe existing status or explicit no-job",
        "projection": "job",
        "request": null,
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetLatestWritingFeedbackResponse",
          "projection": "job",
          "fields": [
            "documentId",
            "status",
            "createdAt",
            "completedAt"
          ],
          "branchRules": "Linked class; safe existing status or explicit no-job"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "No payload/lease/credential leak",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.getLatestWritingFeedback"
      },
      {
        "row": "34",
        "sourceDisposition": "`strapi/writing-homework-submissions/[id]/reset`",
        "method": "POST",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/reset",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/reset",
        "operationId": "lms/reset-writing-submission",
        "functionId": "function.marking.workspace",
        "functionAPI": "function.marking.workspace.api.04",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "action",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Linked class; clear marking/release/draft; keep submitted text",
        "projection": "writing-submission",
        "request": {
          "name": "LmsResetWritingSubmissionRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "expectedUpdatedAt": {
                    "type": "string",
                    "format": "date-time"
                  }
                },
                "required": [
                  "expectedUpdatedAt"
                ]
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsResetWritingSubmissionResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Linked class; clear marking/release/draft; keep submitted text"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Concurrent publish/reset and stale-job fencing",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.resetWritingSubmission"
      },
      {
        "row": "35",
        "sourceDisposition": "\u2014",
        "method": "POST",
        "path": "/api/v1/lms/writing_submissions/{submissionId}/publish",
        "specPath": "/v1/lms/writing_submissions/{submissionId}/publish",
        "operationId": "lms/publish-writing-mark",
        "functionId": "function.marking.publish_api",
        "functionAPI": "function.marking.publish_api.api.01",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "writing-submission",
          "kind": "action",
          "tutor": "tutor-submission"
        },
        "scopeRequirement": "Human Tutor, submitted, valid reviewed rubric/score; sole release",
        "projection": "writing-submission",
        "request": {
          "name": "LmsPublishWritingMarkRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "expectedUpdatedAt": {
                    "type": "string",
                    "format": "date-time"
                  }
                },
                "required": [
                  "expectedUpdatedAt"
                ]
              }
            }
          }
        },
        "parameters": {
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsPublishWritingMarkResponse",
          "projection": "writing-submission",
          "fields": [
            "documentId",
            "submissionText",
            "submissionStatus",
            "submittedAt",
            "createdAt",
            "updatedAt",
            "writingHomework"
          ],
          "branchRules": "Human Tutor, submitted, valid reviewed rubric/score; sole release"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-07",
        "routeFiles": [
          "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Idempotent publish, races, direct/bulk/admin denial",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
        "handler": "tutor-writing.publishWritingMark"
      },
      {
        "row": "36",
        "sourceDisposition": "`strapi/online-tests/[id]/preview`",
        "method": "GET",
        "path": "/api/v1/lms/online_tests/{testId}/preview",
        "specPath": "/v1/lms/online_tests/{testId}/preview",
        "operationId": "lms/preview-online-test",
        "functionId": "function.tests.tutor_insights",
        "functionAPI": "function.tests.tutor_insights.api.01",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "online-test",
          "kind": "entity",
          "tutor": "tutored-module-test"
        },
        "scopeRequirement": "Linked module-test class",
        "projection": "online-test",
        "request": null,
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsPreviewOnlineTestResponse",
          "projection": "online-test",
          "fields": [
            "documentId",
            "title",
            "testType",
            "deliveryMode",
            "durationSeconds",
            "startDate",
            "endDate",
            "dueDate",
            "passages",
            "questions"
          ],
          "branchRules": "Linked module-test class"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-10",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Unlinked/entrance denied; Tutor owner remains safe on own player routes",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.previewOnlineTest"
      },
      {
        "row": "37",
        "sourceDisposition": "`strapi/online-tests/[id]/score-stats`",
        "method": "GET",
        "path": "/api/v1/lms/online_tests/{testId}/score_stats",
        "specPath": "/v1/lms/online_tests/{testId}/score_stats",
        "operationId": "lms/get-test-score-stats",
        "functionId": "function.tests.tutor_insights",
        "functionAPI": "function.tests.tutor_insights.api.02",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "online-test",
          "kind": "aggregate",
          "tutor": "tutored-module-test"
        },
        "scopeRequirement": "Eligible records only in linked class",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "from": {
              "type": "string",
              "format": "date-time"
            },
            "to": {
              "type": "string",
              "format": "date-time"
            }
          }
        },
        "response": {
          "name": "LmsGetTestScoreStatsResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "count",
            "meanScore",
            "minScore",
            "maxScore"
          ],
          "branchRules": "Eligible records only in linked class"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-12",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Foreign cohort exclusion, denominator fixture",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.getTestScoreStats"
      },
      {
        "row": "38",
        "sourceDisposition": "`strapi/online-tests/[id]/kp-cohort`",
        "method": "GET",
        "path": "/api/v1/lms/online_tests/{testId}/kp_cohort",
        "specPath": "/v1/lms/online_tests/{testId}/kp_cohort",
        "operationId": "lms/get-test-kp-cohort",
        "functionId": "function.tests.tutor_insights",
        "functionAPI": "function.tests.tutor_insights.api.03",
        "role": [
          "Tutor"
        ],
        "scope": {
          "resource": "online-test",
          "kind": "aggregate",
          "tutor": "tutored-module-test"
        },
        "scopeRequirement": "Eligible records only in linked class",
        "projection": "scoped aggregate only",
        "request": null,
        "parameters": {
          "testId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "from": {
              "type": "string",
              "format": "date-time"
            },
            "to": {
              "type": "string",
              "format": "date-time"
            }
          }
        },
        "response": {
          "name": "LmsGetTestKpCohortResponse",
          "projection": "scoped aggregate only",
          "fields": [
            "knowledgePointId",
            "correct",
            "total",
            "mastery"
          ],
          "branchRules": "Eligible records only in linked class"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-12",
        "routeFiles": [
          "apps/backend/src/api/lms-online-test/routes/attempts.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Foreign cohort exclusion, aggregate-only response",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
        "handler": "attempts.getTestKpCohort"
      },
      {
        "row": "39",
        "sourceDisposition": "Class/module service",
        "method": "GET",
        "path": "/api/v1/lms/modules",
        "specPath": "/v1/lms/modules",
        "operationId": "lms/list-modules",
        "functionId": "function.classes.classes",
        "functionAPI": "function.classes.classes.api.03",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "module",
          "kind": "collection",
          "student": "student-modules",
          "tutor": "tutor-modules"
        },
        "scopeRequirement": "Module \u2192 enrolled/tutored class",
        "projection": "module",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            },
            "classId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListModulesResponse",
          "projection": "module",
          "fields": [
            "documentId",
            "title",
            "description",
            "moduleType",
            "assessmentType",
            "orderIndex",
            "startDate",
            "endDate",
            "materials",
            "classRecordings",
            "homeworkVideos",
            "writingHomeworks",
            "onlineTests"
          ],
          "branchRules": "Module \u2192 enrolled/tutored class"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "New registry/filter/projection coverage",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.listModules"
      },
      {
        "row": "40",
        "sourceDisposition": "Class/module service",
        "method": "GET",
        "path": "/api/v1/lms/modules/{moduleId}",
        "specPath": "/v1/lms/modules/{moduleId}",
        "operationId": "lms/get-module",
        "functionId": "function.classes.classes",
        "functionAPI": "function.classes.classes.api.04",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "module",
          "kind": "entity",
          "student": "student-module",
          "tutor": "tutor-module"
        },
        "scopeRequirement": "Complete module/class chain",
        "projection": "module",
        "request": null,
        "parameters": {
          "moduleId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetModuleResponse",
          "projection": "module",
          "fields": [
            "documentId",
            "title",
            "description",
            "moduleType",
            "assessmentType",
            "orderIndex",
            "startDate",
            "endDate",
            "materials",
            "classRecordings",
            "homeworkVideos",
            "writingHomeworks",
            "onlineTests"
          ],
          "branchRules": "Complete module/class chain"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-03",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-domain-boot.integration.test.ts",
          "apps/backend/tests/lms-domain-reference.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Nested media/marks/answers safe",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
        "handler": "academic.getModule"
      },
      {
        "row": "41",
        "sourceDisposition": "`video-proxy`, class recording service",
        "method": "GET",
        "path": "/api/v1/lms/class_recordings/{recordingId}",
        "specPath": "/v1/lms/class_recordings/{recordingId}",
        "operationId": "lms/get-class-recording",
        "functionId": "function.classes.materials",
        "functionAPI": "function.classes.materials.api.04",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "class-recording",
          "kind": "entity",
          "student": "student-class-recording",
          "tutor": "tutor-class-recording"
        },
        "scopeRequirement": "Class membership before provider",
        "projection": "class-recording",
        "request": null,
        "parameters": {
          "recordingId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetClassRecordingResponse",
          "projection": "class-recording",
          "fields": [
            "documentId",
            "title",
            "description",
            "videoDuration",
            "uploadDate",
            "uploadStatus",
            "playbackUrl",
            "videoThumbnailUrl"
          ],
          "branchRules": "Class membership before provider"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-05",
        "routeFiles": [
          "apps/backend/src/api/lms-class-recording/routes/playback.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-media.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Deterministic provider spy, failures redact remote bodies",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class-recording/controllers/playback.ts",
        "handler": "playback.getClassRecording"
      },
      {
        "row": "42",
        "sourceDisposition": "Homework video service",
        "method": "GET",
        "path": "/api/v1/lms/homework_videos/{videoId}",
        "specPath": "/v1/lms/homework_videos/{videoId}",
        "operationId": "lms/get-homework-video",
        "functionId": "function.classes.materials",
        "functionAPI": "function.classes.materials.api.05",
        "role": [
          "Student",
          "Tutor"
        ],
        "scope": {
          "resource": "homework-video",
          "kind": "entity",
          "student": "student-homework-video",
          "tutor": "tutor-homework-video"
        },
        "scopeRequirement": "Class membership before provider",
        "projection": "homework-video",
        "request": null,
        "parameters": {
          "videoId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsGetHomeworkVideoResponse",
          "projection": "homework-video",
          "fields": [
            "documentId",
            "title",
            "description",
            "videoDuration",
            "uploadDate",
            "uploadStatus",
            "playbackUrl",
            "videoThumbnailUrl"
          ],
          "branchRules": "Class membership before provider"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-05",
        "routeFiles": [
          "apps/backend/src/api/lms-class-recording/routes/playback.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-media.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Same provider failure/denial requirements",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-class-recording/controllers/playback.ts",
        "handler": "playback.getHomeworkVideo"
      },
      {
        "row": "43",
        "sourceDisposition": "backend: `api/questionset/routes/materialize.ts`",
        "method": "POST",
        "path": "/api/v1/lms/question_sets/materialize",
        "specPath": "/v1/lms/question_sets/materialize",
        "operationId": "lms/materialize-question-set",
        "functionId": "function.practice.practice",
        "functionAPI": "function.practice.practice.api.04",
        "role": [
          "Student"
        ],
        "scope": {
          "resource": "question-set",
          "kind": "create",
          "student": "materialize-owned-attempt",
          "tutor": null
        },
        "scopeRequirement": "Owned submitted attempt; derive subject-level; server wrong answers",
        "projection": "question-set",
        "request": {
          "name": "LmsMaterializeQuestionSetRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "attemptId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                },
                "required": [
                  "attemptId"
                ]
              }
            }
          }
        },
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsMaterializeQuestionSetResponse",
          "projection": "question-set",
          "fields": [
            "documentId",
            "name",
            "subjectLevel",
            "items"
          ],
          "branchRules": "Owned submitted attempt; derive subject-level; server wrong answers"
        },
        "security": "idamboxKeycloakBearer",
        "ownerPlan": "04-11",
        "routeFiles": [
          "apps/backend/src/api/lms-question-set/routes/practice.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Retry/concurrent set/item uniqueness and no foreign owner",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
        "handler": "practice.materializeQuestionSet"
      },
      {
        "row": "44",
        "sourceDisposition": "`strapi/available-campuses`",
        "method": "GET",
        "path": "/api/v1/lms/public/campuses",
        "specPath": "/v1/lms/public/campuses",
        "operationId": "lms/list-public-campuses",
        "functionId": null,
        "functionAPI": null,
        "role": [
          "public"
        ],
        "scope": {
          "resource": "public-selection",
          "kind": "collection"
        },
        "scopeRequirement": "Enabled app; selection labels/ids only; rate limited",
        "projection": "selection labels and documentIds only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "page": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "pageSize": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 25
            }
          }
        },
        "response": {
          "name": "LmsListPublicCampusesResponse",
          "projection": "selection labels and documentIds only",
          "fields": [
            "documentId",
            "name"
          ],
          "branchRules": "Enabled app; selection labels/ids only; rate limited"
        },
        "security": "public security: []",
        "ownerPlan": "04-13",
        "routeFiles": [
          "apps/backend/src/api/lms-campus/routes/public-selection.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-public.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Anonymous allowed, disabled refused, no private data",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-campus/controllers/public-selection.ts",
        "handler": "public-selection.listPublicCampuses"
      },
      {
        "row": "45",
        "sourceDisposition": "`strapi/available-classes`",
        "method": "GET",
        "path": "/api/v1/lms/public/classes",
        "specPath": "/v1/lms/public/classes",
        "operationId": "lms/list-public-classes",
        "functionId": null,
        "functionAPI": null,
        "role": [
          "public"
        ],
        "scope": {
          "resource": "public-selection",
          "kind": "collection"
        },
        "scopeRequirement": "Enabled app; selectable class/campus summaries only; rate limited",
        "projection": "selection labels and documentIds only",
        "request": null,
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "campus": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "response": {
          "name": "LmsListPublicClassesResponse",
          "projection": "selection labels and documentIds only",
          "fields": [
            "documentId",
            "className",
            "campus"
          ],
          "branchRules": "Enabled app; selectable class/campus summaries only; rate limited"
        },
        "security": "public security: []",
        "ownerPlan": "04-13",
        "routeFiles": [
          "apps/backend/src/api/lms-campus/routes/public-selection.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-public.integration.test.ts",
          "apps/backend/tests/lms-domain-model.unit.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Reject raw filters; no roster/link/contact/assessment",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-campus/controllers/public-selection.ts",
        "handler": "public-selection.listPublicClasses"
      },
      {
        "row": "46",
        "sourceDisposition": "`strapi/enrolment`, register/enrol forms",
        "method": "POST",
        "path": "/api/v1/lms/enrolments",
        "specPath": "/v1/lms/enrolments",
        "operationId": "lms/create-enrolment",
        "functionId": null,
        "functionAPI": null,
        "role": [
          "public"
        ],
        "scope": {
          "resource": "enrolment",
          "kind": "create"
        },
        "scopeRequirement": "Bounded pending lead; supported stored fields; shared limiter",
        "projection": "generic identical accepted/duplicate acknowledgment",
        "request": {
          "name": "LmsCreateEnrolmentRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "firstName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "lastName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "contactEmail": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  },
                  "contactPhone": {
                    "type": "string",
                    "maxLength": 40
                  },
                  "guardianName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "guardianEmail": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  },
                  "guardianPhone": {
                    "type": "string",
                    "maxLength": 40
                  },
                  "campus": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                },
                "required": [
                  "firstName",
                  "lastName",
                  "contactEmail",
                  "campus"
                ]
              }
            }
          }
        },
        "parameters": {},
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsCreateEnrolmentResponse",
          "projection": "generic identical accepted/duplicate acknowledgment",
          "fields": {
            "accepted": true
          },
          "branchRules": "Bounded pending lead; supported stored fields; shared limiter"
        },
        "security": "public security: []",
        "ownerPlan": "04-14",
        "routeFiles": [
          "apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Generic accepted/duplicate result, no identity/provider write",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts",
        "handler": "public-enrolment.createEnrolment"
      },
      {
        "row": "47",
        "sourceDisposition": "New admin action using approval service",
        "method": "POST",
        "path": "/lms/enrolments/{enrolmentId}/approve",
        "specPath": null,
        "operationId": "lms/admin-approve-enrolment",
        "functionId": null,
        "functionAPI": null,
        "role": [
          "admin"
        ],
        "scope": {
          "resource": "enrolment",
          "kind": "action"
        },
        "scopeRequirement": "Separate RBAC; serialized existing pending lead",
        "projection": "authorized admin approval result; no raw contact/token/credential",
        "request": {
          "name": "LmsAdminApproveEnrolmentRequest",
          "schema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "data"
            ],
            "properties": {
              "data": {
                "type": "object",
                "additionalProperties": false,
                "properties": {},
                "required": []
              }
            }
          }
        },
        "parameters": {
          "enrolmentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "query": {
          "type": "object",
          "additionalProperties": false,
          "properties": {}
        },
        "response": {
          "name": "LmsAdminApproveEnrolmentResponse",
          "projection": "authorized admin approval result; no raw contact/token/credential",
          "fields": [
            "documentId",
            "enrolmentStatus",
            "provisionedUser.documentId"
          ],
          "branchRules": "Separate RBAC; serialized existing pending lead"
        },
        "security": "admin session + admin::lms.enrolment.approve",
        "ownerPlan": "04-15",
        "routeFiles": [
          "apps/backend/src/lms/enrolment/admin-routes.ts"
        ],
        "httpTests": [
          "apps/backend/tests/lms-endpoints-approval.integration.test.ts",
          "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
        ],
        "testDisposition": "Deny Student/Tutor bearer, unauthorized admin; idempotence, rollback and remote-email conflict",
        "servedStatus": "proposed; not served by preparation",
        "errors": [
          400,
          401,
          403,
          404,
          409,
          429,
          503
        ],
        "controllerFile": "apps/backend/src/lms/enrolment/approve.ts",
        "handler": "directApprovalHandler"
      }
    ],
    "sourceHandlers": [
      {
        "path": "apps/web/src/app/api/auth/[...all]/route.ts",
        "rows": [],
        "disposition": "removed; existing identity sign-in boundary, no LMS auth route",
        "sha256": "362aab28efac00915d7556c52ca536bf9ff2e0f39f830e7bd7823d883cb4c32f"
      },
      {
        "path": "apps/web/src/app/api/image-grant/refresh/route.ts",
        "rows": [
          "10"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "5ae6301261e378e2c59b233c404c6d82915e92529c70b09ebef65a3d79738368"
      },
      {
        "path": "apps/web/src/app/api/image-proxy/route.ts",
        "rows": [
          "10"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "008ca3b980cbba85a2cd4553cce2a7528dee6fb2f8788d5f2384a10e8ebf6db3"
      },
      {
        "path": "apps/web/src/app/api/me/route.ts",
        "rows": [
          "01"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "33e56f6bfbe64e6a8d5ecc47e8c3c86c50f30d9e061e51b03bc1516d596ee821"
      },
      {
        "path": "apps/web/src/app/api/pdf-proxy/route.ts",
        "rows": [
          "10"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "acb6d7b41bdf3918c4fd0987673a328bca07587bb976b53255322e47a17423b3"
      },
      {
        "path": "apps/web/src/app/api/strapi/announcements/[documentId]/route.ts",
        "rows": [
          "07"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "4569b29fa18169f25fe498c0b0949f5617105b379700d03cee59f4f9881d60c7"
      },
      {
        "path": "apps/web/src/app/api/strapi/announcements/route.ts",
        "rows": [
          "06"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "6142bb04c6b7d13d3dbdb8a5e8d7094111d5171a8fe190005245f1c03d38095e"
      },
      {
        "path": "apps/web/src/app/api/strapi/available-campuses/route.ts",
        "rows": [
          "44"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "a8b20f3897ed9c6bbb8dca40eb4319ba0160834c639590e94d58ef88bf2e36d9"
      },
      {
        "path": "apps/web/src/app/api/strapi/available-classes/route.ts",
        "rows": [
          "45"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "f016f70bd854be6ceda075b79f4d552a172bb581705b4772e84faca4036222d1"
      },
      {
        "path": "apps/web/src/app/api/strapi/classes/[documentId]/route.ts",
        "rows": [
          "05"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "cdb4db170ea042a8318697bdcfc807199ea642b0b87a6e6cbf5f23ef55b35af4"
      },
      {
        "path": "apps/web/src/app/api/strapi/classes/route.ts",
        "rows": [
          "04"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "2faed8fcffa645887e9eb164ec40d23c4a12017e96872dfe6d2445fc9d793ed7"
      },
      {
        "path": "apps/web/src/app/api/strapi/enrolment/route.ts",
        "rows": [
          "46"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "2b42040303b3b9cda5f05a6d8e2d4b601b597dd5b90fcedef74d1fa6fafe502d"
      },
      {
        "path": "apps/web/src/app/api/strapi/kp-mastery/route.ts",
        "rows": [
          "27"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "1fe1fd2bd529253ec449a8bfdfc9381e23ab6a3e0b862afb6677a49cff5f1104"
      },
      {
        "path": "apps/web/src/app/api/strapi/lmsuser/me/route.ts",
        "rows": [
          "01",
          "02",
          "03"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "e6e823d4e086f8ccee443ddbd286f9fadc2db607a8e11f429d555b92394e2f00"
      },
      {
        "path": "apps/web/src/app/api/strapi/materials/[documentId]/route.ts",
        "rows": [
          "09"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "415c334f7842727b14cc56cd26dbf1e49c7fdb99f7157bd53ca05151863b883e"
      },
      {
        "path": "apps/web/src/app/api/strapi/materials/route.ts",
        "rows": [
          "08"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "e4f8e0a6ad7792661306cc3c6be62e86f7a3196a9e901318784c1c2bfdc4eae5"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/attempt/route.ts",
        "rows": [
          "21"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "915571b638425a40224bc740935c3c561f73d7f4989ef3085dd1e3973568f307"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/kp-cohort/route.ts",
        "rows": [
          "38"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "d536bc3aab00de9afb167de6005d83063d4c52d50ce8c84ce0b9267cfaf05b9e"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/preview/route.ts",
        "rows": [
          "36"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "018fcd5f5bc0d42c675561644cd962f444436a7ad4650d1b4738f0a1e5329086"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/result/route.ts",
        "rows": [
          "23"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "9afd70457b7c7c349d10df761cfee1cd92ce94c74ad5c3262964721c3fb6db90"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/score-stats/route.ts",
        "rows": [
          "37"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "dc0170961abdb179f5da807be7dde8a5f58b7123aa211b7170efc9dbfd64e83f"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/start/route.ts",
        "rows": [
          "20"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "d7b40a55cdf13650aed3132ae3c195afba844d1f94da74b964658248fd3c1df8"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/submit/route.ts",
        "rows": [
          "22"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "60612d662cc5f050a26280d924efe43fad4411167454e0cfb50bfa6183595757"
      },
      {
        "path": "apps/web/src/app/api/strapi/online-tests/route.ts",
        "rows": [
          "19"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "19577c6d4b54dfacf4967a1eb4bc2fea88dd2a8286bfc5825bd428452b67d407"
      },
      {
        "path": "apps/web/src/app/api/strapi/question-sets/by-subject/[subjectId]/practice/route.ts",
        "rows": [
          "25"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "5de52a41eaf2a75b80e85337abaf178c3bd6f7821488f16dcdb5bd95bfadb023"
      },
      {
        "path": "apps/web/src/app/api/strapi/question-sets/by-subject/[subjectId]/practice-submit/route.ts",
        "rows": [
          "26"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "c302692208d517b643283a025a5712de7e1606d95ff7dfc918e0cad3a1f06d97"
      },
      {
        "path": "apps/web/src/app/api/strapi/question-sets/route.ts",
        "rows": [
          "24"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "b96c7e073e0d944f21bcb03140128fa61b127a68be0c9f9d103437b815423ea6"
      },
      {
        "path": "apps/web/src/app/api/strapi/score-trend/route.ts",
        "rows": [
          "28"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "4f3390429f5d7117ea3e8f7d002965d5c8c96a61501617b3edc9f98dc62e002e"
      },
      {
        "path": "apps/web/src/app/api/strapi/subject-level-score-stats/route.ts",
        "rows": [
          "29"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "afdd6c1e38cec0657aafc40758cf94ce5eb8375f442bce7d1f1c29d3e08dbdbe"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework/[documentId]/route.ts",
        "rows": [
          "12"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "b8219323fe2bff5e2857740a41d62f401dce7d346bd6d98479849374b9a5c8d7"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework/route.ts",
        "rows": [
          "11"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "1938e21779d6a8310dfcb1328360b31aa03e43c7f9f99738b0018976aa997668"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-feed/route.ts",
        "rows": [
          "13"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "c68205955b5be4c4e10df747dcf58ac9f02d9f7936fd301e774494fe08140e76"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/generate-ai/route.ts",
        "rows": [
          "32"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "22676969e60adb2c06e1489c256a752fae998a6063378cb3bf24f36925520812"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/reset/route.ts",
        "rows": [
          "34"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "363778eb48378cc7f02f39367071cff6374ec3e43efe2ffab92902301ca53d6d"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/route.ts",
        "rows": [
          "15",
          "18"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "50458bd332b99a544cb83c1b1b8e5f7fd678b0487a43eb677f064860d8310543"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-submissions/counts/route.ts",
        "rows": [
          "30"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "9d23785a1ebd9c459debc60ddd77e8f67205b51572e803054ecc1991549beb84"
      },
      {
        "path": "apps/web/src/app/api/strapi/writing-homework-submissions/route.ts",
        "rows": [
          "14",
          "17"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "cace0556f1e23d9786e6a214b9624f7f66b949c28ec923dc18d160795a62adfb"
      },
      {
        "path": "apps/web/src/app/api/video-proxy/route.ts",
        "rows": [
          "10",
          "41",
          "42"
        ],
        "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
        "sha256": "2c51709ab41939f65399e7464e69484be0d45d3c93f75721bcb928045ea1824b"
      }
    ],
    "schemas": {
      "LmsLearnerProfileSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "contactPhone": {
            "type": "string"
          },
          "guardianName": {
            "type": "string"
          },
          "guardianEmail": {
            "type": "string"
          },
          "guardianPhone": {
            "type": "string"
          },
          "gender": {
            "type": "string",
            "enum": [
              "MALE",
              "FEMALE",
              "NON_BINARY",
              "PREFER_NOT_TO_SAY"
            ]
          },
          "dateOfBirth": {
            "type": "string",
            "format": "date"
          },
          "homeAddress": {
            "type": "string"
          },
          "daySchool": {
            "type": "string"
          },
          "daySchoolLevel": {
            "type": "string",
            "enum": [
              "Y1",
              "Y2",
              "Y3",
              "Y4",
              "Y5",
              "Y6",
              "Y7",
              "Y8",
              "Y9",
              "Y10",
              "Y11",
              "Y12"
            ]
          },
          "points": {
            "type": "integer"
          },
          "enrolmentSource": {
            "type": "string",
            "enum": [
              "ENROL",
              "MANUAL"
            ]
          },
          "campus": {
            "$ref": "#/components/schemas/LmsCampusSafe"
          }
        }
      },
      "LmsGetProfileResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "contactPhone": {
                "type": "string"
              },
              "guardianName": {
                "type": "string"
              },
              "guardianEmail": {
                "type": "string"
              },
              "guardianPhone": {
                "type": "string"
              },
              "gender": {
                "type": "string",
                "enum": [
                  "MALE",
                  "FEMALE",
                  "NON_BINARY",
                  "PREFER_NOT_TO_SAY"
                ]
              },
              "dateOfBirth": {
                "type": "string",
                "format": "date"
              },
              "homeAddress": {
                "type": "string"
              },
              "daySchool": {
                "type": "string"
              },
              "daySchoolLevel": {
                "type": "string",
                "enum": [
                  "Y1",
                  "Y2",
                  "Y3",
                  "Y4",
                  "Y5",
                  "Y6",
                  "Y7",
                  "Y8",
                  "Y9",
                  "Y10",
                  "Y11",
                  "Y12"
                ]
              },
              "points": {
                "type": "integer"
              },
              "enrolmentSource": {
                "type": "string",
                "enum": [
                  "ENROL",
                  "MANUAL"
                ]
              },
              "campus": {
                "$ref": "#/components/schemas/LmsCampusSafe"
              }
            }
          }
        }
      },
      "LmsUpdateProfileRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "contactPhone": {
                "type": "string",
                "maxLength": 120
              },
              "guardianName": {
                "type": "string",
                "maxLength": 120
              },
              "guardianEmail": {
                "type": "string",
                "maxLength": 254
              },
              "guardianPhone": {
                "type": "string",
                "maxLength": 120
              },
              "gender": {
                "enum": [
                  "MALE",
                  "FEMALE",
                  "NON_BINARY",
                  "PREFER_NOT_TO_SAY"
                ]
              },
              "dateOfBirth": {
                "type": "string",
                "format": "date"
              },
              "homeAddress": {
                "type": "string",
                "maxLength": 1000
              },
              "daySchool": {
                "type": "string",
                "maxLength": 120
              },
              "daySchoolLevel": {
                "enum": [
                  "Y1",
                  "Y2",
                  "Y3",
                  "Y4",
                  "Y5",
                  "Y6",
                  "Y7",
                  "Y8",
                  "Y9",
                  "Y10",
                  "Y11",
                  "Y12"
                ]
              }
            },
            "required": []
          }
        }
      },
      "LmsUpdateProfileResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "contactPhone": {
                "type": "string"
              },
              "guardianName": {
                "type": "string"
              },
              "guardianEmail": {
                "type": "string"
              },
              "guardianPhone": {
                "type": "string"
              },
              "gender": {
                "type": "string",
                "enum": [
                  "MALE",
                  "FEMALE",
                  "NON_BINARY",
                  "PREFER_NOT_TO_SAY"
                ]
              },
              "dateOfBirth": {
                "type": "string",
                "format": "date"
              },
              "homeAddress": {
                "type": "string"
              },
              "daySchool": {
                "type": "string"
              },
              "daySchoolLevel": {
                "type": "string",
                "enum": [
                  "Y1",
                  "Y2",
                  "Y3",
                  "Y4",
                  "Y5",
                  "Y6",
                  "Y7",
                  "Y8",
                  "Y9",
                  "Y10",
                  "Y11",
                  "Y12"
                ]
              },
              "points": {
                "type": "integer"
              },
              "enrolmentSource": {
                "type": "string",
                "enum": [
                  "ENROL",
                  "MANUAL"
                ]
              },
              "campus": {
                "$ref": "#/components/schemas/LmsCampusSafe"
              }
            }
          }
        }
      },
      "LmsClassSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "students": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsPersonSafe"
            }
          },
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "className": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "classDayTime": {
            "type": "string"
          },
          "zoomLink": {
            "type": "string"
          },
          "coverImage": {
            "$ref": "#/components/schemas/LmsFileSafe"
          },
          "subjectLevel": {
            "$ref": "#/components/schemas/LmsSubjectLevelSafe"
          },
          "academicPeriod": {
            "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
          },
          "modules": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsModuleSafe"
            }
          }
        }
      },
      "LmsListClassesResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "students": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsPersonSafe"
                  }
                },
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "className": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "classDayTime": {
                  "type": "string"
                },
                "zoomLink": {
                  "type": "string"
                },
                "coverImage": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                },
                "subjectLevel": {
                  "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                },
                "academicPeriod": {
                  "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
                },
                "modules": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsModuleSafe"
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetClassResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "students": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsPersonSafe"
                }
              },
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "className": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "classDayTime": {
                "type": "string"
              },
              "zoomLink": {
                "type": "string"
              },
              "coverImage": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "subjectLevel": {
                "$ref": "#/components/schemas/LmsSubjectLevelSafe"
              },
              "academicPeriod": {
                "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
              },
              "modules": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsModuleSafe"
                }
              }
            }
          }
        }
      },
      "LmsAnnouncementSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "body": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "targetAudience": {
            "type": "string",
            "enum": [
              "STUDENTS",
              "TUTORS",
              "ALL"
            ]
          },
          "image": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        }
      },
      "LmsListAnnouncementsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "body": {
                  "type": "string"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "targetAudience": {
                  "type": "string",
                  "enum": [
                    "STUDENTS",
                    "TUTORS",
                    "ALL"
                  ]
                },
                "image": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetAnnouncementResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "body": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "targetAudience": {
                "type": "string",
                "enum": [
                  "STUDENTS",
                  "TUTORS",
                  "ALL"
                ]
              },
              "image": {
                "$ref": "#/components/schemas/LmsFileSafe"
              }
            }
          }
        }
      },
      "LmsMaterialSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "pdf": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        }
      },
      "LmsListMaterialsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "pdf": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetMaterialResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "pdf": {
                "$ref": "#/components/schemas/LmsFileSafe"
              }
            }
          }
        }
      },
      "LmsWritingHomeworkSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "writingType": {
            "type": "string"
          },
          "promptText": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time"
          },
          "promptImage": {
            "$ref": "#/components/schemas/LmsFileSafe"
          },
          "criteria": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsCriterionSafe"
            }
          },
          "submissions": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            }
          }
        }
      },
      "LmsListWritingHomeworksResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "writingType": {
                  "type": "string"
                },
                "promptText": {
                  "type": "string"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "dueDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "promptImage": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                },
                "criteria": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsCriterionSafe"
                  }
                },
                "submissions": {
                  "type": "array",
                  "items": {
                    "anyOf": [
                      {
                        "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                      },
                      {
                        "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                      }
                    ]
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetWritingHomeworkResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "writingType": {
                "type": "string"
              },
              "promptText": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "dueDate": {
                "type": "string",
                "format": "date-time"
              },
              "promptImage": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "criteria": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsCriterionSafe"
                }
              },
              "submissions": {
                "type": "array",
                "items": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                    },
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                    }
                  ]
                }
              }
            }
          }
        }
      },
      "LmsGetWritingHomeworkFeedResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "writingType": {
                  "type": "string"
                },
                "promptText": {
                  "type": "string"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "dueDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "promptImage": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                },
                "criteria": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsCriterionSafe"
                  }
                },
                "submissions": {
                  "type": "array",
                  "items": {
                    "anyOf": [
                      {
                        "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                      },
                      {
                        "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                      }
                    ]
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsCreateWritingSubmissionRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "homeworkId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "submissionText": {
                "type": "string",
                "maxLength": 100000
              }
            },
            "required": [
              "homeworkId"
            ]
          }
        }
      },
      "LmsWritingSubmissionSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "submissionText": {
            "type": "string"
          },
          "submissionStatus": {
            "type": "string",
            "enum": [
              "DRAFT",
              "SUBMITTED"
            ]
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string"
          },
          "writingHomework": {
            "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
          }
        }
      },
      "LmsCreateWritingSubmissionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              }
            ]
          }
        }
      },
      "LmsUpdateWritingSubmissionRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "submissionText": {
                "type": "string",
                "maxLength": 100000
              }
            },
            "required": [
              "submissionText"
            ]
          }
        }
      },
      "LmsUpdateWritingSubmissionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              }
            ]
          }
        }
      },
      "LmsSubmitWritingSubmissionRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      },
      "LmsSubmitWritingSubmissionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              }
            ]
          }
        }
      },
      "LmsListWritingSubmissionsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                },
                {
                  "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                },
                {
                  "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
                }
              ]
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetWritingSubmissionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
              }
            ]
          }
        }
      },
      "LmsOnlineTestSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "testType": {
            "type": "string",
            "enum": [
              "MODULE",
              "ENTRANCE"
            ]
          },
          "deliveryMode": {
            "type": "string",
            "enum": [
              "ONLINE",
              "OFFLINE"
            ]
          },
          "durationSeconds": {
            "type": "integer"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time"
          },
          "passages": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
            }
          },
          "questions": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
            }
          }
        }
      },
      "LmsListOnlineTestsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "testType": {
                  "type": "string",
                  "enum": [
                    "MODULE",
                    "ENTRANCE"
                  ]
                },
                "deliveryMode": {
                  "type": "string",
                  "enum": [
                    "ONLINE",
                    "OFFLINE"
                  ]
                },
                "durationSeconds": {
                  "type": "integer"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "dueDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "passages": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
                  }
                },
                "questions": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsStartOnlineTestAttemptRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      },
      "LmsOnlineTestAttemptSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptStatus": {
            "type": "string",
            "enum": [
              "IN_PROGRESS",
              "SUBMITTED"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time"
          },
          "elapsedSeconds": {
            "type": "integer"
          },
          "answers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
            }
          }
        }
      },
      "LmsStartOnlineTestAttemptResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "attemptStatus": {
                "type": "string",
                "enum": [
                  "IN_PROGRESS",
                  "SUBMITTED"
                ]
              },
              "startedAt": {
                "type": "string",
                "format": "date-time"
              },
              "elapsedSeconds": {
                "type": "integer"
              },
              "answers": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
                }
              }
            }
          }
        }
      },
      "LmsSaveOnlineTestAttemptRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "answers": {
                "type": "array",
                "maxItems": 1000,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "questionId",
                    "selectedOptionIndices"
                  ],
                  "properties": {
                    "questionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "selectedOptionIndices": {
                      "type": "array",
                      "uniqueItems": true,
                      "items": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              }
            },
            "required": [
              "answers"
            ]
          }
        }
      },
      "LmsSaveOnlineTestAttemptResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "attemptStatus": {
                "type": "string",
                "enum": [
                  "IN_PROGRESS",
                  "SUBMITTED"
                ]
              },
              "startedAt": {
                "type": "string",
                "format": "date-time"
              },
              "elapsedSeconds": {
                "type": "integer"
              },
              "answers": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
                }
              }
            }
          }
        }
      },
      "LmsSubmitOnlineTestAttemptRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "answers": {
                "type": "array",
                "maxItems": 1000,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "questionId",
                    "selectedOptionIndices"
                  ],
                  "properties": {
                    "questionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "selectedOptionIndices": {
                      "type": "array",
                      "uniqueItems": true,
                      "items": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              }
            },
            "required": []
          }
        }
      },
      "LmsSubmitOnlineTestAttemptResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "$ref": "#/components/schemas/LmsOnlineTestAttemptSubmittedSafe"
          }
        }
      },
      "LmsGetOnlineTestResultResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "$ref": "#/components/schemas/LmsOnlineTestAttemptSubmittedSafe"
          }
        }
      },
      "LmsQuestionSetSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "subjectLevel": {
            "$ref": "#/components/schemas/LmsSubjectLevelSafe"
          },
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
            }
          }
        }
      },
      "LmsListQuestionSetsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                },
                "subjectLevel": {
                  "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                },
                "items": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetPracticeResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                },
                "subjectLevel": {
                  "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                },
                "items": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsCreatePracticeAttemptRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "requestId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128,
                "pattern": "^[A-Za-z0-9_-]+$"
              },
              "questionSetId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "itemId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "questionId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "selectedOptionIndices": {
                "type": "array",
                "uniqueItems": true,
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "required": [
              "requestId",
              "questionSetId",
              "itemId",
              "questionId",
              "selectedOptionIndices"
            ]
          }
        }
      },
      "LmsQuestionAttemptSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "isCorrect": {
            "type": "boolean"
          },
          "attemptedAt": {
            "type": "string",
            "format": "date-time"
          },
          "selectedOptionIndices": {
            "type": "array",
            "uniqueItems": true,
            "items": {
              "type": "integer",
              "minimum": 0
            }
          },
          "selectedOptionTexts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      },
      "LmsCreatePracticeAttemptResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "isCorrect": {
                "type": "boolean"
              },
              "attemptedAt": {
                "type": "string",
                "format": "date-time"
              },
              "selectedOptionIndices": {
                "type": "array",
                "uniqueItems": true,
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "selectedOptionTexts": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          }
        }
      },
      "LmsGetMasteryResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "mastery": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "knowledgePointId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "correct": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            }
          }
        }
      },
      "LmsGetScoreTrendResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "date": {
                  "type": "string"
                },
                "score": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "totalPoints": {
                  "type": [
                    "number",
                    "null"
                  ]
                }
              }
            }
          }
        }
      },
      "LmsGetSubjectLevelStatsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "subjectId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "levelId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "count": {
                "type": "integer",
                "minimum": 0
              },
              "meanScore": {
                "type": [
                  "number",
                  "null"
                ]
              }
            }
          }
        }
      },
      "LmsGetWritingSubmissionCountsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "submitted": {
                "type": "integer",
                "minimum": 0
              },
              "unreleased": {
                "type": "integer",
                "minimum": 0
              },
              "released": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      },
      "LmsUpdateWritingMarkingRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              },
              "tutorFeedback": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorCorrection": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorRubric": {
                "type": "array",
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "criterionId",
                    "points"
                  ],
                  "properties": {
                    "criterionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "points": {
                      "type": "number",
                      "minimum": 0
                    }
                  }
                }
              },
              "finalScore": {
                "type": "number",
                "minimum": 0
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      },
      "LmsUpdateWritingMarkingResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
              }
            ]
          }
        }
      },
      "LmsRequestWritingFeedbackRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      },
      "LmsRequestWritingFeedbackResponse": {
        "$ref": "#/components/schemas/LmsError"
      },
      "LmsGetLatestWritingFeedbackResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "documentId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "status": {
                    "type": "string"
                  },
                  "createdAt": {
                    "type": "string"
                  },
                  "completedAt": {
                    "type": "string"
                  }
                }
              },
              {
                "type": "null"
              }
            ]
          }
        }
      },
      "LmsResetWritingSubmissionRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      },
      "LmsResetWritingSubmissionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
              }
            ]
          }
        }
      },
      "LmsPublishWritingMarkRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      },
      "LmsPublishWritingMarkResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
              }
            ]
          }
        }
      },
      "LmsPreviewOnlineTestResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "$ref": "#/components/schemas/LmsOnlineTestTutorPreviewSafe"
          }
        }
      },
      "LmsGetTestScoreStatsResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "count": {
                  "type": "integer",
                  "minimum": 0
                },
                "meanScore": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "minScore": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "maxScore": {
                  "type": [
                    "number",
                    "null"
                  ]
                }
              }
            }
          }
        }
      },
      "LmsGetTestKpCohortResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "knowledgePointId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "correct": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                },
                "mastery": {
                  "type": [
                    "number",
                    "null"
                  ]
                }
              }
            }
          }
        }
      },
      "LmsModuleSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "moduleType": {
            "type": "string",
            "enum": [
              "LESSON",
              "TEST"
            ]
          },
          "assessmentType": {
            "type": "string",
            "enum": [
              "PRACTICE",
              "TERM",
              "MOCK"
            ]
          },
          "orderIndex": {
            "type": "integer"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "materials": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsMaterialSafe"
            }
          },
          "classRecordings": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsClassRecordingSafe"
            }
          },
          "homeworkVideos": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
            }
          },
          "writingHomeworks": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
            }
          },
          "onlineTests": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestSafe"
            }
          }
        }
      },
      "LmsListModulesResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "moduleType": {
                  "type": "string",
                  "enum": [
                    "LESSON",
                    "TEST"
                  ]
                },
                "assessmentType": {
                  "type": "string",
                  "enum": [
                    "PRACTICE",
                    "TERM",
                    "MOCK"
                  ]
                },
                "orderIndex": {
                  "type": "integer"
                },
                "startDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "endDate": {
                  "type": "string",
                  "format": "date-time"
                },
                "materials": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsMaterialSafe"
                  }
                },
                "classRecordings": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsClassRecordingSafe"
                  }
                },
                "homeworkVideos": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
                  }
                },
                "writingHomeworks": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
                  }
                },
                "onlineTests": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsOnlineTestSafe"
                  }
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsGetModuleResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "moduleType": {
                "type": "string",
                "enum": [
                  "LESSON",
                  "TEST"
                ]
              },
              "assessmentType": {
                "type": "string",
                "enum": [
                  "PRACTICE",
                  "TERM",
                  "MOCK"
                ]
              },
              "orderIndex": {
                "type": "integer"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "materials": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsMaterialSafe"
                }
              },
              "classRecordings": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsClassRecordingSafe"
                }
              },
              "homeworkVideos": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
                }
              },
              "writingHomeworks": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
                }
              },
              "onlineTests": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestSafe"
                }
              }
            }
          }
        }
      },
      "LmsClassRecordingSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "videoDuration": {
            "type": "integer"
          },
          "uploadDate": {
            "type": "string",
            "format": "date-time"
          },
          "uploadStatus": {
            "type": "string",
            "enum": [
              "PENDING",
              "UPLOADING",
              "READY",
              "FAILED"
            ]
          },
          "playbackUrl": {
            "type": "string",
            "format": "uri-reference"
          },
          "videoThumbnailUrl": {
            "type": "string",
            "format": "uri-reference"
          }
        }
      },
      "LmsGetClassRecordingResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "videoDuration": {
                "type": "integer"
              },
              "uploadDate": {
                "type": "string",
                "format": "date-time"
              },
              "uploadStatus": {
                "type": "string",
                "enum": [
                  "PENDING",
                  "UPLOADING",
                  "READY",
                  "FAILED"
                ]
              },
              "playbackUrl": {
                "type": "string",
                "format": "uri-reference"
              },
              "videoThumbnailUrl": {
                "type": "string",
                "format": "uri-reference"
              }
            }
          }
        }
      },
      "LmsHomeworkVideoSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "videoDuration": {
            "type": "integer"
          },
          "uploadDate": {
            "type": "string",
            "format": "date-time"
          },
          "uploadStatus": {
            "type": "string",
            "enum": [
              "PENDING",
              "UPLOADING",
              "READY",
              "FAILED"
            ]
          },
          "playbackUrl": {
            "type": "string",
            "format": "uri-reference"
          },
          "videoThumbnailUrl": {
            "type": "string",
            "format": "uri-reference"
          }
        }
      },
      "LmsGetHomeworkVideoResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "videoDuration": {
                "type": "integer"
              },
              "uploadDate": {
                "type": "string",
                "format": "date-time"
              },
              "uploadStatus": {
                "type": "string",
                "enum": [
                  "PENDING",
                  "UPLOADING",
                  "READY",
                  "FAILED"
                ]
              },
              "playbackUrl": {
                "type": "string",
                "format": "uri-reference"
              },
              "videoThumbnailUrl": {
                "type": "string",
                "format": "uri-reference"
              }
            }
          }
        }
      },
      "LmsMaterializeQuestionSetRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "attemptId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            },
            "required": [
              "attemptId"
            ]
          }
        }
      },
      "LmsMaterializeQuestionSetResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              },
              "subjectLevel": {
                "$ref": "#/components/schemas/LmsSubjectLevelSafe"
              },
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
                }
              }
            }
          }
        }
      },
      "LmsListPublicCampusesResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsListPublicClassesResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "className": {
                  "type": "string"
                },
                "campus": {
                  "type": "string"
                }
              }
            }
          },
          "meta": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "pagination": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "page": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageSize": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "pageCount": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "total": {
                    "type": "integer",
                    "minimum": 0
                  }
                },
                "required": [
                  "page",
                  "pageSize",
                  "pageCount",
                  "total"
                ]
              }
            }
          }
        }
      },
      "LmsCreateEnrolmentRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "firstName": {
                "type": "string",
                "maxLength": 120
              },
              "lastName": {
                "type": "string",
                "maxLength": 120
              },
              "contactEmail": {
                "type": "string",
                "format": "email",
                "maxLength": 254
              },
              "contactPhone": {
                "type": "string",
                "maxLength": 40
              },
              "guardianName": {
                "type": "string",
                "maxLength": 120
              },
              "guardianEmail": {
                "type": "string",
                "format": "email",
                "maxLength": 254
              },
              "guardianPhone": {
                "type": "string",
                "maxLength": 40
              },
              "campus": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            },
            "required": [
              "firstName",
              "lastName",
              "contactEmail",
              "campus"
            ]
          }
        }
      },
      "LmsCreateEnrolmentResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "accepted"
        ],
        "properties": {
          "accepted": {
            "const": true
          }
        }
      },
      "LmsAdminApproveEnrolmentRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      },
      "LmsAdminApproveEnrolmentResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "enrolmentStatus": {
                "type": "string"
              },
              "provisionedUser.documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "provisionedUser": {
                "$ref": "#/components/schemas/LmsPersonSafe"
              }
            }
          }
        }
      },
      "LmsPersonSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "displayName": {
            "type": "string"
          }
        }
      },
      "LmsFileSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "mime": {
            "type": "string"
          },
          "size": {
            "type": "number"
          },
          "downloadUrl": {
            "type": "string",
            "format": "uri-reference"
          }
        }
      },
      "LmsCriterionTierSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "points": {
            "type": "number"
          },
          "description": {
            "type": "string"
          }
        }
      },
      "LmsSubjectLevelSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "displayName": {
            "type": "string"
          },
          "subject": {
            "$ref": "#/components/schemas/LmsSubjectSafe"
          },
          "level": {
            "$ref": "#/components/schemas/LmsLevelSafe"
          }
        }
      },
      "LmsSubjectSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "displayOrder": {
            "type": "integer"
          }
        }
      },
      "LmsLevelSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "value": {
            "type": "integer"
          }
        }
      },
      "LmsCampusSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          }
        }
      },
      "LmsAcademicPeriodSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "year": {
            "type": "integer"
          },
          "periodType": {
            "type": "string"
          },
          "sequence": {
            "type": "integer"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "LmsOnlineTestQuestionSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "body": {
            "type": "string"
          },
          "points": {
            "type": "number"
          },
          "answerMode": {
            "enum": [
              "SINGLE",
              "MULTIPLE"
            ]
          },
          "order": {
            "type": "integer"
          },
          "images": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          },
          "passage": {
            "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
          },
          "options": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "text": {
                  "type": "string"
                },
                "image": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                }
              }
            }
          }
        }
      },
      "LmsOnlineTestPassageSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "body": {
            "type": "string"
          },
          "images": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      },
      "LmsOnlineTestAnswerSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "selectedOptionIndices": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0
            }
          },
          "selectedOptionTexts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "question": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            }
          }
        }
      },
      "LmsQuestionSetItemSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "order": {
            "type": "integer"
          },
          "addedAt": {
            "type": "string",
            "format": "date-time"
          },
          "resolvedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          },
          "masteryStreak": {
            "type": "integer"
          },
          "nextReviewAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          },
          "question": {
            "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
          }
        }
      },
      "LmsCriterionSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "tiers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsCriterionTierSafe"
            }
          }
        }
      },
      "LmsWritingSubmissionReleasedSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "submissionText": {
            "type": "string"
          },
          "submissionStatus": {
            "type": "string",
            "enum": [
              "DRAFT",
              "SUBMITTED"
            ]
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string"
          },
          "writingHomework": {
            "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
          },
          "tutorFeedback": {
            "type": [
              "string",
              "null"
            ]
          },
          "tutorCorrection": {
            "type": [
              "string",
              "null"
            ]
          },
          "markedAt": {
            "type": [
              "string",
              "null"
            ]
          },
          "tutorRubric": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "criterionId",
                "points"
              ],
              "properties": {
                "criterionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "points": {
                  "type": "number",
                  "minimum": 0
                }
              }
            }
          },
          "finalScore": {
            "type": [
              "number",
              "null"
            ]
          },
          "releasedAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "LmsWritingSubmissionTutorSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "student": {
            "$ref": "#/components/schemas/LmsPersonSafe"
          },
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "submissionText": {
            "type": "string"
          },
          "submissionStatus": {
            "type": "string",
            "enum": [
              "DRAFT",
              "SUBMITTED"
            ]
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string"
          },
          "writingHomework": {
            "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
          },
          "tutorFeedback": {
            "type": [
              "string",
              "null"
            ]
          },
          "tutorCorrection": {
            "type": [
              "string",
              "null"
            ]
          },
          "markedAt": {
            "type": [
              "string",
              "null"
            ]
          },
          "tutorRubric": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "criterionId",
                "points"
              ],
              "properties": {
                "criterionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "points": {
                  "type": "number",
                  "minimum": 0
                }
              }
            }
          },
          "finalScore": {
            "type": [
              "number",
              "null"
            ]
          },
          "releasedAt": {
            "type": "string",
            "format": "date-time"
          },
          "aiDraftFeedback": {
            "type": [
              "string",
              "null"
            ]
          },
          "aiDraftCorrection": {
            "type": [
              "string",
              "null"
            ]
          },
          "aiRequestedAt": {
            "type": [
              "string",
              "null"
            ]
          },
          "aiDraftRubric": {
            "type": [
              "array",
              "null"
            ],
            "items": {
              "type": "object"
            }
          },
          "published": {
            "type": "boolean"
          }
        }
      },
      "LmsOnlineTestQuestionSubmittedSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "body": {
            "type": "string"
          },
          "points": {
            "type": "number"
          },
          "answerMode": {
            "enum": [
              "SINGLE",
              "MULTIPLE"
            ]
          },
          "order": {
            "type": "integer"
          },
          "images": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          },
          "passage": {
            "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
          },
          "options": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "text": {
                  "type": "string"
                },
                "image": {
                  "$ref": "#/components/schemas/LmsFileSafe"
                },
                "isCorrect": {
                  "type": "boolean"
                }
              }
            }
          },
          "explanation": {
            "type": [
              "string",
              "null"
            ]
          }
        }
      },
      "LmsOnlineTestAnswerSubmittedSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "selectedOptionIndices": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0
            }
          },
          "selectedOptionTexts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "question": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            }
          },
          "isCorrect": {
            "type": "boolean"
          },
          "pointsAwarded": {
            "type": "number"
          },
          "correctOptionIndices": {
            "type": "array",
            "items": {
              "type": "integer"
            }
          },
          "correctOptionTexts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      },
      "LmsOnlineTestAttemptSubmittedSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptStatus": {
            "type": "string",
            "enum": [
              "IN_PROGRESS",
              "SUBMITTED"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time"
          },
          "elapsedSeconds": {
            "type": "integer"
          },
          "answers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestAnswerSubmittedSafe"
            }
          },
          "score": {
            "type": "number"
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          },
          "analysis": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "questionId": {
                  "type": "string"
                },
                "selectedOptionIndices": {
                  "type": "array",
                  "items": {
                    "type": "integer"
                  }
                },
                "correctOptionIndices": {
                  "type": "array",
                  "items": {
                    "type": "integer"
                  }
                },
                "pointsAwarded": {
                  "type": "number"
                },
                "isCorrect": {
                  "type": "boolean"
                },
                "explanation": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "knowledgePoints": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "properties": {
                      "documentId": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string"
                      },
                      "title": {
                        "type": "string"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      "LmsError": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "data": {
            "type": "null"
          },
          "error": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "status": {
                "type": "integer"
              },
              "name": {
                "type": "string"
              },
              "message": {
                "type": "string"
              },
              "details": {
                "type": "object"
              }
            },
            "required": [
              "status",
              "name",
              "message"
            ]
          }
        },
        "required": [
          "data",
          "error"
        ]
      },
      "LmsOnlineTestTutorPreviewSafe": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "testType": {
            "type": "string",
            "enum": [
              "MODULE",
              "ENTRANCE"
            ]
          },
          "deliveryMode": {
            "type": "string",
            "enum": [
              "ONLINE",
              "OFFLINE"
            ]
          },
          "durationSeconds": {
            "type": "integer"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time"
          },
          "passages": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
            }
          },
          "questions": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestQuestionSubmittedSafe"
            }
          }
        }
      }
    }
  },
  "operationCoverageDigest": "bdeee06de2bc49471982e5f542f248079907981fca45225ad034c1951323131e",
  "approval": {
    "operator": "vanbui",
    "date": "2026-11-09",
    "decision": "APPROVE",
    "wholeBatch": true,
    "recordDigestsConfirmed": {
      "docs/contract-gaps/lms-endpoint-contract.md": "0303f2860ec8f1b34a46d43905c69b78a77b530145692c7c5ea7411ea54a5c51",
      "docs/contract-gaps/lms-endpoint-scope-media.md": "c9bb9821449189d7d8943bd56a289be3075ea4162aaf8ab18d9072eee5f44a00",
      "docs/contract-gaps/lms-writing-transitions.md": "b2ea36f59727c4f336de39dda6116e80744297e7d714bb63b3a9d76713de1dd5",
      "docs/contract-gaps/lms-attempt-grading.md": "cdaa95bd0fd400a4880df13cd4f26a5dd5d879cc3e21a8e1db751503fb577bcf",
      "docs/contract-gaps/lms-practice-progress-api.md": "af0dbbe66860b975e756e65a2ef272bf37aada1c29fc12faf37dc6c2744c50aa",
      "docs/contract-gaps/lms-public-enrolment-api.md": "de3e499ff4b71ef0e3c6daa89fa7d6d0b4f151ea9b5a0b4eb0538be91e63c11a",
      "docs/contract-gaps/lms-endpoint-verification.md": "0b5959c22ce67f931ae9efb9e628df4b967a7c6524b7ed80ec36fbe6c2d88e9f"
    }
  },
  "progress": [
    {
      "sequence": 1,
      "plan": "04-02",
      "task": 1,
      "status": "completed",
      "parent": "835f16fd2bd3a51b4ac9e18e49965facf58709be",
      "revision": "a795afe38eede3993097e1b29bfaffac937d9fc8",
      "files": {
        "apps/backend/src/lms/scope/filters.ts": {
          "before": "338488ec1392e17bbeecc063c0927c60a30a6af690ff3172996c581f5789f53d",
          "after": "00a985bf5c8c064cdbde2aff401813bda1ed2604688aa1d1f4073151bf9f7c63"
        },
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "c478f344d29920619173ef84d36030f825de5291acf8cd8cfbc40e30b8fb3dd9",
          "after": "3863ce9d8ad6a5b7c8032b39aedb18a23554358eae970a2b0d8edaf1e73c4cbd"
        },
        "apps/backend/src/lms/scope/projection.ts": {
          "before": "f0532dad5ca0ed7ca58e3399f12dd11afaa0d43884e0470bccdad4d6b93b0888",
          "after": "92d65575affe79a12dd284c747b8b171ecb35f80a50429cd9bf49552b5f9afd2"
        },
        "apps/backend/src/policies/lms-record-scope.ts": {
          "before": "9df2b245cfd212b3bf585498b117ed92d93f026b8972c5ceb89692928190f3e3",
          "after": "415c62f4d0f51550af2730eb1ad9afb559b171ffedc22758bf53645acf19ac75"
        },
        "apps/backend/tests/lms-record-scope.unit.test.ts": {
          "before": "858cd2009511b908ab17816affa6d5318dc0b42161befb67ea1436456e718012",
          "after": "91fdc47969b1feceabc25007e340e5589ce6e30fc752fc459674938d76b4d743"
        }
      },
      "diffSha256": "5fb6ec2ce9d2a7d652d235ee46e24b571a1f35ac5875e7aae4977ab925a0c9a7",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Adds student/tutor module, class-recording and homework-video entity rules and module filters bound to their own route parameter and UID, the materialise target derived only from the admitted owner's submitted attempt and its single valid class or entrance chain, and retry-aware submit predicates; all deny on missing, foreign or inconsistent parents. Projection maps the three media resources, drops provider references from video summaries and adds the namespaced file download link. No route, grant or descriptor is activated; 31 targeted tests and both type checks pass.",
        "diffSha256": "5fb6ec2ce9d2a7d652d235ee46e24b571a1f35ac5875e7aae4977ab925a0c9a7"
      }
    },
    {
      "sequence": 2,
      "plan": "04-02",
      "task": 2,
      "status": "completed",
      "parent": "0021e7d8a7568987c3a4ce2dce2f9e4196b3df5f",
      "revision": "84c71d048630e4517fea3f2d6ff062b57d4bffa8",
      "files": {
        "apps/backend/src/lms/http/schemas.ts": {
          "before": null,
          "after": "502354379c24bf3d684869e48b8a7c2108fc702d082eff8679ef6cbead88d3c4"
        },
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "cfc282bcb4f1fb41f3ad073df2a3dbc94f1ac39ffd6a14be3d6b375999fdb5c6",
          "after": "54262ca59515595c2c70d644233340653d23f0b80f0516666360d745c8243cf0"
        },
        "docs/references/specification.json": {
          "before": "7bd3d7bf8913048fa3e48a473a8b983d0501facbb421a5129718faf93625ef23",
          "after": "70c95b36a0f0a4666b10492ce08e7794e4e178b3136b791b19ebd0ca2ee13bf9"
        },
        "scripts/lms/check-phase4-contract.mjs": {
          "before": null,
          "after": "cfd66dfa05bb73eed941cf470a81dd676176f021361f5afa6952180fec21c77b"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": null,
          "after": "be36e65fbd87b7d317c5c3b46084fa087eaf378aeaece2f95908c5715e333f38"
        }
      },
      "diffSha256": "3922445402b611bcc1ec341f9f39710b559bf86b217e02532f2f24d398a1f5fd",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Appends 42 LMS paths and 93 named schemas to specification.json as a pure byte insertion (every existing path, schema, security scheme and metadata byte unchanged), regenerates the CSRM types additively (api:check clean), adds strict non-coercing shared input validators for every approved operation and the bidirectional contract drift check (23 tests; --contract verifies 47 operations and 93 schemas). No route or grant is served yet.",
        "diffSha256": "3922445402b611bcc1ec341f9f39710b559bf86b217e02532f2f24d398a1f5fd"
      }
    },
    {
      "sequence": 3,
      "plan": "04-02",
      "task": 3,
      "status": "completed",
      "parent": "ee7784fd0574144e4c99fd22545a136d48b31f95",
      "revision": "59ff5d671e7cbe08940a123be904c68d6cd34ec9",
      "files": {
        "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": {
          "before": "b45e111882a977e2a2ef075ea85301ad7457a8b7a787e95d36c57df546475889",
          "after": "56c3cfb4f6c736054b13da668836261cada1db36cb4f2370f1fff41cd9dfd200"
        },
        "apps/backend/src/bootstrap/seed-lms-data.ts": {
          "before": "4922be8f5d2452e3018413da59247e13178f76066653e1f7834c3a548cba0300",
          "after": "831a86b426b9bfeaec32a29d73e434cea9aa25073909fbe4adad7a19a5d04d1c"
        },
        "apps/backend/src/lms/scope/operations.ts": {
          "before": "fa08cabe0cc92dd502379843d1aee9b6f2b01df4490e3cd85529c2c8f9437210",
          "after": "eeb011e0ebee7a60ba93fca3b95725342c736dfc8be5b56fe8ae3babbac8a400"
        },
        "apps/backend/tests/lms-domain-boot.integration.test.ts": {
          "before": "a5b5ac6517ab941ce8da07408e62a67a08f24a7e4dc83cc1fde65ab5523dbe5e",
          "after": "34af13efa353db17eca06bd8851d1327320f55e8a78a9065954d08aa2ebc585c"
        },
        "apps/backend/tests/lms-domain-seeds.integration.test.ts": {
          "before": "dffaad5e7ccbccefb2da247b96f7ec822a19ee34f417516a02e419ad7ed35c55",
          "after": "54579dea50b198fd46422f1c7c3594b2148e6f50cbeb69ceda417dab7b488937"
        },
        "apps/backend/tests/lms-record-scope.unit.test.ts": {
          "before": "91fdc47969b1feceabc25007e340e5589ce6e30fc752fc459674938d76b4d743",
          "after": "07f12fc660d98f24e5fcda48b14253876ad69bfddc6e26128ef4c4c51504b287"
        }
      },
      "diffSha256": "e9a719182943167a1178c817fe5dfe8c8d92f38452f484b2fe33501d9dddeed3",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Activates 43 LMS FunctionAPIs (Roles 2, Functions 15 unchanged): adds the five approved module/playback/materialise APIs, corrects the LMS access key to GET:/api/v1/me/access with an in-place seed upgrade that keeps the grant identity, registers the matching scope descriptors and points dedicated submit operations at the retry-aware rules. The CSRM catalogue and platform access route are untouched (FunctionAPI url is not unique and grants are application-scoped). 63 targeted tests pass, 3 PostgreSQL-gated skipped, both type checks pass.",
        "diffSha256": "e9a719182943167a1178c817fe5dfe8c8d92f38452f484b2fe33501d9dddeed3"
      }
    },
    {
      "sequence": 4,
      "plan": "04-02",
      "task": 4,
      "status": "completed",
      "parent": "25d47496525d9ae2d6bbcdde78016142718ae58c",
      "revision": "8aee088306725580ed223b7059a2444c43781ae5",
      "files": {
        "apps/backend/tests/contract-catalogue.integration.test.ts": {
          "before": "dae95a8dcb15ceeae115c93f162aaf907656bd2cf1dedf7d4784f3ee86fa38e1",
          "after": "f2bfa30380ffea36c9f1709546d5681c7a481035e34b02e881e45dd587c8c5d0"
        },
        "apps/backend/tests/lms-transport-contract.unit.test.ts": {
          "before": "29e0ead7ebf8eb79570db025af9539caaa5936714ea649388f7093f2833b8a48",
          "after": "582577df67def64f797a8221b313f4d4369876f6be38f8d2b9d9672dac25a1d5"
        },
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "b1794afb847cee61f974f6ebf20ee6dfd5f2fd4c459f7890b755067681e01729",
          "after": "01e20df8ef6b983fb54b209ab05b7b610855cdff0b5a2fd7bd4b2d93f403ba15"
        },
        "docs/references/served-operations.json": {
          "before": "df76bcffd0fc66d585e345bdab29d1f319c68c7df274f2cab82c56e5f1a726be",
          "after": "4dd63f10da15794818ce4ee7149a5f97aaf7091675f9a46b60d5df664090c8e7"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": "be36e65fbd87b7d317c5c3b46084fa087eaf378aeaece2f95908c5715e333f38",
          "after": "c673af020c6d2fad3e29ff869eeafb136aa90b0a443fbe9ca3d9fcc1953f417f"
        }
      },
      "diffSha256": "d37763253fcb5d191ec2fcd6658f1474f065fa1962f88c5a057f53b4b4720986",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Amendment 1: the served-operations, contract-catalogue and LMS transport tests and the drift-check test now grade the Phase 4 delta from the approved ledger in lms-endpoint-contract.md. Unmounted ledger rows are spec-only with their owner plan; mounted LMS routes must match their ledger FunctionAPI, operationId and security; exactly the three approved public operations declare no bearer; unapproved LMS operations still fail. The CSRM bearer count 129, the existing-contract digest and all CSRM/SCIM assertions are unchanged. The served-operations inventory gains only the 46 pending rows and its timestamp. 51/51 integration and 23/23 drift-check tests pass.",
        "diffSha256": "d37763253fcb5d191ec2fcd6658f1474f065fa1962f88c5a057f53b4b4720986"
      }
    },
    {
      "sequence": 5,
      "plan": "04-03",
      "task": 1,
      "status": "completed",
      "parent": "df0f50b1e99e39b7267645710416e9e0e8fafc26",
      "revision": "06e6a20f0b33fcdb8cb137131c3d5fbbaa6a6c31",
      "files": {
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": {
          "before": null,
          "after": "6701c51a1e314ed5d333384369de2244e771c439c452e90305493a7f50359e08"
        },
        "apps/backend/tests/lms-domain-boot.integration.test.ts": {
          "before": "34af13efa353db17eca06bd8851d1327320f55e8a78a9065954d08aa2ebc585c",
          "after": "938021640cc157b2f0acc3330f0d92226386836b1c03de9ce4d4732f18a12e80"
        },
        "apps/backend/tests/lms-domain-model.unit.test.ts": {
          "before": "165f8207412f5701d235a5c50fa53906cb8eb83f4dab0f7e5174409ed78e027c",
          "after": "ff3a86dc4fcc9bc5f46ffd5e2a7d716efd3ad7fa7643333b5a9b444ba78aef14"
        },
        "apps/backend/tests/lms-domain-reference.integration.test.ts": {
          "before": "a67e1c662662d167d8bba657cc89e3bd750134b07c8acf513e0f9e39d5145b93",
          "after": "0a2193c21e25ec53d2ff5234beac2afe4869805fd21f922fc11fd9ded18abb41"
        }
      },
      "diffSha256": "bcf5e92c64182f61e59f93ad9b53e4e896fd138afd088a74283828dce1d1bef8",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Replaces the Phase 3 no-route assertions in the model, boot and reference tests with exact allowlists from the approved ledger (route file, handler, idambox-keycloak strategy, app-enabled, function-api with application lms and the exact operation, lms-record-scope); generic CRUD, unknown owners or handlers, any dropped or cross-application policy, and the admin route on the content API are refused, and only the three public rows may omit bearer admission. Adds the disposable HTTP runtime with locally signed bearer tokens, network forbidden, provisioning and the development identity bridge off; it links the fixed D-27 subjects in its own database. Proves 401 without a credential, 403 for an invalid one, cross-application refusal both ways and 404 for generic CRUD. 63 pass, 3 PostgreSQL-gated skipped.",
        "diffSha256": "bcf5e92c64182f61e59f93ad9b53e4e896fd138afd088a74283828dce1d1bef8"
      }
    },
    {
      "sequence": 6,
      "plan": "04-03",
      "task": 2,
      "status": "completed",
      "parent": "c17a917b6465278b70a4f0b332b8f984908ffb2c",
      "revision": "f30bd64708bbb234498e65dd0e69190f7c565559",
      "files": {
        "apps/backend/src/api/lms-class/controllers/academic.ts": {
          "before": null,
          "after": "6c0adc96401ba3c646bae9b93cfaa3cf2abbcee982d1fdf7dbb7164004c1dc6d"
        },
        "apps/backend/src/api/lms-class/routes/academic.ts": {
          "before": null,
          "after": "0ed94c9266fc3e70381889c836607a8d05a36a8f45dca804d4ea30470fe841a2"
        },
        "apps/backend/src/lms/http/academic.ts": {
          "before": null,
          "after": "4b3419d4289c35d6f6c56633104360143fe66f79545b874d61b64293d9f6e596"
        },
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts": {
          "before": null,
          "after": "85802d731cc2d083baa4ffa3e428075f69fc53db55b7f90af8e950f3df7a2788"
        }
      },
      "diffSha256": "8ed65eb5cdc713f14a5a3845424e74474cf616ce9afffb7499b91814546c40f4",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Serves GET/PUT /api/v1/lms/me/profile, GET /api/v1/lms/classes(/{classId}) and GET /api/v1/lms/modules(/{moduleId}) through an explicit router with idambox-keycloak, idambox-app-enabled(lms), idambox-function-api(lms, exact operation) and lms-record-scope. Handlers use only the policy's admitted decision for this exact operation, re-evaluate branches per row, filter before count and pagination, refuse arbitrary populate/filters/sort and out-of-range paging, write only descriptor-writable profile fields inside a transaction with ownership re-read, and answer 403 for foreign, malformed or missing class/module records without disclosure. Router positional captures are removed before strict validation. 7/7 HTTP tests pass, including foreign class/module refusal, forged profile fields, birthright-only Student without classes, cross-application tokens and missing/invalid/expired bearer.",
        "diffSha256": "8ed65eb5cdc713f14a5a3845424e74474cf616ce9afffb7499b91814546c40f4"
      }
    },
    {
      "sequence": 7,
      "plan": "04-03",
      "task": 3,
      "status": "completed",
      "parent": "0c2657670acdb4f9b2c23d4d048d7d684f93cc45",
      "revision": "cddef1c85c72cd531634a032c55dda283c317d14",
      "files": {
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "3863ce9d8ad6a5b7c8032b39aedb18a23554358eae970a2b0d8edaf1e73c4cbd",
          "after": "0800266a8d9b27d320dcda8e23205493595dec5a882c7236e83098146812d822"
        },
        "apps/backend/src/lms/scope/projection.ts": {
          "before": "92d65575affe79a12dd284c747b8b171ecb35f80a50429cd9bf49552b5f9afd2",
          "after": "2ddc834460cfc3a394ebafe94dcc32d926e8935c183941f013f07e67ddeb0385"
        },
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts": {
          "before": "85802d731cc2d083baa4ffa3e428075f69fc53db55b7f90af8e950f3df7a2788",
          "after": "b7c3b123b75b3cf009548b710794c61b47ffb9e642824d2d43ef44cf57c1ba36"
        },
        "docs/references/served-operations.json": {
          "before": "4dd63f10da15794818ce4ee7149a5f97aaf7091675f9a46b60d5df664090c8e7",
          "after": "94a429359b6f09424441fd867730fe2fc8d6d625a00702fa618dba1372838faa"
        }
      },
      "diffSha256": "e0661ee924ae0cf46ac4c1ca2b8dd08e754e311b1390505d4325928300236536",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Tightens scope: module, recording and homework-video rules now also refuse malformed module or class ids, and the attempt projector keeps only the Student branch when the caller owns the attempt (P4-08: a Tutor's own work keeps the Student projection). Expands the academic HTTP suite with nested projection, pagination and membership-change coverage. Regenerates served-operations.json: six LMS operations served and graded against the LMS catalogue, 39 still pending with their owner plans. 45/45 academic, scope and projection tests and 13/13 served-operations tests pass.",
        "diffSha256": "e0661ee924ae0cf46ac4c1ca2b8dd08e754e311b1390505d4325928300236536"
      }
    },
    {
      "sequence": 8,
      "plan": "04-03",
      "task": 4,
      "status": "completed",
      "parent": "184a068cad2b2ef06493bfe4e0ce8a2bf2aff7d3",
      "revision": "4b3a8d8c917a2d972d18a3f653f88713510c1bbf",
      "files": {
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "01e20df8ef6b983fb54b209ab05b7b610855cdff0b5a2fd7bd4b2d93f403ba15",
          "after": "a5217f71dc56a7a2fb72c40f17e5fb6c68a258a90b842cb95a0c8fad72d9d9eb"
        },
        "docs/references/served-operations.json": {
          "before": "94a429359b6f09424441fd867730fe2fc8d6d625a00702fa618dba1372838faa",
          "after": "f7d021162745bb63bfd6eb330f1cf7f292cc89a2b44c9ab0c03bab683d2ccafc"
        }
      },
      "diffSha256": "f91bb246fdc847564e6d458944e686c83ff2e56ddd09916a61d5080178ad27de",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Amendment 2: the served-operations test writes mounted /api/v1/lms routes to lms.served and pending ledger rows to lms.specOnly, with unchanged grading and problem codes, and a new test proves served/specOnly hold no LMS rows and the lms section covers exactly the ledger. Regenerated against a live Strapi: every pre-Phase-4 array (served, unserved, uncatalogued, pluginRoutes, specOnly, collisions, probes) equals its baseline content; lms holds 6 served and 39 pending rows. 253/253 served-operations, authorization-matrix, transport-identity and contract-catalogue tests pass with the matrix test, its fixture and the transport test unchanged.",
        "diffSha256": "f91bb246fdc847564e6d458944e686c83ff2e56ddd09916a61d5080178ad27de"
      }
    },
    {
      "sequence": 9,
      "plan": "04-04",
      "task": 1,
      "status": "completed",
      "parent": "b87da8a5879a85e529960dcab45ecd947a4da193",
      "revision": "cc3914ca2e5e77d5478f333a258657345fb3c2fc",
      "files": {
        "apps/backend/src/api/lms-announcement/controllers/announcements.ts": {
          "before": null,
          "after": "61e0e73b3599af880adbef94ac3fcde149c5cebdbcdd446575b4baa1de887a08"
        },
        "apps/backend/src/api/lms-announcement/routes/announcements.ts": {
          "before": null,
          "after": "62f63f53e0a7243731b180242c42db3e566d8263b4b669d42526cc720d242dae"
        },
        "apps/backend/src/lms/http/announcements.ts": {
          "before": null,
          "after": "f62d9467b6156bb9e9fc83f0be709ea05f8c411b869645836fafb722d10a3d7b"
        },
        "apps/backend/tests/lms-endpoints-content.integration.test.ts": {
          "before": null,
          "after": "f6ff4478732560ca8494d351444faa505dbdf8b24e1ded8012166a756d837808"
        }
      },
      "diffSha256": "26069827a17b9b6a048d13e5c1d90bdb47eefdec5388f6844ee09cb1af77dea3",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Announcement list and detail serve only class- and audience-permitted, currently open records; hidden or unknown ids are refused with 403 and no side effects; images return namespaced file references without storage metadata.",
        "diffSha256": "26069827a17b9b6a048d13e5c1d90bdb47eefdec5388f6844ee09cb1af77dea3"
      }
    },
    {
      "sequence": 10,
      "plan": "04-04",
      "task": 2,
      "status": "completed",
      "parent": "9059986966b36e954e20aa84399e2b7308648c0f",
      "revision": "fc79618301b78f450913887424e4da9d0c9829b5",
      "files": {
        "apps/backend/src/api/lms-material/controllers/materials.ts": {
          "before": null,
          "after": "753a4b8ce3c454d60a86c2e023f80f932640e5636c31a993cfa6396a707f8a71"
        },
        "apps/backend/src/api/lms-material/routes/materials.ts": {
          "before": null,
          "after": "2dfe64a77bf042825decc486ebb39ab939972599708c19fb0d926641b1da5011"
        },
        "apps/backend/src/lms/http/materials.ts": {
          "before": null,
          "after": "4ac659d9fdf92759c1fe7d04fc81055fb8e87891b1f2b88ac790fcd1f5bf8233"
        },
        "apps/backend/tests/lms-endpoints-content.integration.test.ts": {
          "before": "f6ff4478732560ca8494d351444faa505dbdf8b24e1ded8012166a756d837808",
          "after": "da872af62c94359db64221b2ab4de60a94d6bce6eaf8a203b982b76b64c9973b"
        },
        "docs/references/served-operations.json": {
          "before": "f7d021162745bb63bfd6eb330f1cf7f292cc89a2b44c9ab0c03bab683d2ccafc",
          "after": "717f600506d76752b80216c9022e748ad3eb4e0c600f71e95652ed27603f94e7"
        }
      },
      "diffSha256": "90e1ad56ef4a407a8af24fde40fe064e140031da599d62de2fd27d49a2dd6db4",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "acceptedBehavior": "Material list and detail serve only records whose module belongs to a class the caller studies or tutors; orphan or foreign chains are refused with 403 and no side effects; PDFs return namespaced file references; no authoring route; inventory lists 10 served LMS operations.",
        "diffSha256": "90e1ad56ef4a407a8af24fde40fe064e140031da599d62de2fd27d49a2dd6db4"
      }
    },
    {
      "sequence": 11,
      "plan": "04-05",
      "task": 1,
      "status": "completed",
      "parent": "8c4712396782d5ba96ac97681cc0725bc948a33e",
      "revision": "d2b7e04799a8038fd86dfbda684a45c5dbce3549",
      "files": {
        "apps/backend/src/api/lms-material/controllers/private-files.ts": {
          "before": null,
          "after": "ec1105090c54f1a8950bf496d1c20b0c1fc58721cbbb4f8278cd71b5af7f3fcf"
        },
        "apps/backend/src/api/lms-material/routes/private-files.ts": {
          "before": null,
          "after": "865916f744009d25c407d9226686406b804174ef92f6dad382c5a006405290c7"
        },
        "apps/backend/src/lms/media/file-owners.ts": {
          "before": null,
          "after": "2e39e3cf2a14ffda1af49bf01b730f258eb1e6d5f7cc358d4317bfd9ab07b631"
        },
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "0800266a8d9b27d320dcda8e23205493595dec5a882c7236e83098146812d822",
          "after": "fd6d9943713d5dfef05d8438726c91435d30404dd27ec5ae195d4f5db81af1b1"
        },
        "apps/backend/tests/lms-endpoints-media.integration.test.ts": {
          "before": null,
          "after": "22c21e52b872a74eea9d4c9102d889bb8aacc95d6ae96b553a8c419e5bf529db"
        }
      },
      "diffSha256": "962c45f06a854c9b75dd2ed31e77cfe09576ce259632766d0f62a668370ae988",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "GET files/{fileId} resolves the upload to a class, announcement, module-content, homework, question, passage or option-component owner the caller may read before any storage call; refusals never reach storage; bytes are read through the namespace-bound port within the size bound and sent with the shared no-store, nosniff and sandbox headers; no LMS content digest exists to verify.",
        "diffSha256": "962c45f06a854c9b75dd2ed31e77cfe09576ce259632766d0f62a668370ae988"
      }
    },
    {
      "sequence": 12,
      "plan": "04-05",
      "task": 2,
      "status": "completed",
      "parent": "b9d0687f43ab7ebacaf5b1ce202150985476d0d2",
      "revision": "8b8f6f2618a9ef15e857eddd5a8fd13dc6e16676",
      "files": {
        "apps/backend/src/api/lms-class-recording/controllers/playback.ts": {
          "before": null,
          "after": "4734f8d0d8f528649a01c39fbab17750f5a8892430425a05267e95576670ad50"
        },
        "apps/backend/src/api/lms-class-recording/routes/playback.ts": {
          "before": null,
          "after": "be114b82d2bd85bbd4ae78511134c1869be9539fa3fc27e4b65ac001aabe32fd"
        },
        "apps/backend/src/lms/media/playback.ts": {
          "before": null,
          "after": "3735991197852a71cbbe9ba2bed79c5f9174ad4d22c24a35d0dc6523ca8623bd"
        },
        "apps/backend/src/lms/media/video-provider.ts": {
          "before": null,
          "after": "c6bfbf06f553357350b10263b1ae0650ab265ecdf159882619347923b20766e9"
        },
        "apps/backend/tests/lms-endpoints-media.integration.test.ts": {
          "before": "22c21e52b872a74eea9d4c9102d889bb8aacc95d6ae96b553a8c419e5bf529db",
          "after": "df42258fd652e1d7f8fc50e6bccbcc9ad07dcfef25a4d0bdafa4d48ab6bd0c10"
        },
        "docs/references/served-operations.json": {
          "before": "717f600506d76752b80216c9022e748ad3eb4e0c600f71e95652ed27603f94e7",
          "after": "72641f44f4f612ed92de86046a8944962d390f9b1d30ebc1722cb7a93161898b"
        }
      },
      "diffSha256": "1392937b2477c8e5162e6d2855661671b29aec94235f6984dcf76c1900310f96",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Class recording and homework video playback resolve the complete module-to-class chain and current membership before any provider call; the default provider is closed unavailable without explicit server configuration; responses carry only the safe projection with a bounded HTTPS media URL; inventory lists 13 served LMS operations.",
        "diffSha256": "1392937b2477c8e5162e6d2855661671b29aec94235f6984dcf76c1900310f96"
      }
    },
    {
      "sequence": 13,
      "plan": "04-05",
      "task": 3,
      "status": "completed",
      "parent": "5aef91dd322c5932f2572479b560aef7efe11375",
      "revision": "4262fe0e0f40aa80cb326896f891a1d6d613ec7f",
      "files": {
        "apps/backend/tests/lms-domain-content.integration.test.ts": {
          "before": "2ebb419edf376acd1bd643a32caf44cfe42f1d543c4e55fc12266b1052cefd4d",
          "after": "ef4c81b8dfe705c7f8965f4b1f94190898fa50a70fa64807ee7a9537e940e1e5"
        }
      },
      "diffSha256": "11e5a8179d89b07bd5a073f61840f3ee403163e36f3578d25d0d54c2215e685e",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Amendment 3: the Phase 3 video-type guard admits exactly content-types/lms-class-recording/schema.json plus the reviewed controllers/playback.ts and routes/playback.ts in lms-class-recording; lms-homework-video stays schema-only, and any other file in either directory still fails. 14/14 lms-domain-content tests pass with LMS on and off (2 PostgreSQL-gated skipped). No production code, spec, catalogue or inventory change.",
        "diffSha256": "11e5a8179d89b07bd5a073f61840f3ee403163e36f3578d25d0d54c2215e685e"
      }
    },
    {
      "sequence": 14,
      "plan": "04-06",
      "task": 1,
      "status": "completed",
      "parent": "c3f2150fe8edbf7af7a28817c93b4ea19429ddb0",
      "revision": "ad05707fe4a3f9f158560c73507611231f822006",
      "files": {
        "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts": {
          "before": null,
          "after": "db7365bbff7c354bbf56ccccb1d5edb82a126297084e682a7efc810ee8e7bf03"
        },
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts": {
          "before": null,
          "after": "920561a5a9b7248c712339827957142a42b014dfc71a5229246d8d19598edd42"
        },
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "fd6d9943713d5dfef05d8438726c91435d30404dd27ec5ae195d4f5db81af1b1",
          "after": "c159a4377d71dea92dc54b260b61e8e1ffac0155c30d993de9d5139c4eb891a0"
        },
        "apps/backend/src/lms/writing/student.ts": {
          "before": null,
          "after": "94f7a44b57c5078ff1e1e43b26150278f5a71e4f682107ff8e0b1be275bda060"
        },
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": {
          "before": null,
          "after": "2718a0c564b81841dcec0352f935c2563879b18317f707bf460dc44b46e4598e"
        }
      },
      "diffSha256": "7858b587db86ca72f120bf83564a2e0f426287c2174bc8162a444f658a35260b",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Student writing create, text-only update and submit over HTTP: owner and homework come from admitted scope (the create rule reads the approved homeworkId request field); forged ownership, lifecycle and release fields, another Student, invalid bearers and moved parents or lost membership are refused with no record, audit or provider side effect; concurrent submit and completed retry persist one SUBMITTED transition and one event; an audit failure rolls the submit back. 5/5 writing HTTP tests pass. The Phase 3 record-scope unit test still pins the old writingHomework key (1 of 22 fails); amendment 4 is required.",
        "diffSha256": "7858b587db86ca72f120bf83564a2e0f426287c2174bc8162a444f658a35260b"
      }
    },
    {
      "sequence": 15,
      "plan": "04-06",
      "task": 2,
      "status": "completed",
      "parent": "771ca834d866f4d8c4b3c0731e6a0186496202d5",
      "revision": "99dd68fb1e09d30d000390f41622b680cc977cec",
      "files": {
        "apps/backend/src/api/lms-writing-homework/controllers/homework.ts": {
          "before": null,
          "after": "d595f35e02bab37e432d56a8504d8fdbf8d203c6f39221692b3955e411537002"
        },
        "apps/backend/src/api/lms-writing-homework/routes/homework.ts": {
          "before": null,
          "after": "b427e1b998d70b2e9e6c6abd4fdd7e17dedc3b0bf613c070f4f76d15b6c50a68"
        },
        "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts": {
          "before": "db7365bbff7c354bbf56ccccb1d5edb82a126297084e682a7efc810ee8e7bf03",
          "after": "8b44855deec15320e1585f5a186e9ffecf97aa3e4418a4f1f344fde77ad37b07"
        },
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts": {
          "before": "920561a5a9b7248c712339827957142a42b014dfc71a5229246d8d19598edd42",
          "after": "7112a865dd8489cae695b86664d5c4f13832e2dc460e9fe2fe5d7429b8a21672"
        },
        "apps/backend/src/lms/writing/reads.ts": {
          "before": null,
          "after": "ee21ba75353724c65d4dcd5a8f41909e1fa6bbdd56524f3cf26c4d246e05afed"
        },
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": {
          "before": "2718a0c564b81841dcec0352f935c2563879b18317f707bf460dc44b46e4598e",
          "after": "9792af55755857468235f80f95ce58003944cccb7ba19340edf2be88a7aa57ae"
        },
        "docs/references/served-operations.json": {
          "before": "72641f44f4f612ed92de86046a8944962d390f9b1d30ebc1722cb7a93161898b",
          "after": "b2dcaf7fbb17b1e378109ea96273c49a6d34151e2bd14e81766ed40832f39048"
        }
      },
      "diffSha256": "dce5b5a6b4f4caa299c74d47abf04c30a9bd45fd6b64a57d1f551dfa0330f218",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Homework list, detail and feed plus submission list and detail are served; Students see only permitted fields before and after release, other Students' records never change counts, Tutors are limited to their own classes; 11/11 writing HTTP tests pass.",
        "diffSha256": "dce5b5a6b4f4caa299c74d47abf04c30a9bd45fd6b64a57d1f551dfa0330f218"
      }
    },
    {
      "sequence": 16,
      "plan": "04-06",
      "task": 3,
      "status": "completed",
      "parent": "77fefd75d59b107b082190a0a0e39575f91180da",
      "revision": "4d7a0a110b6cca0d2f0d6d0dac433f2f24cb9eaf",
      "files": {
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "c159a4377d71dea92dc54b260b61e8e1ffac0155c30d993de9d5139c4eb891a0",
          "after": "403ac95cd785be35c19a88c7c6b8325acb88e2002e67269a27e10e4a8f282e3b"
        },
        "apps/backend/tests/lms-record-scope.unit.test.ts": {
          "before": "07f12fc660d98f24e5fcda48b14253876ad69bfddc6e26128ef4c4c51504b287",
          "after": "0141ef86dd888af5c4cdfe8318573ba01eb131006d44233055486c551fd00518"
        }
      },
      "diffSha256": "2f2e7230f7f0a628a726af108ff282f6e4fbbe02b483e8b490d96fbe7af621f8",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "own-in-progress-attempt reads answers[].questionId and practice-attempt-create reads questionSetId, itemId and questionId; every ownership, parent and subject check is unchanged; 22/22 record-scope unit tests and 11/11 writing HTTP tests pass.",
        "diffSha256": "2f2e7230f7f0a628a726af108ff282f6e4fbbe02b483e8b490d96fbe7af621f8"
      }
    },
    {
      "sequence": 17,
      "plan": "04-06",
      "task": 4,
      "status": "completed",
      "parent": "5019358c64fa538f84e8b3082ed9dabafe8d0fa6",
      "revision": "8ed4a1306cfa80ebdc908830c620389c9bf1853c",
      "files": {
        "apps/backend/tests/lms-record-scope.integration.test.ts": {
          "before": "cea705aa829e113bdca995fe2003765e7cd19f0dd2eba5562d6e29c15e5cc5c1",
          "after": "3c5f47e37aaf84323f70022ec330f2eef4d0e44723b40f2e459d8b1d15f335d1"
        }
      },
      "diffSha256": "35c57230038cdd49efd74d42e9c86ec00a17bd32e1546bdefab13b9909fc8b82",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The record-scope integration test's two attempt-save calls send answers[].questionId; the in-progress save is admitted and the foreign question is refused by its test check; 15 pass, 0 fail, 1 PostgreSQL skip.",
        "diffSha256": "35c57230038cdd49efd74d42e9c86ec00a17bd32e1546bdefab13b9909fc8b82"
      }
    },
    {
      "sequence": 18,
      "plan": "04-07",
      "task": 1,
      "status": "completed",
      "parent": "19ca61ffbcd92b14a93fd1e63de1887c311ccbbe",
      "revision": "668053b158a2e7537ba4ee8d70852dd4764ac62b",
      "files": {
        "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts": {
          "before": null,
          "after": "ee3bbc023c26564f33596fd9bf4fe5c17005babd99f3450c712d353767f88157"
        },
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts": {
          "before": null,
          "after": "b090121cc2a0f0379e5b63776be87fe0f513c124ca2ed1dfc62f34d6412913ca"
        },
        "apps/backend/src/lms/model/writing.ts": {
          "before": "3c001950f124aa23b7d132a7c7aafb693315ab180b7c79bc7d7dbff8a491d385",
          "after": "a27afbf1c3799844ca8eaad1bc948182a7734a109c01fc147458089e448e83eb"
        },
        "apps/backend/src/lms/writing/transitions.ts": {
          "before": null,
          "after": "8be940ce4fcf4b83f077ab577571ba1db76a173f29bd81f2f1c7250e6993845c"
        },
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts": {
          "before": null,
          "after": "5b49c9f947c68ffba437d6b57f6fad8d75663f63d8c83b32bd56f20160479774"
        }
      },
      "diffSha256": "1447bd4b826f8efd2cc454954c6baa737ad2db3de4dfa62ce60372df07e75a86",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Only an admitted human Tutor of the linked class marks and publishes, under an expected revision; publish validates the stored rubric and final score, releases atomically with one deduped PUBLISHED event, and a completed retry returns the stored result; ordinary document, database and bulk writes cannot release or edit a released mark; 9/9 Tutor writing HTTP tests and the Student writing, domain and record-scope suites pass.",
        "diffSha256": "1447bd4b826f8efd2cc454954c6baa737ad2db3de4dfa62ce60372df07e75a86"
      }
    },
    {
      "sequence": 19,
      "plan": "04-07",
      "task": 2,
      "status": "completed",
      "parent": "921176211bacb7c951f261672f5e0a300a5e325c",
      "revision": "72db2e151ecd70d45e585f8911a397b57c81e87d",
      "files": {
        "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts": {
          "before": "ee3bbc023c26564f33596fd9bf4fe5c17005babd99f3450c712d353767f88157",
          "after": "94166c9dbe63cb3574e08aadb83d27430b42fb6be3fbdce70b6978505c1d3067"
        },
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts": {
          "before": "b090121cc2a0f0379e5b63776be87fe0f513c124ca2ed1dfc62f34d6412913ca",
          "after": "e4493444b7b37ff4517f2e67c98e0a5784c9ec8b0c342053acf2c793d97790b9"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "31f29085f33db244ce1ac5228f4dc602e7a49a22b7adff110b101a18e01a45bc",
          "after": "446894f7f882eb09a91c3067e40d52bc7fe04f530fa094f5b32195b49ca1b2e4"
        },
        "apps/backend/src/lms/writing/feedback-jobs.ts": {
          "before": null,
          "after": "7b499464a117f934166d8d2a2ce646133e269917b64e012754eff3a5726d98e7"
        },
        "apps/backend/src/lms/writing/transitions.ts": {
          "before": "8be940ce4fcf4b83f077ab577571ba1db76a173f29bd81f2f1c7250e6993845c",
          "after": "4b05fa9aa40d82fb0512e9a9479c057ee57410516bb4b44061172e167f6a23a4"
        },
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts": {
          "before": "5b49c9f947c68ffba437d6b57f6fad8d75663f63d8c83b32bd56f20160479774",
          "after": "abb95fa841836dc76840c8da0a3b209883c7a0bd9c2dc4c50ea5547bbc35bcca"
        },
        "docs/references/served-operations.json": {
          "before": "b2dcaf7fbb17b1e378109ea96273c49a6d34151e2bd14e81766ed40832f39048",
          "after": "7df2881b76f2e817544603723fd33770dc8cd3cbc62d91ca54de15b5d02e2cbf"
        }
      },
      "diffSha256": "24811ec22b4f863d63fd1ab3460532a375713be49a0b82d847a60a9373a1169a",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Reset clears release, reviewed marking and advisory state through the same narrow transition, keeps the Student text and SUBMITTED status, cancels the linked feedback job and appends one RESET event; counts aggregate only current linked-class submissions; feedback request returns 503 after admission and scope and creates no job; latest exposes only the safe job projection; inventory lists 27 served and 18 pending LMS operations; Tutor, Student and domain writing tests pass (56 pass, 0 fail, 2 PostgreSQL skips).",
        "diffSha256": "24811ec22b4f863d63fd1ab3460532a375713be49a0b82d847a60a9373a1169a"
      }
    },
    {
      "sequence": 20,
      "plan": "04-08",
      "task": 1,
      "status": "completed",
      "parent": "e32f398f9c7e2f80f698edf1b627c3ea20df3bed",
      "revision": "478d1061f30e544720c22a76ade7ec8837507a55",
      "files": {
        "packages/online-test-grading/package.json": {
          "before": null,
          "after": "a315381e2121d6dcdcf0a7d3c0e976bde4d21e7d55ab3e2764aabf87c6e770a2"
        },
        "packages/online-test-grading/src/grading.test.ts": {
          "before": null,
          "after": "9e0251cb0098712337d47f260c8dbf8a808c04815509f9a5f40b974367c3fc3f"
        },
        "packages/online-test-grading/src/grading.ts": {
          "before": null,
          "after": "e21691bbbc38cc8125cdadb0583b11d779e9b4c37e27545682212b297f5e259a"
        },
        "packages/online-test-grading/src/index.ts": {
          "before": null,
          "after": "5bf31a9995d7d6583e19a349fb559c3c111d0b0cc658cd29111f25fcc1d3956d"
        },
        "packages/online-test-grading/tsconfig.json": {
          "before": null,
          "after": "827ffcc46b3eabb068f9a45dfaab1cfc79adcce5b68fb1299c00276b2fd1c40a"
        }
      },
      "diffSha256": "12084083986debe7c691041b39a5ce4880dce768786e5f5ff5d7ad6874cf09c6",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The pure grading logic is ported unchanged as @idambox/online-test-grading with a CommonJS dist entry and no dependencies; it builds with the backend's installed TypeScript (workspace linking belongs to 04-10 Task 3); 11/11 node:test fixtures cover single/multiple all-or-nothing, empty and zero points, fractional rounding, malformed selections, input immutability and the built entry.",
        "diffSha256": "12084083986debe7c691041b39a5ce4880dce768786e5f5ff5d7ad6874cf09c6"
      }
    },
    {
      "sequence": 21,
      "plan": "04-08",
      "task": 2,
      "status": "completed",
      "parent": "a531380a17f2220e7f3bec152ec1f5858b6e4a4f",
      "revision": "813f54ce34c2ad4f9a5d301a2b08a1c8e60e23c2",
      "files": {
        "apps/backend/src/lms/attempts/definition-lock.ts": {
          "before": null,
          "after": "c48ba7b9acf92178c8b1398b25463706392f1321dcb976a1530baff9b3a1d2b6"
        },
        "apps/backend/src/lms/model/attempt.ts": {
          "before": "074a99c1cd8b2f0b7b4c8dd8e5f1a3934a414c079ca5f150c958be6633c13228",
          "after": "49b4d8da84a818a6227bdba404956fd52dbb8b344c8f42cd9b6c1d3eeeb6df0d"
        },
        "apps/backend/src/lms/model/online-test.ts": {
          "before": "7c5165f464b759dc0953858cbd4ff6f262c47db96fd535da4a37394e73a14a33",
          "after": "f0a2ff299c455e02f06a22ebc095b403888a84521ea43f340156df728e3a76d1"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "446894f7f882eb09a91c3067e40d52bc7fe04f530fa094f5b32195b49ca1b2e4",
          "after": "84d7765b700906b3be6de0073479d9353f4d3ac0cb82fa6ce4b1350f90aa57ab"
        },
        "apps/backend/tests/lms-endpoints-attempt-freeze.integration.test.ts": {
          "before": null,
          "after": "8ed8cbd53a765406cb3876894537b5500a9fe374c22a1093ceb15128dbb27e0e"
        }
      },
      "diffSha256": "2eb2dac3b78df7af1cbbb0842aa978bb0147f2f0109141505659fb568ac5c79e",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Once any attempt exists, the test's duration, type, delivery mode, ordered questions and options, points, explanations, knowledge points and passages (including a passage shared through another test's question) cannot change through document, database, bulk, component or relation-helper writes; test parents are locked in ascending id order before the deciding reads; existing domain refusals keep their codes ahead of the freeze; an attempt cannot be deleted because it is the durable no-snapshot freeze marker; refusals leave rows, links and events unchanged; freeze integration 8 pass, 0 fail, 1 PostgreSQL skip; LMS domain, writing and scope suites 397 pass, 0 fail, 27 skips.",
        "diffSha256": "2eb2dac3b78df7af1cbbb0842aa978bb0147f2f0109141505659fb568ac5c79e"
      }
    },
    {
      "sequence": 22,
      "plan": "04-08",
      "task": 2,
      "status": "completed",
      "parent": "c9331394286a960635a86364931724430f8f2f60",
      "revision": "96c8024527e79de2a5e328d92c9467b6d89c581b",
      "files": {
        "apps/backend/src/lms/attempts/definition-lock.ts": {
          "before": "c48ba7b9acf92178c8b1398b25463706392f1321dcb976a1530baff9b3a1d2b6",
          "after": "27d5d282f75e540ceb43c3b77b9a1f0daf9a75f9655b72ce16cc253134ef617e"
        }
      },
      "diffSha256": "bb0c02a0a7d11238f629329870ec70747ce3463fdf4fea965ffecf2ae3e003e8",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The definition-lock relation and parent resolution is iterative instead of self-recursive, with unchanged results; the production IdamBox user-write inventory no longer exhausts memory (412 files, about 38 s, no violations, as before Task 2); write-discipline, freeze and online-test domain suites 143 pass, 0 fail, 8 skips.",
        "diffSha256": "bb0c02a0a7d11238f629329870ec70747ce3463fdf4fea965ffecf2ae3e003e8"
      }
    },
    {
      "sequence": 23,
      "plan": "04-09",
      "task": 1,
      "status": "completed",
      "parent": "b07db23fb06fe59c80221d3d52f1db78b05ac17b",
      "revision": "cb97bdcdae43654f82612b4497717ac61e11968c",
      "files": {
        "apps/backend/src/api/lms-online-test/controllers/attempts.ts": {
          "before": null,
          "after": "f06f49d209d32b6cccc3ba350987471961e81773a06a5ba6a4f28c0da8003ba3"
        },
        "apps/backend/src/api/lms-online-test/routes/attempts.ts": {
          "before": null,
          "after": "f3bc397b5913a050b76b387d73c52045767242fb138f6f551732c25ac7a9c22e"
        },
        "apps/backend/src/lms/attempts/start-save.ts": {
          "before": null,
          "after": "96d6a0fe077b7161e3310ec4316606c30299faf7452576d89ad9e583bab4f31f"
        },
        "apps/backend/src/lms/scope/projection.ts": {
          "before": "2ddc834460cfc3a394ebafe94dcc32d926e8935c183941f013f07e67ddeb0385",
          "after": "14b313f05b0bfbf7c3cba1351b8724a7a403bd50713d44026389a8b65088143e"
        },
        "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts": {
          "before": null,
          "after": "6609b7395b02c5f61684569fff24230e7cb6bbb0342797a0ce382647bb6290cd"
        }
      },
      "diffSha256": "7fc94ca49c1ae255028ab62885d47961183e819d8e3e750f79606bfebc38e209",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Students list in-scope tests and start or resume one owned ONLINE attempt for a current-class module test or an unrevoked own entrance assignment; the start locks owner, class, module, test definition and assignment, re-reads them and reads membership inside the transaction; concurrent starts return the same attempt, a submitted attempt is never retaken (409), and resume caps elapsed time at the frozen duration from the server startedAt; list and start projections match the safe schemas and expose no correctness, answer key, explanation or score; attempt-start HTTP tests 8/8; writing, scope, freeze and academic tests 68 pass, 0 fail, 1 PostgreSQL skip.",
        "diffSha256": "7fc94ca49c1ae255028ab62885d47961183e819d8e3e750f79606bfebc38e209"
      }
    },
    {
      "sequence": 24,
      "plan": "04-09",
      "task": 2,
      "status": "completed",
      "parent": "ee60a5be67a9f8073ab03ffe9fd27585c6c38850",
      "revision": "bfb21b32e6ed408edb629117967e90adcca6e264",
      "files": {
        "apps/backend/src/api/lms-online-test/controllers/attempts.ts": {
          "before": "f06f49d209d32b6cccc3ba350987471961e81773a06a5ba6a4f28c0da8003ba3",
          "after": "03bc1a466b4b83bb90236e4f6920a45c1ec93d08e9568771138c58f885b8820f"
        },
        "apps/backend/src/api/lms-online-test/routes/attempts.ts": {
          "before": "f3bc397b5913a050b76b387d73c52045767242fb138f6f551732c25ac7a9c22e",
          "after": "72e6ab568bcef285d5ca06b0faa22b853bd7c0ab3297d50702b6aa500f63f50f"
        },
        "apps/backend/src/lms/attempts/start-save.ts": {
          "before": "96d6a0fe077b7161e3310ec4316606c30299faf7452576d89ad9e583bab4f31f",
          "after": "4509f92694e104fec01e399e815b95f3bb47789f2c4d33135b44d7a19ab98df9"
        },
        "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts": {
          "before": "6609b7395b02c5f61684569fff24230e7cb6bbb0342797a0ce382647bb6290cd",
          "after": "9733e3a5038de0a1f41af7313da2a0ea57af057f278cd0bb76b72f5f3cc7b432"
        },
        "docs/references/served-operations.json": {
          "before": "7df2881b76f2e817544603723fd33770dc8cd3cbc62d91ca54de15b5d02e2cbf",
          "after": "0d1a8eae6aaab84c9b56f6f886ed6901dc0af37952cc8c41b15126c0bcca4440"
        }
      },
      "diffSha256": "14ddec6a4cf66e709ed29bcbd82018340bc440dbbf8c83eea975d39cc255cb73",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "A save replaces the owned in-progress attempt's answers atomically after validating every question against the test and every selected index against its frozen options; option texts are derived server-side; duplicates, foreign attempts or questions and forged server fields are refused with no change; a timed attempt past its deadline returns 409 and keeps the last accepted answers; a submitted attempt refuses every save; server elapsed time is capped at the frozen duration; the save response uses the pre-submit attempt projection; attempt-start HTTP tests 13/13; inventory lists 30 served and 15 pending LMS operations.",
        "diffSha256": "14ddec6a4cf66e709ed29bcbd82018340bc440dbbf8c83eea975d39cc255cb73"
      }
    },
    {
      "sequence": 25,
      "plan": "04-10",
      "task": 1,
      "status": "completed",
      "parent": "46bca996540bc892f67b6c90733d99c147c395a3",
      "revision": "c26dbcc9842417faeeeb7015e35e29c48c8dd63a",
      "files": {
        "apps/backend/package.json": {
          "before": "de4787fa0f017c4a352020b17bf9b7d0910933c76d749cb952a273d002051f2b",
          "after": "a1421f6756bc2dc7a19ca4cbfc844fa2155249c104cab51eed16c156de846d45"
        },
        "apps/backend/src/api/lms-online-test/controllers/attempts.ts": {
          "before": "03bc1a466b4b83bb90236e4f6920a45c1ec93d08e9568771138c58f885b8820f",
          "after": "17c49213fcc2a2be4fa026b9bf4e91c5bb62fe7e0954b0735e9a86447c0055e7"
        },
        "apps/backend/src/api/lms-online-test/routes/attempts.ts": {
          "before": "72e6ab568bcef285d5ca06b0faa22b853bd7c0ab3297d50702b6aa500f63f50f",
          "after": "dabf4ef673f770b277f6244e5fe09fbc095b15298c69c12ad3c050ed0bbf3e97"
        },
        "apps/backend/src/lms/attempts/submit-result.ts": {
          "before": null,
          "after": "827a467dce9481e6a847ec4ff6b205cddb64f91977bab71c55dd4c5d847b7675"
        },
        "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts": {
          "before": null,
          "after": "26abb1c02aa2d2b8ad9037985db0811ec7cab9e7c104f71eef9880212e8fb1b7"
        },
        "pnpm-lock.yaml": {
          "before": "d906b3895afc81cf3e67d03417a8d5666d58e16d61ab2bbd85a4e67b803b1985",
          "after": "78ba817dead601d8920c24959a132986d65f7b1534166e1118878d4fbf0f0ad1"
        }
      },
      "diffSha256": "1412aa3503106a52dc111f05d89bb03de0344fc245ab091cd2ee79d70af05777",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The backend depends on @idambox/online-test-grading as a workspace package (lockfile updated with pnpm install --offline --ignore-scripts, nothing downloaded) and every compiling backend script builds it first; submit locks owner, class, module, test definition, assignment and attempt, reads membership in the transaction, grades only the persisted answers against the frozen definition, and writes correctness, score, SUBMITTED, server submittedAt, capped elapsed time and one deduped SUBMITTED event in one transaction; client grading fields are refused; a retry returns the stored outcome with no second grading or event; knowledge-point relations are written by documentId; submit HTTP tests 3/3; attempt start, save and freeze tests pass (24 pass, 0 fail, 1 PostgreSQL skip).",
        "diffSha256": "1412aa3503106a52dc111f05d89bb03de0344fc245ab091cd2ee79d70af05777"
      }
    },
    {
      "sequence": 26,
      "plan": "04-10",
      "task": 2,
      "status": "completed",
      "parent": "e9eb2ac8cb46b46255aa4c9d843ed1a0ff2dc814",
      "revision": "207ca771b83d0d44b0c8163efe00e65b16d47dfb",
      "files": {
        "apps/backend/src/api/lms-online-test/controllers/attempts.ts": {
          "before": "17c49213fcc2a2be4fa026b9bf4e91c5bb62fe7e0954b0735e9a86447c0055e7",
          "after": "46ec87628c70a84979422a73fac81399d93556a4e916a3f3201ded331e358e75"
        },
        "apps/backend/src/api/lms-online-test/routes/attempts.ts": {
          "before": "dabf4ef673f770b277f6244e5fe09fbc095b15298c69c12ad3c050ed0bbf3e97",
          "after": "16cefcd9371ee265deed4b07553c26f199842d3fc314ee57d1813ae5e37b3f12"
        },
        "apps/backend/src/lms/attempts/submit-result.ts": {
          "before": "827a467dce9481e6a847ec4ff6b205cddb64f91977bab71c55dd4c5d847b7675",
          "after": "fb7fa14a4b7fb46b9dab35fadc3ea380a365836f707cc591457b69fdce03b93f"
        },
        "apps/backend/src/lms/scope/projection.ts": {
          "before": "14b313f05b0bfbf7c3cba1351b8724a7a403bd50713d44026389a8b65088143e",
          "after": "446e7a05fd6334871215209c770d16f83dcc0bc8eb9ddf99005b1b3ae30cc96b"
        },
        "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts": {
          "before": "26abb1c02aa2d2b8ad9037985db0811ec7cab9e7c104f71eef9880212e8fb1b7",
          "after": "179398be32f4d1653e60cf3ad0a9ac6d5d1f6ce9b243654b20c4150e8f9432b5"
        },
        "docs/references/served-operations.json": {
          "before": "0d1a8eae6aaab84c9b56f6f886ed6901dc0af37952cc8c41b15126c0bcca4440",
          "after": "623ac38a5fde4252b0773e5d1856af3259a8e22e004b297709524b060e6d2958"
        }
      },
      "diffSha256": "879b6e51a228d552ff5f38ae90cb8689b0b4d8af46ff7541d8fadd4875021b63",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The result returns only the caller's own submitted attempt for that test, with stored grading and an analysis of explanations and knowledge points; an in-progress attempt or another person's result is refused; the preview admits only an explicit linked-class Tutor of a module test, never an entrance test, and rechecks a revoked class link; grading, answer-write and audit failures roll back the complete submit; concurrent save and submit commit one coherent result and concurrent retries grade once; stale membership and cross-test pairing are refused; knowledge-point relations are stored and returned; submit/result/preview HTTP tests 8/8; inventory lists 33 served and 12 pending LMS operations.",
        "diffSha256": "879b6e51a228d552ff5f38ae90cb8689b0b4d8af46ff7541d8fadd4875021b63"
      }
    },
    {
      "sequence": 27,
      "plan": "04-10",
      "task": 3,
      "status": "completed",
      "parent": "58eef21a0dce9058a0eb828bd204c259c6d52c4e",
      "revision": "2b740732078d4057b64abdc33ea34e5be9695174",
      "files": {
        "packages/online-test-grading/package.json": {
          "before": "a315381e2121d6dcdcf0a7d3c0e976bde4d21e7d55ab3e2764aabf87c6e770a2",
          "after": "ce7edd506a9091ea87ddc257dbeea948159ec3ea233b685d84d906a233870eba"
        },
        "packages/online-test-grading/tsconfig.json": {
          "before": "827ffcc46b3eabb068f9a45dfaab1cfc79adcce5b68fb1299c00276b2fd1c40a",
          "after": "0e535952ce62c9e23f375b11656b438ad44ffd2ae1bffcfd872ebaa85803ab76"
        },
        "pnpm-lock.yaml": {
          "before": "78ba817dead601d8920c24959a132986d65f7b1534166e1118878d4fbf0f0ad1",
          "after": "73b8afc208d64fcabc3b650569c33bcda6814f4a9648df647dc185dff4a4f543"
        }
      },
      "diffSha256": "8769a6b2613619ad2aa2f96164c5cc485792d24b1bde69351fa18e901c8cad1f",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Amendment 7: @idambox/online-test-grading declares @idambox/typescript-config (workspace:*), @types/node 24.10.0 and typescript 5.9.3 as dev dependencies, builds with tsc -p tsconfig.json and extends @idambox/typescript-config/base.json without a typeRoots path into apps/backend; pnpm-lock.yaml gains only those three importer entries from pnpm install --offline --ignore-scripts with nothing downloaded; no source, test, export, runtime, backend script, spec, catalogue or inventory change; package build and 11/11 package tests, check-package-boundaries and workspace-packages 17/17, backend tsc exit 0.",
        "diffSha256": "8769a6b2613619ad2aa2f96164c5cc485792d24b1bde69351fa18e901c8cad1f"
      }
    },
    {
      "sequence": 28,
      "plan": "04-11",
      "task": 1,
      "status": "completed",
      "parent": "51a937a781f70c64527db9037ec0c162ae84c349",
      "revision": "394b09e44384602aa42ecb3cb1b3bc24fb2ee98e",
      "files": {
        "apps/backend/src/api/lms-question-set/controllers/practice.ts": {
          "before": null,
          "after": "02f14dba5ea69632a72a5488a8c86a60c1385f2751b7a2742793415a634e92be"
        },
        "apps/backend/src/api/lms-question-set/routes/practice.ts": {
          "before": null,
          "after": "5877671073a97ac864e2cdb1d88cae945baafdf36c64326dd9f400152ced1a72"
        },
        "apps/backend/src/lms/practice/operations.ts": {
          "before": null,
          "after": "a43013b5c262f1479415be982020ab4a18be8e86464efb92b4374c77a7d8c5e9"
        },
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts": {
          "before": null,
          "after": "1abf4c459cbe429562261a97de08071a13da11bc4f142d5e709f6fd662513d40"
        }
      },
      "diffSha256": "7f6f9e5210a766036b03e938d4b362a2077d2c6e0e3d9317e7598f3b2923c86a",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "POST question_sets/materialize derives the Student and subject level from the caller's own SUBMITTED attempt after locking owner, class, module, test definition, assignment and attempt and rereading the chain and membership in the transaction; only server-graded wrong answers (isCorrect false) of that attempt become items; setKey/itemKey uniqueness makes concurrent materialisation return one set and one item per key, rereading the winner after a unique conflict; a retry changes nothing. GET question_sets and GET practice/{subjectId} filter to the caller's sets and validate the subject/set/item/question/source chain before count and page; practice returns only due items in deterministic order; reads never write. Responses use the safe question projection with no correctness, explanation, keys or source answer, and omit empty media and passages. In-progress, foreign, Tutor-only, revoked-grant and cross-application requests are refused with no record or provider side effect. Practice HTTP 9 pass, 0 fail, 1 PostgreSQL skip.",
        "diffSha256": "7f6f9e5210a766036b03e938d4b362a2077d2c6e0e3d9317e7598f3b2923c86a"
      }
    },
    {
      "sequence": 29,
      "plan": "04-11",
      "task": 2,
      "status": "completed",
      "parent": "e1cf14146f88849c65c91446c65bd1495a85ae10",
      "revision": "f7f10078fcb8193d2e58e9272fd36f0f3de27314",
      "files": {
        "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": {
          "before": "36fad215ce87e2499d9a079504caf30df7eb6450a655757cc447474ada9c5549",
          "after": "7fbcbc6b226d5585815cb4b4d36ab2aad3ea1924079f10e3d02b89ea1a7b659d"
        },
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "f87a4a245f97c961a3c18fff763f18946d033a3e4d4fa87ec29e0610f5c520ce",
          "after": "fa2f9e4dfa3929fd84fc6e42977787b93580593d4987cb3db43aa87d615c3d46"
        },
        "apps/backend/src/lms/model/practice.ts": {
          "before": "6ad76f834d60d34741f3ffc40a35432ab6c43f7e8549309c38f25b2f5d7c16cf",
          "after": "94f12cc5489fe591759da550555c8b42c594977fdf667fc7407ff70bbb99f142"
        },
        "apps/backend/tests/lms-domain-model.unit.test.ts": {
          "before": "ff3a86dc4fcc9bc5f46ffd5e2a7d716efd3ad7fa7643333b5a9b444ba78aef14",
          "after": "33fbd1dd9a8b7b5abbd2d50a926dafd7bbf778c8caa15946b465b0a6f98eda84"
        },
        "docs/references/idambox-datamodel.jdl": {
          "before": "4d2632896cd75ce6bb31fd719146cfee2436908c931b6339e14c838bbfad2f51",
          "after": "ea29b99297cf6f2d50a2b95a940b904aa6714f605492e204f35e14c97771f21e"
        }
      },
      "diffSha256": "143d668151bf7f9f0265758b1639c09a41568df6c469da60b35d2a33beab66ed",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "lms-question-attempt gains exactly the approved requestKey attribute (string, private, maxLength 255, column notNullable, hidden in the content manager) and the JDL gains exactly '  requestKey String required maxlength(255)' after masteryAppliedAt; LMS_DATABASE_KEYS adds lms_question_attempts_request_key_uq so both engines enforce physical uniqueness. Before schema sync, existing rows get sha256(JSON.stringify([studentDocumentId,'legacy',attemptDocumentId])) after every resulting key is checked for format and collisions, failing closed before any write; PostgreSQL adds NOT NULL in the same transaction; SQLite adds it by a table rebuild with foreign keys off, then foreign_key_check on the table and its link tables, because a rebuild with foreign keys on deletes the relation link rows (asserted). Server-created attempts without a retry identifier receive a random 64-hex server key and leave documentId to Strapi; an update cannot replace the key. practiceRequestKey and isPracticeRequestId are exported for Task 3; registerPracticeMastery stays the sole mastery applicator; no HTTP behavior changed. Model and practice tests 50 pass, 0 fail, 3 PostgreSQL skips; practice HTTP and record scope 46 pass, 0 fail, 2 skips.",
        "diffSha256": "143d668151bf7f9f0265758b1639c09a41568df6c469da60b35d2a33beab66ed"
      }
    },
    {
      "sequence": 30,
      "plan": "04-11",
      "task": 3,
      "status": "completed",
      "parent": "7b3b17454f011cb06327d6a8d1026510db6c5bf8",
      "revision": "0acacc0d623086c62482aca69566558ad596df7e",
      "files": {
        "apps/backend/src/api/lms-question-set/controllers/practice.ts": {
          "before": "02f14dba5ea69632a72a5488a8c86a60c1385f2751b7a2742793415a634e92be",
          "after": "67e4f7af6e5c13aada470d48153af6865b6b27004a82fe1a616497af014b7246"
        },
        "apps/backend/src/api/lms-question-set/routes/practice.ts": {
          "before": "5877671073a97ac864e2cdb1d88cae945baafdf36c64326dd9f400152ced1a72",
          "after": "cb3575af1844e003b53c95fb6aca9a245b4b741286536b5aab232a33cd7da0c6"
        },
        "apps/backend/src/lms/practice/operations.ts": {
          "before": "a43013b5c262f1479415be982020ab4a18be8e86464efb92b4374c77a7d8c5e9",
          "after": "18f854d07d8cfe095f10e44a669345b087e14ac7931ff2aee5f8f04b525f2019"
        },
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts": {
          "before": "1abf4c459cbe429562261a97de08071a13da11bc4f142d5e709f6fd662513d40",
          "after": "aa791350960536cd745be8ec51298f97c83a72726a22643c460bb986b1b001d1"
        },
        "docs/references/served-operations.json": {
          "before": "623ac38a5fde4252b0773e5d1856af3259a8e22e004b297709524b060e6d2958",
          "after": "04fbcfb3e2c99d1e1889113b6b4f4b24bc392872bdb69b40cdb6196f43b24e2d"
        }
      },
      "diffSha256": "e0e2aec345a6d362b86096e5957dbea0869c3c635d1646adb68dab6a2550a459",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "POST practice/{subjectId}/attempts accepts questionSetId, itemId, questionId, selectedOptionIndices and a 1..128 [A-Za-z0-9_-] requestId; inside one transaction it locks the owner and test definition and validates the owned set, its subject, the item's set and question and the question's test subject level, refusing anything else with no effect; correctness, owner and attemptedAt are server-derived; requestKey is practiceRequestKey(admitted Student, requestId) and never returned. The attempt is created through the document service so registerPracticeMastery stays the sole mastery applicator (7/14/30/60/90 days, wrong resets, streak 2 resolves) and a mastery failure rolls back the whole create. An identical retry, including after a runtime restart on the same database, returns the stored attempt with no second points, mastery or event effect; the same requestId with a changed canonical payload returns 409 with no change; concurrent identical requests create one row via the physical unique key and reread the winner after leaving the failed transaction. Foreign sets, mismatched items, questions or subjects, forged fields, Tutor-only and cross-application callers are refused without side effects. Inventory regenerated: only its lms section changed, 37 served and 8 pending. Practice HTTP 17 pass, 0 fail, 1 PostgreSQL skip; served-operations 14 pass, 0 fail, 1 skip.",
        "diffSha256": "e0e2aec345a6d362b86096e5957dbea0869c3c635d1646adb68dab6a2550a459"
      }
    },
    {
      "sequence": 31,
      "plan": "04-11",
      "task": 3,
      "status": "completed",
      "parent": "1d295c15c350a827d261f208392b3dee4a7c4942",
      "revision": "61296933502f97d60beb22392b766128eb69413f",
      "files": {
        "apps/backend/src/lms/practice/operations.ts": {
          "before": "18f854d07d8cfe095f10e44a669345b087e14ac7931ff2aee5f8f04b525f2019",
          "after": "fb5084a0aec7c5bafc803f7d3e7727037aa1fafc540e0027e8a45a52ed82709b"
        }
      },
      "diffSha256": "327ad75d64bc499ffcc0ad9c2414040d0e7173d1c82266bd96657a7a6e0868be",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Task 3 follow-up from the 04-11 backend suite: materialize and createPracticeAttempt build their own strapiScopeReader instead of receiving it as a parameter, so the IdamBox user-write discipline scan resolves reader.find(USER, ...) as a read. Behaviour unchanged. iam-write-discipline 43/43; practice HTTP and domain model 30 pass, 0 fail, 2 PostgreSQL skips; both type checks exit 0.",
        "diffSha256": "327ad75d64bc499ffcc0ad9c2414040d0e7173d1c82266bd96657a7a6e0868be"
      }
    },
    {
      "sequence": 32,
      "plan": "04-11",
      "task": 4,
      "status": "completed",
      "parent": "da6d3a1e38283316f00ffd4941fa546a9c5ebc0c",
      "revision": "5fa6005342d91d1bac91922c778fff1f500ecd03",
      "files": {
        "apps/backend/tests/lms-domain-content.unit.test.ts": {
          "before": "3d1bcfa6b11c502774db0dc9f371cf07a5a43cf665446728f1e5ebf0d498fb63",
          "after": "f1ae697d289592a642310654b5bea3e83bd98135bb5f3fc22104ede86329f954"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "db65ce72d1bc7ef8e12fa701d32b6b13185980b71ab2c0edb51c517ed0075a1f",
          "after": "e79ee26c7ee344207f0292a7caa4a43df50b0e2489cd7cb4dfe5509de387bd20"
        },
        "apps/backend/tests/lms-domain-online-test.unit.test.ts": {
          "before": "6a1de844d9d5ca6fcec1e0fadf30174e9c79578e9fb1cb1d154ef689e95c837c",
          "after": "6a40d2a8d19556fc87e6cd51fcfe5488579fc717e085b7624234cbeaf54ab651"
        },
        "apps/backend/tests/lms-domain-writing.unit.test.ts": {
          "before": "38a7b3fa858e9045e42aaa5f5ddc00d219a3be16ffca51d01a78e7e1eb29f42b",
          "after": "ec676bd59cd9049e4bb549d2945cfb18abea8e20ae7810c9d6248570251f0930"
        }
      },
      "diffSha256": "46a024eac895464e3b76a5aa36e91816fc5470412fc3fe2f0b17849f337bf8cc",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "Amendment 8: the lms-domain-content, lms-domain-online-test and lms-domain-writing unit stubs gain only hook: () => ({ register: () => undefined }), and lms-domain-invariants.integration.test.ts names lms_question_attempts_request_key_uq after lms_question_set_items_item_key_uq with the title saying seventeen; no production source, other test, spec, catalogue or inventory change; both type checks exit 0; the four files 37 tests, 36 pass, 0 fail, 1 PostgreSQL-gated skip.",
        "diffSha256": "46a024eac895464e3b76a5aa36e91816fc5470412fc3fe2f0b17849f337bf8cc"
      }
    },
    {
      "sequence": 33,
      "plan": "04-12",
      "task": 1,
      "status": "completed",
      "parent": "958d009decad607614806dc3c1368d75c863ea65",
      "revision": "275608ec4dd61c0f72055cc5e43ce22bf2314b14",
      "files": {
        "apps/backend/src/api/lms-learner-profile/controllers/progress.ts": {
          "before": null,
          "after": "f6c03b383f3c869f5eee7453770a111973d448dea8e0548ec13300bfe2294e25"
        },
        "apps/backend/src/api/lms-learner-profile/routes/progress.ts": {
          "before": null,
          "after": "43b7a96f11d5bc287b65c02201aac45c36b69a09dd4f913e0f5f7aad51b3629f"
        },
        "apps/backend/src/lms/progress/aggregates.ts": {
          "before": null,
          "after": "6cd1ed594775a43a5f541e121a1c7c7aba33f2d8f9a914b8bcd4f1c0f910aa73"
        },
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts": {
          "before": null,
          "after": "1c6e4c16f6ecf8065337a91aa1ae659d511f782d19991c66b6a745f746248756"
        }
      },
      "diffSha256": "84b74705dc991d48adda0b2c1e56c4339bd2a67b47fd207180eee8c1ccd6c2db",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "GET /v1/lms/progress/mastery, score_trend and subject_level_stats with the standard LMS policy chain and strict query validation; aggregates read only the admitted owner's SUBMITTED MODULE-test attempts (entrance excluded, as source #857), filtering subject, level and inclusive dates before grouping; mastery counts answer-KP links unrounded (source kp-mastery/combined helpers), the trend keeps stored percentages, subject-level statistics use the unweighted mean rounded to 2dp and resolve the latest eligible subject-level when none is given (source subject-level-score-stats); empty arrays [], empty statistics null with count 0, zero-point ratios null; no index added; both type checks exit 0; progress HTTP 9/9.",
        "diffSha256": "84b74705dc991d48adda0b2c1e56c4339bd2a67b47fd207180eee8c1ccd6c2db"
      }
    },
    {
      "sequence": 34,
      "plan": "04-12",
      "task": 2,
      "status": "completed",
      "parent": "65fa3c6c45a7c37f710b8b817d3be5dc8d0cb7e0",
      "revision": "85689ec9667a28a06470e7624f6d6c9cccb30098",
      "files": {
        "apps/backend/src/api/lms-online-test/controllers/attempts.ts": {
          "before": "46ec87628c70a84979422a73fac81399d93556a4e916a3f3201ded331e358e75",
          "after": "96daec5dc214e77bd7f5ef75a1d3691d3041743a88d76da5d6107045aae15712"
        },
        "apps/backend/src/api/lms-online-test/routes/attempts.ts": {
          "before": "16cefcd9371ee265deed4b07553c26f199842d3fc314ee57d1813ae5e37b3f12",
          "after": "5e1b48de5c522c360707fa7fb65292ada4927448703e084cc13eded067a46ac0"
        },
        "apps/backend/src/lms/progress/aggregates.ts": {
          "before": "6cd1ed594775a43a5f541e121a1c7c7aba33f2d8f9a914b8bcd4f1c0f910aa73",
          "after": "80ae33c0ba7426d22c2eb35e97d8c9a8b43d9a9f0f387ef520cbbb23d428b619"
        },
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts": {
          "before": "1c6e4c16f6ecf8065337a91aa1ae659d511f782d19991c66b6a745f746248756",
          "after": "31622fdfea75053d8b8e800b0fa3967148559bddccf966b51e150c388843adbc"
        },
        "docs/references/served-operations.json": {
          "before": "04fbcfb3e2c99d1e1889113b6b4f4b24bc392872bdb69b40cdb6196f43b24e2d",
          "after": "1675a86183eabd1fa75ace469f80e4d7af3d9fa0d9cff61afdb619473c8a1b2f"
        }
      },
      "diffSha256": "96d7e46f9bace09825df71f54702aec93229c2546dc0ac5bbc75193d7290499b",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "GET /v1/lms/online_tests/{testId}/score_stats and kp_cohort with the standard LMS policy chain and strict validation; the Tutor branch is admitted through tutorReadsTest, and the cohort is the current Students of the test's own class while that class is explicitly linked, resolved before any attempt is read (members of the Tutor's other linked classes, foreign-class Students and the Tutor's own Student work never enter it); score_stats returns one summary with the unweighted mean rounded to 2dp (source score-stats-helpers) and null statistics with count 0 for an empty or zero-point cohort; kp_cohort pools answer-KP links with unrounded ratios (source kp-cohort-helpers) and [] when empty; entrance and foreign tests, Students, CSRM tokens and a revoked link are refused without side effects; progress HTTP 22/22; inventory regenerated with only generatedAt and lms changed, 42 served and 3 pending LMS operations, served-operations 14 pass, 0 fail, 1 skip.",
        "diffSha256": "96d7e46f9bace09825df71f54702aec93229c2546dc0ac5bbc75193d7290499b"
      }
    },
    {
      "sequence": 35,
      "plan": "04-13",
      "task": 1,
      "status": "completed",
      "parent": "270c40ded55c8fe4014dfcf9db614c3a9d81dadf",
      "revision": "9d58c433659a41663fa98552c41d10907036fd34",
      "files": {
        "apps/backend/src/api/lms-public-rate-limit-bucket/content-types/lms-public-rate-limit-bucket/schema.json": {
          "before": null,
          "after": "94269ee1420dff77b4d85d9a346465cf73c313a7d1ccd0aea1898a52816862b5"
        },
        "apps/backend/src/lms/model/uids.ts": {
          "before": "75482ee784311183b7eb5038c7c3c227822e51735f5e6470e06e19d60e4b1236",
          "after": "b7bb410cbe4ab83e33726fb441f86d6818623dffb818671c88f0d1981b56e8ab"
        },
        "apps/backend/tests/lms-domain-model.unit.test.ts": {
          "before": "33fbd1dd9a8b7b5abbd2d50a926dafd7bbf778c8caa15946b465b0a6f98eda84",
          "after": "4c06b0989530c6b52915a0ad721e7f2b728931be234118271b173dfd6276dfd7"
        }
      },
      "diffSha256": "05d96ce6de0be8e7f3e453303dd24232feb117ae69efa9c0c6745f8d519b6ade",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-07",
        "acceptedBehavior": "The approved private infrastructure type api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket (collection lms_public_rate_limit_buckets, draftAndPublish false, hidden from content manager and builder) with exactly bucketKey, count, windowStart and expiresAt as recorded, all private; no router, controller, service or grant; uids.ts keeps the 30 historical domain UIDs as LMS_DOMAIN_CONTENT_TYPE_UIDS, adds LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS with this one UID (31 registered, two components unchanged); the JDL is unchanged apart from the approved requestKey and has no rate-limit entity; extra UID, path or identity attributes fail; model unit and boot 28 pass, 0 fail, 2 PostgreSQL skips; registry and index consumers 161 pass with only the planned invariants index-list failure when the Task 3 key is trialled.",
        "diffSha256": "05d96ce6de0be8e7f3e453303dd24232feb117ae69efa9c0c6745f8d519b6ade"
      }
    },
    {
      "sequence": 36,
      "plan": "04-13",
      "task": 2,
      "status": "completed",
      "parent": "04a283a271346b4a9d9440535506eb065e1df202",
      "revision": "3497a6d29616256b22f12be55706b5fe5ac249c1",
      "files": {
        "apps/backend/src/api/lms-campus/controllers/public-selection.ts": {
          "before": null,
          "after": "aa4b5b06ddcb9b7c5ee0e571f0922bfe44030732650f6ab4b23cac8d5a53884c"
        },
        "apps/backend/src/api/lms-campus/routes/public-selection.ts": {
          "before": null,
          "after": "85979cbbbf0844c73936e76f049562a2f1c8cd366a614fb76ff7145ee9f9148e"
        },
        "apps/backend/src/lms/public/limiter.ts": {
          "before": null,
          "after": "0c820579c997944bc62f504b1dff89837d2569beb7673323e3777959b229336e"
        },
        "apps/backend/tests/lms-endpoints-public.integration.test.ts": {
          "before": null,
          "after": "b0b2cd5e7f83d372be704155836b83e9ab8e095bd0758127880b32a94e32b917"
        }
      },
      "diffSha256": "48b98c73ac90931a733ca13753dfc6207c988b845e862517ca9ec1dc8a3e16f3",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Anonymous LMS app-gated GET /v1/lms/public/campuses (paginated) and /v1/lms/public/classes returning only documentId with name or className, strict query validation, no users-permissions grant; createPublicLimiter claims 60 reads per minute per IP before any domain read with bucketKey HMAC-SHA256(secret, JSON.stringify([dimension, value, routeGroup, windowStart])), fixed UTC windows, atomic insert-or-increment in a transaction (PostgreSQL table lock, SQLite writer lock first) with unique-race retries, integer Retry-After on 429, 503 on store, clock, peer or configuration failure, a secret required outside test and development and never stored, and forwarded addresses honoured only from an exact trusted peer and only as a single hop; form budgets 5 per 15 minutes per IP and 3 per hour per normalized contact exported for the form route; review changes: bounded cleanup deletes at most 100 buckets past expiresAt + 24h per claim and admits the claim rather than refusing while a backlog drains, and the HTTP test adds two campus fixtures because development seeds hold none; public HTTP and limiter 17/17. The class model has no campus relation or selectable flag, so a campus-filtered class read returns [].",
        "diffSha256": "48b98c73ac90931a733ca13753dfc6207c988b845e862517ca9ec1dc8a3e16f3"
      }
    },
    {
      "sequence": 37,
      "plan": "04-13",
      "task": 3,
      "status": "completed",
      "parent": "c1881d51d20a5707a040f674ce758602eaa6103d",
      "revision": "ab363db3804d118231ed6217ca94ff9eeed24106",
      "files": {
        "apps/backend/config/middlewares.ts": {
          "before": "ee846022f9c3dc4295920de1c99865ff06180ccc8d642d8667b2f64f4f74df2f",
          "after": "9ad59d4dd4b2c9f52c66eb3484d6c73d6957136967a4e05d0bdde5388a885706"
        },
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "fa2f9e4dfa3929fd84fc6e42977787b93580593d4987cb3db43aa87d615c3d46",
          "after": "e8388023b73cf514a57edb9cb7eb33e1dfc02a3e7302ca20ec642d7332317b6f"
        },
        "apps/backend/src/middlewares/lms-public-body.ts": {
          "before": null,
          "after": "f16b94a102b47e00fef9a6aa79aa345a79cd6006db89c4c7dd123f0e47e48ce6"
        },
        "apps/backend/tests/lms-endpoints-public.integration.test.ts": {
          "before": "b0b2cd5e7f83d372be704155836b83e9ab8e095bd0758127880b32a94e32b917",
          "after": "900087182d229a9365429fcc07db1fe7865a3639d0f0187bd2a4975a860706aa"
        },
        "docs/references/served-operations.json": {
          "before": "1675a86183eabd1fa75ace469f80e4d7af3d9fa0d9cff61afdb619473c8a1b2f",
          "after": "3a8860cabdf449dd40d00a33d4d0486a5847d5d8dfff8e8fc3042b82d08af41b"
        }
      },
      "diffSha256": "66213887a38ba51d2002c563832a31008306fcb63104efa5aaf4d3279c87ade6",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "global::lms-public-body before strapi::body bounds only POST /api/v1/lms/enrolments (path compared lowercased without trailing slashes, a review fix because the router matches case-insensitively and non-strictly): 413 for a declared or streamed body over 16 KiB without buffering past the bound, 415 for non-JSON media, admitted bytes replayed to the unchanged parser, every other route and CSRM body setting unchanged; LMS_DATABASE_KEYS gains lms_public_rate_limit_buckets_bucket_key_uq on bucketKey; the selection controller is unchanged and adds no selectability rule (the class model has no campus relation or selectable flag); tests cover restart retention, named uniqueness and cleanup, two limiter instances under concurrent HTTP claims, spoofing and trusted peers, contact normalization, 429 Retry-After, store failure and the app gate; public HTTP 23 pass, 0 fail, 2 PostgreSQL skips; inventory regenerated with only generatedAt and lms changed, 44 served and 1 pending LMS operation, served-operations 14 pass, 0 fail, 1 skip. Known consequence: the Phase 3 invariants test pins seventeen index names (amendment 9).",
        "diffSha256": "66213887a38ba51d2002c563832a31008306fcb63104efa5aaf4d3279c87ade6"
      }
    },
    {
      "sequence": 38,
      "plan": "04-13",
      "task": 4,
      "status": "completed",
      "parent": "fd01b48823bf9d39e8892fd0e8641059aad328d4",
      "revision": "bd65792401d7b0ce8386f71405caf0117758e97c",
      "files": {
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "e79ee26c7ee344207f0292a7caa4a43df50b0e2489cd7cb4dfe5509de387bd20",
          "after": "f607fced6d4d0526a6bc7a8d377451d74b8c9de9b3d8b026f5a026fed824b94d"
        }
      },
      "diffSha256": "244bae446c48809dbe39eb5c7741164e2efbed2335430ce54915594d1f38e1fb",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Amendment 9: lms-domain-invariants.integration.test.ts appends lms_public_rate_limit_buckets_bucket_key_uq after lms_event_logs_dedupe_key_uq in the expected index-name list and says eighteen in that test's title; no production source, other test, spec, catalogue or inventory change; both type checks exit 0; invariants 16 pass, 0 fail, 1 PostgreSQL-gated skip.",
        "diffSha256": "244bae446c48809dbe39eb5c7741164e2efbed2335430ce54915594d1f38e1fb"
      }
    },
    {
      "sequence": 39,
      "plan": "04-14",
      "task": 1,
      "status": "completed",
      "parent": "40eb79054355565450f579b80d059fd2a8eb30d2",
      "revision": "a1b6c26e35fdbddfdbd00cfe16e157264910c021",
      "files": {
        "apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts": {
          "before": null,
          "after": "edeee57986344ce8c3694e29044088bc4278bef443f1438fc9002149a1c9065b"
        },
        "apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts": {
          "before": null,
          "after": "59f449dd7f9f8537d4cbb8261636523b54f81856423c5c5fad690e779c1897ea"
        },
        "apps/backend/src/lms/enrolment/pending.ts": {
          "before": null,
          "after": "fcbdda90a199d0afee0a3f28339b7ee0e90eb1d90b1bb885e3b617970cff5f37"
        },
        "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts": {
          "before": null,
          "after": "15a0871fdb3f9b68eccb8231a5590948e5de62d8ce7f3c6e75dab98329ec8610"
        }
      },
      "diffSha256": "dbbf984696d6c74db29b182820d58eb72a3edea0775661342f3a42d8b9836264",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Anonymous POST /v1/lms/enrolments validates the eight supported fields, normalizes emails, claims the shared form budget and, under a campus row lock in one transaction, creates one PENDING lead unless a pending lead with the same email and campus exists; accepted and duplicate submissions both return {accepted:true}; no user or profile is created. Enrolment HTTP and domain model 37 pass, 0 fail, 1 skip; public HTTP 23 pass, 0 fail, 2 skips.",
        "diffSha256": "dbbf984696d6c74db29b182820d58eb72a3edea0775661342f3a42d8b9836264"
      }
    },
    {
      "sequence": 40,
      "plan": "04-14",
      "task": 2,
      "status": "completed",
      "parent": "1995b8eee44ce42955267fa1d99bfa619a1c6ac1",
      "revision": "4bb2a731d239c7e44cdf003ff36452aab9a6064b",
      "files": {
        "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts": {
          "before": "15a0871fdb3f9b68eccb8231a5590948e5de62d8ce7f3c6e75dab98329ec8610",
          "after": "dbc6c7b9c75c0132d4a9067eaad940b98eabf354af8ea5ee4d399f55924cd756"
        },
        "docs/references/served-operations.json": {
          "before": "3a8860cabdf449dd40d00a33d4d0486a5847d5d8dfff8e8fc3042b82d08af41b",
          "after": "4c704e2a0eaa878e48560450205d8c7f348e0961975d996d8b5ee3f81dcb2aea"
        }
      },
      "diffSha256": "a6b63d3fcf44910b4a2551bc3747159edf777fc5dd1303709ec7c9e8cc635917",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Enrolment HTTP 29 pass, 0 fail: oversized and non-JSON bodies, unsupported fields, unknown campus and a disabled app refuse before any write or budget claim; the 4th same-contact and 6th same-IP submissions are 429 with integer Retry-After and roll back both dimensions; three concurrent normalized duplicates create one PENDING lead with identical acknowledgments; no other application table, provider call, response or log carries submitted data; the ordinary APPROVED create stays refused. Inventory regenerated: 45 served, 0 pending LMS operations. Malformed JSON leaks the raw body into the error log through the shared parser; held for amendment 10.",
        "diffSha256": "a6b63d3fcf44910b4a2551bc3747159edf777fc5dd1303709ec7c9e8cc635917"
      }
    },
    {
      "sequence": 41,
      "plan": "04-14",
      "task": 3,
      "status": "completed",
      "parent": "2b9a310756ee49606126a83e4f3d4909cb10b0c1",
      "revision": "fd6eae75115a0755734bf0abe0b2117402663349",
      "files": {
        "apps/backend/src/api/lms-learner-profile/routes/progress.ts": {
          "before": "43b7a96f11d5bc287b65c02201aac45c36b69a09dd4f913e0f5f7aad51b3629f",
          "after": "de6e4781c641aed7dc232b9138738e1059273ce6758eea12fc9a346a6fa19d3a"
        },
        "apps/backend/src/middlewares/lms-public-body.ts": {
          "before": "f16b94a102b47e00fef9a6aa79aa345a79cd6006db89c4c7dd123f0e47e48ce6",
          "after": "cc2b747fdf16d1d8863be9ed6008aafe69436b914fb19116f5423bdfb0b17ea0"
        },
        "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts": {
          "before": "dbc6c7b9c75c0132d4a9067eaad940b98eabf354af8ea5ee4d399f55924cd756",
          "after": "4dbc27d9abc5641e4fb74cc6768efb2571f5766334c670af82aec010fee62943"
        }
      },
      "diffSha256": "3f0ca1220f9a5bb12d5c51aee81269edb2f7c50bc8ffe70d5cf743b79572aa3d",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Amendment 10: the public body middleware strips the raw request text from a downstream parser error on the enrolment route, so a malformed JSON form is a generic 400 with no submitted personal data in the response or log; the enrolment test restores its malformed-JSON row; progress.ts writes its three routes literally with unchanged method, path, handler and policies. Enrolment, public, progress, domain model and served-operations 103 pass, 0 fail, 3 skips; contract check 23/23.",
        "diffSha256": "3f0ca1220f9a5bb12d5c51aee81269edb2f7c50bc8ffe70d5cf743b79572aa3d"
      }
    },
    {
      "sequence": 42,
      "plan": "04-15",
      "task": 1,
      "status": "completed",
      "parent": "3882950059af217b4704b4706b51cee7e1e2f44c",
      "revision": "74e21e886c2b7b352a5795c26308b2c660e37d45",
      "files": {
        "apps/backend/src/index.ts": {
          "before": "c3921d10b6d575cbb1a5a883f48558dcc7148a9135f09f6d71156e97ad1748cf",
          "after": "9bf4ced9c4b352b88fb78a79b358764f18d385416f1ace6ba6c78811b21648c2"
        },
        "apps/backend/src/lms/enrolment/admin-routes.ts": {
          "before": null,
          "after": "2a724e8b715532f4874789b47f14c330c49d65db3139187a8383ac4c6bb8ce92"
        },
        "apps/backend/src/lms/enrolment/approve.ts": {
          "before": null,
          "after": "94e4241fb265481c8698fd23f82941312b0d66fad8879838c0663e8b4909109d"
        },
        "apps/backend/src/lms/model/people.ts": {
          "before": "a46b6ced2f3a908776e86ed6f65630d595eba2552a1c944de3fd1237071e38e2",
          "after": "0be1bc6b2668090278d12ee9c08a639fd39f0167ff4534face061e7ad42fa338"
        },
        "apps/backend/tests/ai-run-boot.unit.test.ts": {
          "before": "c4ac7b0f7f98a415f210fd35b661d297cc7bd4b05c246d123f960dac0bf7b770",
          "after": "fb491d159b94a6704adc48ac6fc26e1e395092b3c3392b32d59ee2942db01fa4"
        },
        "apps/backend/tests/keycloak-provisioning.unit.test.ts": {
          "before": "61ed5a0bbf31326f62a9122f13990e5e89832528419df796e05992d585751023",
          "after": "fc4f891619b33aad6c23dd31a57c16c8086779aea79e0dfe2166cf3acdbdc19a"
        },
        "apps/backend/tests/lms-endpoints-approval.integration.test.ts": {
          "before": null,
          "after": "927c135a9cdbe31b0e91c43a24eb194842032f6ea70d4aa4776943d578501f6d"
        },
        "scripts/lms/check-phase4-contract.mjs": {
          "before": "cfd66dfa05bb73eed941cf470a81dd676176f021361f5afa6952180fec21c77b",
          "after": "506f21f9fbd6c4066d31449c186a142d865bbd700ce4ef009fe04303b865e8d8"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": "c673af020c6d2fad3e29ff869eeafb136aa90b0a443fbe9ca3d9fcc1953f417f",
          "after": "89c6c0f667f74b89b810ce0da5b2a5f41fa7e9068c548d299d6061ee6dbf3966"
        }
      },
      "diffSha256": "c227854165041a545f7dd3c494bcb9d0107211517ff8e60a56ab9804b5c93a98",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Amendment 11: admin::lms.enrolment.approve is declared (pluginName admin) from the register lifecycle and POST /lms/enrolments/:enrolmentId/approve is mounted as a type-admin route with the LMS app gate, admin session, hasPermissions and matching auth scope; approval locks the pending lead and, through a private transition bound to lead, transaction and fields, sets APPROVED and provisionedUser, creates one ENROL learner profile and one event entry, idempotently and with full rollback; provisioning is a seam that refuses until Task 2. A stored grant survives the admin boot cleanup. Approval HTTP 24 pass, 0 fail, 1 skip; boot unit tests pass; contract check 23/23.",
        "diffSha256": "c227854165041a545f7dd3c494bcb9d0107211517ff8e60a56ab9804b5c93a98"
      }
    },
    {
      "sequence": 43,
      "plan": "04-15",
      "task": 2,
      "status": "completed",
      "parent": "0ef347cd369bf8b8a9e1ce02bd7d4e2be68841e7",
      "revision": "1c364145129b031792e70d823b3f8958b5f638a4",
      "files": {
        "apps/backend/src/iam/identity/write-context.ts": {
          "before": "c6af40aaa564ef698a36993e6b1e0883584fde59baea0514a7c01b5c1fa04de8",
          "after": "88687355ed0ad7dcda8f29185bca64e69cce0b3f05458080ccd9d69b10a2311a"
        },
        "apps/backend/src/keycloak/provision-idambox-user.ts": {
          "before": "d739576134de7b2da909c871901ffdd4cd284ae8a021734689e29ba4305d4a4a",
          "after": "0209f10624fc38eda44637758a03e33ba80dc8dd6620d994a8b266da41bce274"
        },
        "apps/backend/src/keycloak/register-idambox-user-provisioning.ts": {
          "before": "e6a96b84dee758ce10082cafa168ba2fb00103232ac6c3ff6fd9cf117b72fb1e",
          "after": "78ced622417e517ee4e07ad242a03f1d90dc05540406d43b318066fcfaec2661"
        },
        "apps/backend/src/lms/enrolment/approve.ts": {
          "before": "94e4241fb265481c8698fd23f82941312b0d66fad8879838c0663e8b4909109d",
          "after": "19673393fc3eea8c31ef0594e7d3a044a86d5d7b8834422914b40fba73188b03"
        },
        "apps/backend/tests/lms-endpoints-approval.integration.test.ts": {
          "before": "927c135a9cdbe31b0e91c43a24eb194842032f6ea70d4aa4776943d578501f6d",
          "after": "4008275f3e904b0d6987352dae8ee89801e79708d7c211ee64069f7e18c47160"
        },
        "docs/references/served-operations.json": {
          "before": "4c704e2a0eaa878e48560450205d8c7f348e0961975d996d8b5ee3f81dcb2aea",
          "after": "7d33064ec5ca0cc07c66b12b5853e3d733adb5e504d22f0cc640d6182855035e"
        }
      },
      "diffSha256": "554001dcfa96936432212566dc47af23df0d59c92c12f00888c9f9bf16c528ce",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Approval creates the IdamBox user through a single-use, transaction-bound create intent in the identity write context (exact username, email, displayName, accountStatus, protected; no roles or source fields); a local email or username collision, and a remote 409 or existing remote email/username, are 409 admin-resolution conflicts with nothing adopted or written; enabled provisioning uses create-only Keycloak calls; remote success then local failure rolls back and logs one restricted reconciliation entry (subject and lead id); successful retries return the linked result without provisioning. Approval and identity tests 155 pass, 0 fail, 4 skips; contract check 23/23; inventory regenerated (timestamp only; the admin route is outside the content-API inventory).",
        "diffSha256": "554001dcfa96936432212566dc47af23df0d59c92c12f00888c9f9bf16c528ce"
      }
    },
    {
      "sequence": 44,
      "plan": "04-16",
      "task": 1,
      "status": "completed",
      "parent": "8d5fa125e8177e6464269e062076cf9c27d4e1f6",
      "revision": "629e70545d2418ad52cd0e5a1765f2662c911477",
      "files": {
        "apps/backend/src/lms/http/schemas.ts": {
          "before": "502354379c24bf3d684869e48b8a7c2108fc702d082eff8679ef6cbead88d3c4",
          "after": "b8fbd4b484e22bfb12d6076b9639d7c16c30e95e5554120e0d266a6bf0c575a6"
        },
        "apps/backend/src/lms/scope/projection.ts": {
          "before": "446e7a05fd6334871215209c770d16f83dcc0bc8eb9ddf99005b1b3ae30cc96b",
          "after": "be6c1d461c39677cf334f867254392c3d5835ed3124338a45061f4c29ed3fcc3"
        },
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": {
          "before": "6701c51a1e314ed5d333384369de2244e771c439c452e90305493a7f50359e08",
          "after": "15d7f97aba57c48ccb188a9f6460869b69a1ee6721f47883df3ffdd46965272f"
        },
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts": {
          "before": null,
          "after": "c11cb4601e90d23f40144d98227a9ac3688874ec2de83b088e24d9bbb9cd35f2"
        },
        "apps/backend/tests/lms-endpoints-contract.integration.test.ts": {
          "before": null,
          "after": "f0ce8bfe876f5bbb1490341a7de323b801e3dcc554c076bf07dcf5b3097179a5"
        },
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts": {
          "before": "9792af55755857468235f80f95ce58003944cccb7ba19340edf2be88a7aa57ae",
          "after": "9a470b4c22894bcf88af55b6aa968795e57365af2bdb0ec8673eb85e524ec81e"
        },
        "apps/backend/tests/lms-release-projection.unit.test.ts": {
          "before": "e964f083838b28fa552bd8f0b05fc1ffb097f42bd7b7bd2f64d256e63f1f7fda",
          "after": "bee2f1dd06a264a7c2ad5bc2d30c8cfd8b98acbc1cb1ede64a25e7ce7652cd42"
        },
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "54262ca59515595c2c70d644233340653d23f0b80f0516666360d745c8243cf0",
          "after": "575b6af11da0fdac927c91e4a13e3a02abfa7c49dd434be97c90fe67cb68c0bd"
        },
        "docs/references/served-operations.json": {
          "before": "7d33064ec5ca0cc07c66b12b5853e3d733adb5e504d22f0cc640d6182855035e",
          "after": "beb16c6ecb14f59f3ea18b0b3c64b5ba4fa4cf6a6fc6921e87b887dd9bff8240"
        },
        "docs/references/specification.json": {
          "before": "70c95b36a0f0a4666b10492ce08e7794e4e178b3136b791b19ebd0ca2ee13bf9",
          "after": "06676ee4e44057f67bd5e90a33afbaeced0e5a951220baf49081e951c9eb3af7"
        },
        "scripts/lms/check-phase4-contract.mjs": {
          "before": "506f21f9fbd6c4066d31449c186a142d865bbd700ce4ef009fe04303b865e8d8",
          "after": "20d0619369f13859060d093a1ffac4eb834f4eefc068636f71f3fce81d7a7f28"
        }
      },
      "diffSha256": "cbe017618124ba39afe66a0b7671345c32d9ade845b29d78ccf248e1bfaccf07",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "All 47 operations have live expected actor outcomes over HTTP (47 rows x 17 actors), refusals leave every application table, provider and private byte untouched, strict --complete reads the literal matrix and installed security, and served projections match the approved schemas under amendment 12 (empty values omitted, parsed rubrics, Tutor safe-person students/student). Matrix, contract and affected tests 736/736; contract controls 23/23; --complete 47 operations, 0 pending; inventory timestamp only.",
        "diffSha256": "cbe017618124ba39afe66a0b7671345c32d9ade845b29d78ccf248e1bfaccf07"
      }
    },
    {
      "sequence": 45,
      "plan": "04-16",
      "task": 2,
      "status": "completed",
      "parent": "5f6de262049fec8cf26182cd5c895a7984f9ed60",
      "revision": "7a5fceb3bec87508d41a70f61d6cd0602296932f",
      "files": {
        "apps/backend/src/lms/http/schemas.ts": {
          "before": "b8fbd4b484e22bfb12d6076b9639d7c16c30e95e5554120e0d266a6bf0c575a6",
          "after": "f656ed4a7b3793a4a29a478104afd936b367ae6b36d0b7aadc72ddbc13f2acf3"
        },
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": {
          "before": "15d7f97aba57c48ccb188a9f6460869b69a1ee6721f47883df3ffdd46965272f",
          "after": "6bab3f2a171e4617f6e5662e1141842e9dbbcd4c46330d812d31c7af150ceb68"
        },
        "apps/backend/tests/lms-endpoints-concurrency.integration.test.ts": {
          "before": null,
          "after": "8fc905a7eda05e6b6b69125d1b38ed6ac21883239c355e470ae91906725df4cf"
        },
        "apps/backend/tests/lms-endpoints-contract.integration.test.ts": {
          "before": "f0ce8bfe876f5bbb1490341a7de323b801e3dcc554c076bf07dcf5b3097179a5",
          "after": "0a596afd8c9a429dd1bf8481c7f5946daefaf36e8869220c5e83295f1cad5b25"
        },
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "575b6af11da0fdac927c91e4a13e3a02abfa7c49dd434be97c90fe67cb68c0bd",
          "after": "87d361cb45f4c5a4016da60bf31ef3263f80975f7f71150b5130d57b341fdf22"
        },
        "docs/references/specification.json": {
          "before": "06676ee4e44057f67bd5e90a33afbaeced0e5a951220baf49081e951c9eb3af7",
          "after": "99b16dd3cac44b11e9c12c2c6b5f7cb41fa22aeb9b89df3537eb638bf14dd4ec"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": "89c6c0f667f74b89b810ce0da5b2a5f41fa7e9068c548d299d6061ee6dbf3966",
          "after": "097f8fc59593b2a86c059936702ceeea630aaedbed122ce2126e84474e4b4bb6"
        }
      },
      "diffSha256": "525638ebe1f432657ef9cd6ff7c97eea3cc383aa860271fb845da2083ea787e8",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Concurrency races, deep fixtures and complete-mode mutation controls proved; nested own submissions accept the released shape (amendment 13)",
        "diffSha256": "525638ebe1f432657ef9cd6ff7c97eea3cc383aa860271fb845da2083ea787e8"
      }
    },
    {
      "sequence": 46,
      "plan": "04-17",
      "task": 1,
      "status": "completed",
      "parent": "9e3b6781c27248ef00122df5ba12777f3f7c6c57",
      "revision": "bb7b498d7bca0bbc123743a1fc6a94dadd18dedd",
      "files": {
        ".planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md": {
          "before": null,
          "after": "b98246c7a92eebd106a3210a0a9b9bda33fbd3cd076ff6cf54d460f7b39380ba"
        },
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": {
          "before": "6bab3f2a171e4617f6e5662e1141842e9dbbcd4c46330d812d31c7af150ceb68",
          "after": "1a244fb0c5b28f2042a4278bd76398840c5987b41e5683c03de7433e5ac3a118"
        }
      },
      "diffSha256": "19ac7f349ab2c3d12bd45e1820fad8df1de712c378f70a741f2e4edfff96692e",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-08",
        "acceptedBehavior": "Mandatory PostgreSQL and SQLite endpoint proof passes with no skip (641/641); the shared endpoint runtime's close waits, bounded at 10 s, for an idle pool so post-commit document-event lookups settle (amendment 14); no test expectation or production code changed",
        "diffSha256": "19ac7f349ab2c3d12bd45e1820fad8df1de712c378f70a741f2e4edfff96692e"
      }
    },
    {
      "sequence": 47,
      "plan": "04-17",
      "task": 2,
      "status": "completed",
      "parent": "de7a72a87bd096ba5685cd3629590483574c7bb4",
      "revision": "3224bf9e45387dd9974f069fa00b442bb5138f03",
      "files": {
        ".planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract/04-EVIDENCE.md": {
          "before": "b98246c7a92eebd106a3210a0a9b9bda33fbd3cd076ff6cf54d460f7b39380ba",
          "after": "e11722463e3873bb4e187a5d53fc727a6f83d8da421c5be9a54a173f6210f10a"
        }
      },
      "diffSha256": "5be55239e5c5f429f720c851c5030a9bceb404b8fc709e116160420f9c07194f",
      "contractReview": {
        "decision": "compatible",
        "operator": "lms orchestrator session",
        "date": "2026-11-09",
        "acceptedBehavior": "The complete standing gate passes once at de7a72a8: backend suite (4,666 tests, 0 fail), CSRM typecheck, unit (6,777 pass), E2E (291 passed), api:check and the performance spec within unchanged Phase 8 budgets; evidence recorded without waivers",
        "diffSha256": "5be55239e5c5f429f720c851c5030a9bceb404b8fc709e116160420f9c07194f"
      }
    }
  ],
  "integrations": [],
  "progressBase": "9251e37af8e41c926475a7d6aeba7b82adc6885c"
}
```
