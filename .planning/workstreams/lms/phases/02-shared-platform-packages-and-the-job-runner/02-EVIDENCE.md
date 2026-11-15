# Phase 2 evidence audit — 02-18 Task 1

Status: PENDING. This is an audit of committed evidence, not a phase acceptance. No requirement or ADR status is changed.

## Evidence model

Snapshot revision: `3968dfb78f555a4cb43fad2884bc0d441a476b38`; Git tree: `ba98f2f7f67e3d40d805ec61cb974dfb6792bd68` (re-pinned on 2026-10-25 after the orchestrator runs below; first snapshot `6f69e760`). The verifier pins SHA-256 of 46 committed documentary/control sources and this file, and pins the batch manifest append-only, plus the sorted Git mode/blob/path inventory of backend, CSRM, packages, workspace/lockfile and evidence. Inventory SHA-256: `638f50b8fbbcfd60399971898aecb2575543aa5cfd25af9b9549773624211c5f`. The exported MODEL is the machine-readable source inventory and item disposition. It uses only Git revisions, trees and committed regular blobs; environment files are never read. Environment paths can occur in tree metadata only. Working-tree evidence cannot clear a gate. Snapshot/source/tree drift, missing files, invalid ancestry or unsafe input fails closed. No test, server, container, browser or benchmark is launched.

RECORDED means an actual result or artifact is recorded by a pinned source; it does not mean the requirement is complete. PENDING names an exact missing proof or decision. FAILED preserves an unsatisfied predicate even where an operator accepted an exception. Historical failed runs and skips remain below. Static assertion counts, test discovery and compilation are never runtime passes. Changing this snapshot requires a new evidence review; editing prose to say PASS cannot promote an item automatically.

The reviewed merge and notification correction in amendment 7 incorporate the known shared-backend change. 02-15 and 02-17 supply later full regression results; no network/pull/branch action was used to infer remote freshness. Surface pinning protects only this committed snapshot. The contract-batch controls remain the separate authority for sequenced diff/digest review; this verifier additionally checks approval, immutable input digests, the reviewed observations as a fixed append-only prefix (38 at re-pinning), covered outbox deletion and unchanged IdamBoxUser. Human confirmation of the recorded reviews is still missing.

## Requirement and decision map

All links below are repository-relative (from the root); source plans refer to their actual artifacts in the extracts and inventory below. P2-09/P2-18/P2-21 use the dated operator amendments, not superseded transfer/legacy-input wording.

| ID | Disposition | Evidence / missing item | Committed sources |
|---|---|---|---|
| PKG-01 | PENDING | Workspace configuration and boundary/semantic checks recorded; package build execution remains unrecorded (PACKAGE-BUILDS). | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md` |
| PKG-02 | RECORDED | Configured web-auth and CSRM adapters: 94/94 then 104/104 package tests; CSRM 6468/6468; 02-05 E2E 268 passed, 0 failed, 40 skipped. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md` |
| PKG-03 | RECORDED | Generic strapi-client 36/36 and compile-only schema fixture; general bearer, azp isolation and guarded development bridge recorded in 02-07; merge correction restores 132 human routes. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md` |
| PKG-04 | PENDING | Unchanged screenshots are not proven: zero-tolerance comparison failed; operator accepted explanations. ADR0009 remains Proposed; five contrast pairs await decision. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md` |
| PKG-05 | RECORDED | Job schema/store/fences/runner/lifecycle and both-engine runtime results recorded in 02-10..14; exact runtime provenance remains pending (RUNTIME-PROVENANCE). | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| PKG-06 | PENDING | Job-only Keycloak replacement and 17-file preservation map recorded; one-time development reset not run and ADR0008 remains Proposed. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| PKG-07 | RECORDED | Shared injected mailer 7/7 and provider 10/10; 02-15 backend 3171 passed, 0 failed, 17 skipped; no live provider delivery claimed. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md` |
| PKG-08 | PENDING | Private namespace and CSRM compatibility runtime proofs recorded in 02-17; backend README still documents six removed storage settings and needs an amendment. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md` |
| P2-01 | RECORDED | Whole-batch approval recorded by vanbui at 0a484807; later amendments 1..7 recorded separately. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md` |
| P2-02 | RECORDED | Four records explicitly cover schema/JDL, outbox deletion, unchanged IdamBoxUser and shared contracts; manifest pins affected paths. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md` |
| P2-03 | PENDING | Human confirmation or replacement of progress-observation, integration and correction behaviour reviews is missing; manifest uses lms orchestrator session and STATE retains this todo. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md` |
| P2-04 | RECORDED | Actual whole-batch approval exists; earlier pending statements are historical, not current approval. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md` |
| P2-05 | RECORDED | This task writes only its three authorized paths; historical execution deviations remain in summaries and are not rewritten. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md` |
| P2-06 | RECORDED | Strict configs, explicit exports, workspace links and negative boundary fixtures recorded in 02-03/04/06. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md` |
| P2-07 | RECORDED | Configured auth, safe-return differential proof (200022 inputs, 0 differences), cookies/refresh and local proxy boundary recorded in 02-04/05. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md` |
| P2-08 | RECORDED | Server-only generic schema client, injected per-request credentials and concurrent-user fixtures recorded in 02-06/07. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md` |
| P2-09 | RECORDED | Superseding single bearer contract implemented in 02-07 and amendment-7 correction; SCIM remains source-authenticated and development guards retained. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md` |
| P2-10 | RECORDED | Frozen before capture: 36 passed at 2e0b457b, before token inputs; partial earlier attempt does not count. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md` |
| P2-11 | RECORDED | 36-cell frozen matrix and preserved before/after artifacts recorded; no rebaseline or mask relaxation claimed. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md` |
| P2-12 | FAILED | Zero-tolerance visual comparison failed at 472666ae; operator vanbui accepted explanations on 2026-10-23. Three list cells remain unexplained one-level corners; deterministic harness/rebaseline decision missing. Token commits preceded comparison. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md` |
| P2-13 | RECORDED | Explicit scoped themes, semantic names, fallback system font fixture and no source font assets recorded in 02-08/09; Phase 5 consumes theme selection. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md` |
| P2-14 | PENDING | Five EdBright source contrast pairs await operator decision: primary 2.98, success 3.54, warning 4.33, destructive 4.33 versus 4.5; focus 1.54 versus 3. Theme fixture 4/4 is not universal contrast compliance. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md` |
| P2-15 | RECORDED | Approved 17-field internal job schema, validation and typed runner recorded in 02-10..12; no public job routes. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md` |
| P2-16 | PENDING | Both-engine claim/fence/restart/shutdown results recorded, but exact commands and measured revisions/trees for separate PostgreSQL proofs are missing (RUNTIME-PROVENANCE). | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| P2-17 | RECORDED | Application eligibility and IAM provisioning gate independence recorded in 02-11/12/14, with disabled attempts preserved. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| P2-18 | PENDING | One-time local development reset/reseed completion evidence is missing: KEYCLOAK-JOB-TRANSITION runbook and 02-13/14 summaries say not run. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| P2-19 | PENDING | 17-file assertion map and additional 02-14 scenarios exist; exact both-engine runtime commands/revisions and human review confirmation remain missing. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |
| P2-20 | RECORDED | Typed shared mailer and injected provider results recorded (7/7, 10/10); no real mail request is claimed. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md` |
| P2-21 | PENDING | Outright six-key storage rename supersedes compatibility inputs; backend README still names old settings. Operator amendment and corrected README evidence missing. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md` |
| P2-22 | RECORDED | Private storage namespace/legacy compatibility, quarantine/authorization refusals and zero-byte foreign denial recorded in 02-16/17. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md` |
| P2-23 | PENDING | Per-plan full backend runs absent for 02-03..06, 02-08/09 (prior gates reused); separate E2E absent for 02-03/04/06 (combined gates reused). 02-13/14 full runs had 1 failure each; later fixes/reruns are recorded, not clean original runs. Package build evidence missing. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md` |
| P2-24 | RECORDED | Summaries attest false tracked Keycloak defaults, injected providers and quiet-host unchanged Phase 8 budgets. Environment-file bytes are not independently inspected by this audit. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md` |
| P2-25 | PENDING | ADRs0008/0009 remain Proposed; required reset, human review, strict visual/contrast, per-plan gates and provenance are unresolved. Task 2 and requirement status edits are outside this task. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md` |
| PACKAGE-BUILDS | PENDING | No complete recorded build/typecheck/lint/test execution set for all five packages; 02-03/04/06/08/09 record partial checks, not all package builds. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md` |
| RUNTIME-PROVENANCE | PENDING | 02-10..14 PostgreSQL proofs omit exact executed commands and measured revision/tree for each separate run; 02-10 also omits numeric proof counts. Task commits and prepared validation commands cannot supply missing run evidence. | `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md`, `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md` |

## Measured revisions and Git trees

These resolve recorded abbreviated revisions; trees below are Git tree object ids. The visual baseline additionally records its own SHA-256 input-tree digest, which is not a Git tree id. A task commit does not establish the revision of a separately run proof.

| Recorded revision | Full commit | Git tree |
|---|---|---|
| 0a484807 | 0a4848079480e4653d770765a31d241de12ac925 | 26887b0c6dede13f721dd257768eb18dc5ee9ce0 |
| 53430695 | 53430695ffd142ca711733c7ce263ecc0f945150 | 1cf68365d166cbf25f2e97370bb35651d5a7865f |
| 514b16dc | 514b16dc368b089cb604f3b3bdd66e839f95d4e7 | 49de4c2028b483cca2293bdf01ff31bc7128d010 |
| 46107d1a | 46107d1a3055a0799e4312faf39d29580dc529bd | 9fcfcc7372fe9cb5b66c9121700362c41b7df8e6 |
| 472666ae | 472666ae501fe79d28c40f9241714c0bc1f2050e | dffdaff2e4e33cac3afbcc042470b26b1c7afad0 |
| 57e00544 | 57e00544880b60c7e11c3f52102c218b798a9b35 | f1620a89170386deb355c53ad3020b52328861d5 |
| 2f06f068 | 2f06f06898d5ee55e5010d70b08c52939c37a371 | c34698cb2386617ff864dcb5ad7d99ddd0088990 |
| 8cea4508 | 8cea4508c4a7bd7e1a74a96ff6217c29ae9ceba2 | dd5ce9fa591f25b50b7be5938e1e20ff5015b36b |
| bd4cec25 | bd4cec25c188e1a0b6c568ba944b94c262db9eaa | c369e55dade06fd31bc3f4b955236c15a3bf77d7 |
| bf1308bc | bf1308bc23adfacf8acc248d7e0add6cb6bad95b | 198e7b57bde63a9d8a92c2cb20a7fac3b038a4a4 |
| a1a907aa | a1a907aaa20eb5538ce7fa9f93577c57713b0be3 | d304e3ca27c07ef53292cf866a9a68706144fc1b |
| dbf86b76 | dbf86b764c58f586b69563a256925e31b12b2cc1 | af7c25fff6409246e7924cd0a26964799990adbb |
| 815f8852 | 815f88522fd8fd109121b52f89d0471325aed70f | 7d2b1ba485a8bf783b95dff2513d80c8f02c5c47 |
| c62749ad | c62749adc6ac2639c29b628601b16f11763a8c64 | 416fa31a6083a3e48e4fdc94ee4e5a9fc8f207b7 |
| d4b12416 | d4b1241609ad141e647c624b770b93010cb1ee1f | dca7644d623bc1e2cb8b471624697b09b261562a |
| 0d0e2989 | 0d0e2989e713580f505e75dfd022f8ebddd19067 | a7df53ae31c2edd92dd07135be935d462ee904c1 |
| 2e0b457b | 2e0b457b211fa31cb2cecd9cb5c142efd2652b86 | b67b46ec7b7954b25fe8516e5126da7fbd32bdae |

## Commands and counts as recorded

Standing command vocabulary: `pnpm --dir apps/backend test`; `pnpm --dir apps/csrm typecheck`; `pnpm --dir apps/csrm test --maxWorkers=6`; `pnpm --dir apps/csrm api:check`; `pnpm --dir apps/csrm test:e2e`. Phase 8 uses `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop`, or the same valid full E2E run. These are reference commands, not executions by this audit. Separate runtime commands absent from summaries remain pending; the validation strategy is preparation, not a run log.

The following source extracts retain original counts, skips, failures, corrections, durations, revision references and gate reuse. Source prose that calls a corrected gate pass does not change the original failed counts. In particular, 02-MERGE-GATE retrospectively describes 02-14 as 3058 / 0 / 10 after correction; 02-14 itself records 3058 passed, 1 failed, 10 skipped, which is the original full run.

### 02-01 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md`

#### Revision and digest evidence

- Clean starting/current HEAD and baselineHead: `b8f67d49613c4c7579032eaab44c36d5c8122714`.
- Baseline tree: `60e3f69eedb3a8fcf61a54a113b18958a49391cc`; initial working-tree delta was empty.
- Four record digests, two verifier-control digests and 16 plan digests (02-03..02-18) are regenerated in the manifest.
- Coverage contains 233 plan/path occurrences and 198 unique baseline file digest/absence entries, read from that HEAD.

Reviewed revision stays **PENDING_REVIEW_COMMIT** until the amended batch is reviewed/committed separately. baselineHead is not an approval revision. The operator independently records the eventual full reviewed commit and whole-batch approval afterwards; material amendments require renewed review.

#### Targeted verification — 2026-10-23

| Command/check | Actual result |
|---|---|
| `node --test scripts/lms/verify-phase2-contract-batch.test.mjs` | PASS: 40 tests, 40 passed, 0 failed, 0 skipped |
| `node scripts/lms/verify-phase2-contract-batch.mjs --pending` | PASS: 4 records, 0 progress; pending approval, no implementation authorized |
| Tracked storage-key inventory | PASS: 25 files, all covered in 02-16 task scopes and delivery record; legacy names reserved for rejection/negative fixtures at implementation |
| All 18 plan file inventories versus task scopes and standing gates | PASS; no missing or extra task path |

#### Standing gate and pending prerequisites

Implementation-dependent gates remain **BLOCKED pending approval**, never passed. No runtime result follows from verifier success. Historical Phase 1 evidence does not certify this amended batch.

| Gate | Required disposition |
|---|---|
| Actual whole-batch operator decision and `--approved` | APPROVED 2026-10-23 by operator vanbui at reviewed revision `0a484807`; `--approved` passes |
| `pnpm --dir apps/backend test`, unchanged CSRM authorization matrix | BLOCKED pending implementation; full suite once per plan as required |
| CSRM typecheck, `test --maxWorkers=6`, `api:check`, full E2E | PENDING implementation standing-gate evidence; unchanged user behavior required |
| CSRM Phase 8 performance rerun | PENDING shared-backend plans, quiet host, unchanged budgets/route overrides |
| SQLite/PostgreSQL job locking, fences, identity replacement, restart/shutdown | BLOCKED pending approved implementation; preserve all 17 test/helper assertion maps |
| One-time local development reset | PENDING after approval; dev state only, no production reset or transfer |
| Frozen CSRM before/after screenshots, contrast/axe and package browser/build | PENDING; before capture precedes all token inputs; no rebaseline/relaxed masks |
| ADR 0002/0004 amendments and ADR 0008/0009 acceptance | Amendments owned by implementing 02-13/02-07; acceptance requires full implementation evidence |

#### Approval outcome

Operator vanbui approved the whole amended batch on 2026-10-23 (reviewed revision `0a4848079480e4653d770765a31d241de12ac925`, all four record digests confirmed). `node scripts/lms/verify-phase2-contract-batch.mjs --approved` passes. Plan 02-01 is complete; 02-02 onward may run within the approved records.

### 02-02 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md`

#### Results

- `node --test scripts/lms/verify-visual-evidence.test.mjs`: 15 pass, 0 fail.
- `pnpm --dir apps/csrm typecheck`: clean. `playwright test e2e/phase2-visual.spec.ts --list`: 36 tests.
- Before capture: 36 passed; `verify-visual-evidence.mjs --before before-20261022T204343Z` verified (see `02-VISUAL-BASELINE.md`).
- Review fixes made by the orchestrator: the spec now skips outside capture mode (otherwise the full CSRM E2E suite would fail 36 tests), and it waits for the detail URL after clicking (attempt 1 failed on that race).

#### Standing gate

No application, backend or shared code changed (an E2E spec that skips by default, a script and evidence only). The backend suite, CSRM unit tests and the Phase 8 rerun are not affected; the full CSRM E2E run is taken once for the phase's shared-code plans, starting with 02-05.

### 02-03 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md`

#### Results

- `--approved` and `--implementation 02-03` passed before each task; `--implementation 02-04` passes after observation 2.
- `node --test scripts/lms/workspace-packages.test.mjs scripts/lms/check-package-boundaries.test.mjs`: 17 pass, 0 fail. `node scripts/lms/check-package-boundaries.mjs`: 2 packages, 5 files, 0 violations.
- `pnpm install --frozen-lockfile --offline` succeeds. A plain install adds an empty `packages/typescript-config` importer to `pnpm-lock.yaml`; the lockfile is first in approved scope at 02-05, so that entry was reverted and lands there.

#### Standing gate

- `pnpm --dir apps/csrm typecheck`: clean. `pnpm --dir apps/csrm test --maxWorkers=6`: 248 files, 6,461 / 6,461 pass (133 s).
- No backend, CSRM runtime or shared runtime code changed (configuration packages nothing imports yet), so the full backend suite, CSRM E2E and Phase 8 rerun are taken once at 02-05, the first plan where CSRM consumes a package, covering 02-03..02-05.

### 02-04 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md`

#### Results

- `pnpm --dir packages/web-auth test`: 2 files, 94 / 94 pass. Typecheck and boundary lint clean.
- `--approved` and `--implementation 02-04` passed before each task; `--implementation 02-05` passes after observation 5.

#### Standing gate

No CSRM or backend code changed and nothing imports the package yet. The full gate (backend suite, CSRM typecheck/unit/E2E, Phase 8) runs at 02-05, covering 02-03..02-05.

### 02-05 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md`

#### Results

- `pnpm --dir packages/web-auth test`: 3 files, 104 / 104.
- `pnpm --dir apps/csrm typecheck`: clean. `pnpm --dir apps/csrm test --maxWorkers=6`: 248 files, 6,468 / 6,468 (7 new).
- `--implementation 02-06` passes after observation 8.

#### Standing gate (covers 02-03..02-05)

- Backend: `git diff 8f53cfdb HEAD -- apps/backend` is empty, so the Phase 1 gate's green backend suite at `8f53cfdb` stands; the next full backend run is with 02-10.
- CSRM E2E at `514b16dc`: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 44.0 min (2026-10-23 11:00–11:44 AEDT, quiet host, idle sleep blocked). Step 0 attempt 4 was 268 passed / 4 skipped; the 36 extra skips are the 02-02 visual-capture cells, which skip outside capture mode by design.
- Phase 8 performance (same run, desktop, five samples each, unchanged spec and budgets): 11 / 11 pass. Samples: `evidence/02-05-perf-desktop-514b16dc.json`. Delivered JS differs from the Phase 1 gate (`01-09-GATE.md`) by +23 to +38 bytes per route.

| Route | Actor | JS bytes (median / budget) | TTFB ms | LCP ms |
|---|---|---|---|---|
| /app | Requestor | 230297 / 300000 | 14 | 464 |
| /app/requests | Requestor | 261789 / 300000 | 12 | 160 |
| /app/requests/{documentId} | Requestor | 289455 / 300000 | 12 | 456 |
| /app/questionnaires/{documentId} | Requestor | 363679 / 500000 | 15 | 444 |
| /app | Security Analyst | 230297 / 300000 | 18 | 464 |
| /app/review/assessments/{documentId} | Security Analyst | 412206 / 460000 | 18 | 472 |
| /app/risks | Security Analyst | 278691 / 300000 | 22 | 208 |
| /app/risks/{documentId} | Security Analyst | 262478 / 300000 | 16 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257265 / 300000 | 18 | 472 |
| /app/admin/controls | Security Analyst | 251998 / 300000 | 15 | 452 |

### 02-06 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md`

#### Results

- `pnpm --dir packages/strapi-client test`: 36 / 36; typecheck (including the fixture) and boundary lint clean.
- `pnpm --dir apps/csrm typecheck` clean; `pnpm --dir apps/csrm test src/lib/api/transport`: 103 / 103; full CSRM unit suite 6,468 / 6,468, no test changed.
- `--implementation 02-07` passes after observation 10.

#### Standing gate

Shared-code plan. Backend unchanged. CSRM's runtime transport differs from the 02-05 gate only in where the base URL is validated, and the full unit suite is green; the full CSRM E2E and Phase 8 run is taken with 02-07, which changes the transport's credentials, covering 02-06 and 02-07 together.

### 02-07 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md`

#### Commits and observations

- Companion commit (off-surface, listed in amendment 1): authorization fixtures and strategy assertions, risk-curation E2E helper, benchmark runtime/report, midPoint journey scripts, transport docs.
- Task 1: progress observation 11. Task 2: observation 12.

#### Results before the gate

- Strategy and identity unit suites: 44 / 44. Contract unit: 4 / 4.
- Integration (12 files: authorization, matrix, transport identity, token binding, Keycloak identity, effective access, three SCIM suites, attachments): all pass on the final semantics (338 tests; matrix and authorization re-run 215 / 215 after the last change).
- Served-operations inventory check: 13 / 13.
- CSRM: typecheck clean; unit 6,469 / 6,469; `api:check` clean.

#### Standing gate (covers 02-06 and 02-07)

Second run at `46107d1a` (the amendment 2 correction; later commits change only the batch record and the shared-config test), on a quiet host with idle sleep blocked:

- Backend: `pnpm --dir apps/backend test` → **2,681 passed, 0 failed, 1 skipped** of 2,682 (2026-10-23 17:13–18:02 AEDT).
- CSRM E2E: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 43.1 min (18:02–18:45 AEDT), equal to the 02-05 gate.
- Phase 8 performance (same run, desktop, five samples, unchanged spec and budgets): **11 / 11 pass**. Samples: `evidence/02-07-perf-desktop-46107d1a.json`. Delivered JS is within −1 to +5 bytes of 02-05 on every route.

| Route | Actor | JS bytes (median / budget) | Δ vs 02-05 | TTFB ms | LCP ms |
|---|---|---|---|---|---|
| /app | Requestor | 230298 / 300000 | +1 | 14 | 444 |
| /app/requests | Requestor | 261790 / 300000 | +1 | 14 | 160 |
| /app/requests/{documentId} | Requestor | 289454 / 300000 | −1 | 13 | 468 |
| /app/questionnaires/{documentId} | Requestor | 363678 / 500000 | −1 | 14 | 152 |
| /app | Security Analyst | 230298 / 300000 | +1 | 18 | 496 |
| /app/review/assessments/{documentId} | Security Analyst | 412211 / 460000 | +5 | 19 | 460 |
| /app/risks | Security Analyst | 278692 / 300000 | +1 | 23 | 192 |
| /app/risks/{documentId} | Security Analyst | 262478 / 300000 | 0 | 16 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257266 / 300000 | +1 | 16 | 164 |
| /app/admin/controls | Security Analyst | 251999 / 300000 | +1 | 14 | 156 |

Gate: **pass** for 02-06 and 02-07.

### 02-08 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md`

#### Commits and observations

Task 1: observation 15. Task 2: observation 16, plus 17 (amendment 4). Task 3: observation 18. Companion commits: global error theme, visual exception mechanism, after-run evidence.

#### Targeted results

- `node --test packages/design-tokens/theme.test.mjs`: 7 / 7.
- `node --test scripts/lms/*.test.mjs`: 75 / 75.
- `node scripts/lms/check-package-boundaries.mjs`: 0 violations.
- CSRM `root-fallbacks` and `route-boundaries`: 93 / 93. Transport test: 94 / 94.
- Lockfile: only the `@idambox/design-tokens` link and importer.
- The plan's Task 3 verify command, `verify-visual-evidence.mjs --compare`, does not exist; the verifier's command is `--after <before> <after>`, which is what ran.

#### Standing gate

At `472666ae` (later commits change only evidence, records and one test), on a quiet host with idle sleep blocked, 2026-10-23:

- Backend: unchanged by 02-08 (no `apps/backend` change since the 02-07 gate at `46107d1a`: 2,681 passed, 0 failed).
- CSRM E2E: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 44.2 min (21:05–21:49 AEDT).
- Phase 8 performance (same run, desktop, five samples, unchanged spec and budgets): **11 / 11 pass**. Samples: `evidence/02-08-perf-desktop-472666ae.json`. Every route delivers +10 CSS bytes (the longer selector) and +12 to +19 JS bytes (the `data-theme` attribute in the document payload) against 02-07.
- CSRM typecheck: clean. `api:check`: clean.
- CSRM unit: the first run had 1 failure out of 6,469. `self-hosted-fonts.test.ts` read the font tokens from `globals.css`, which no longer holds them. It now reads `@idambox/design-tokens/semantic.css` (off-surface companion commit). Re-run: **6,469 / 6,469**.

| Route | Actor | JS bytes (median / budget) | Δ JS | Δ CSS | TTFB ms | LCP ms |
|---|---|---|---|---|---|---|
| /app | Requestor | 230310 / 300000 | +12 | +10 | 15 | 456 |
| /app/requests | Requestor | 261802 / 300000 | +12 | +10 | 14 | 172 |
| /app/requests/{documentId} | Requestor | 289469 / 300000 | +15 | +10 | 14 | 448 |
| /app/questionnaires/{documentId} | Requestor | 363693 / 500000 | +15 | +10 | 14 | 160 |
| /app | Security Analyst | 230310 / 300000 | +12 | +10 | 19 | 464 |
| /app/review/assessments/{documentId} | Security Analyst | 412230 / 460000 | +19 | +10 | 21 | 468 |
| /app/risks | Security Analyst | 278704 / 300000 | +12 | +10 | 23 | 220 |
| /app/risks/{documentId} | Security Analyst | 262492 / 300000 | +14 | +10 | 15 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257278 / 300000 | +12 | +10 | 19 | 188 |
| /app/admin/controls | Security Analyst | 252011 / 300000 | +12 | +10 | 14 | 172 |

Gate: **pass** for 02-08.

### 02-09 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md`

#### Commits and observations

Task 1: observations 19 and 20 (amendment 5). Task 2: observation 21. Lockfile: the design-tokens importer links the two pinned dev dependencies.

#### Standing gate

At `57e00544`, 2026-10-23, quiet host with idle sleep blocked:

- Backend: no `apps/backend` change since the 02-07 gate (`46107d1a`: 2,681 passed, 0 failed).
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.5 min (22:50–23:34 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-09-perf-desktop-57e00544.json`. Delivered JS is within −2 to +3 bytes of 02-08 on every route.
- CSRM lint (typegen, tsc, semantic check): clean. Unit: **6,469 / 6,469**. `api:check`: clean.
- Script tests: 128 / 128. Package tests: eslint-config 64 / 64, design-tokens 7 / 7.

Gate: **pass** for 02-09.

### 02-10 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md`

#### PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials, then tore it down. The log was checked for the password, which does not appear. Results: job schema on both engines, job invariants on both engines (corruption refusal, concurrent index creation, relations, restart), IAM identity invariants, password setup, and ai-run-boot all passed.

#### Commits and observations

- Task 1: `baa90335`, observation 22.
- Task 2: `651ac9f5` (companion) and `306adf7e`, observation 23.
- The lockfile is unchanged.

#### Standing gate

At `2f06f068`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **2,755 passed, 0 failed, 3 skipped** in 49.6 min (00:05–00:54 AEDT). The two skips beyond the 02-07 baseline are the PostgreSQL variants of the new job tests, which skip without the disposable gate and passed in the proof above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.3 min (00:54–01:38 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-10-perf-desktop-2f06f068.json`. Delivered JS is within −8 to +11 bytes of 02-09 and CSS is unchanged; this plan has no CSRM source change.
- CSRM typecheck, unit and lint: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-10.

### 02-11 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md`

#### PostgreSQL proof

The integration tests ran on SQLite and on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile). Each run used throwaway credentials, the container was torn down afterwards, and the password never appears in the logs. Every engine run uses two independent database connections.

| Run | Result | Coverage |
|---|---|---|
| Task 1 | 138 / 138 | Store unit and integration tests, plus the 02-10 schema and invariant suites |
| Task 2 | 220 / 220 | Transition unit and integration tests, plus the store integration tests |

The Task 1 store integration covers:
- concurrent identical enqueue;
- two simultaneous claimers;
- scope separation;
- collision refusal;
- terminal replay;
- a disabled application, including one disabled between the read and the claim;
- due-time boundaries before, at and after;
- expired-lease reclaim and final-attempt dead-letter;
- overflow refusal;
- user relation agreement;
- a lock wait past due using `clock_timestamp`;
- restart.

The transition integration covers:
- each operation 1 ms before, at, and after expiry;
- every stale case (wrong owner, old generation, expired lease, non-processing status) with zero row changes;
- overflow;
- a cancellation racing a completion, which yields one terminal winner;
- the retry cap and exhaustion;
- jitter bounds;
- a lease expiring during a real database lock wait.

#### Commits and observations

- Task 1: `1fd27a17`, observation 24 (record `bcf0506e`).
- Task 2: `dcca5857`, observation 25 (record `8cea4508`).
- The lockfile is unchanged.

#### Standing gate

At `8cea4508`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **2,961 tests: 2,956 passed, 0 failed, 5 skipped**, in 50.7 min (02:08–02:59 AEDT). The skips beyond the 02-07 baseline are the four PostgreSQL variants of the job suites, which skip without the disposable gate and passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.2 min (02:59–03:42 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-11-perf-desktop-8cea4508.json`. Delivered JS is 0 to −8 bytes from 02-10 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-11.

### 02-12 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md`

#### PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 83 / 83 (runner unit and integration) | Tracer dispatch to completion; persisted attempt maximum; disabling before the read, between read and claim, at the claim and before dispatch, with no attempt consumed and resumption on re-enable; recovered final reservation; due order including equality with the id tie-break; compensation refused on races; invalid payloads failing closed with no private content; late settlement against a newer generation; unknown final attempt reaching dead-letter; ineligible-head deferral |
| 2 | 67 / 67 (lifecycle unit and integration, plus the runner integration) | Bounded shutdown with a stalled handler; no second local worker; restart recovering an expired lease; a live foreign lease surviving shutdown and restart; exhaustion to dead-letter; logs free of payload content |

#### Commits and observations

- Task 1: `a179679c`, observation 26 (record `c6349501`).
- Task 2: `fd4fddfd`, observation 27 (record `bd4cec25`).
- The lockfile is unchanged.

#### Standing gate

At `bd4cec25`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,031 tests: 3,024 passed, 0 failed, 7 skipped**, in 51.7 min (04:05–04:57 AEDT). The skips beyond the 02-07 baseline are the six PostgreSQL variants of the job suites, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.4 min (04:57–05:40 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-12-perf-desktop-bd4cec25.json`. Delivered JS is −9 to +4 bytes from 02-11 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-12.

### 02-13 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md`

#### PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 127 / 128, then 17 / 17 on the corrected file | Replacement, IAM sync integration, job invariants and schema, identity invariants, user lock |
| 2 | 409 / 411, then 5 / 5 on the corrected role-migration file (also 5 / 5 on SQLite) | Every identity and job suite after the move |

#### Commits and observations

- Task 1: `e48bc3b5`, observation 28 (record `83987e19`). Companion `49fc52df`; restore `463714ed`.
- Amendment 6: `0c5c9dc7`, confirmation `3775cde7`.
- Task 2: `80e705f3`, observation 29 (record `bf1308bc`). Companion `7149adb3` (midPoint journey scripts).
- Gate companion: `b0dbd887`.
- The lockfile is unchanged.

#### Standing gate

At `bf1308bc`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,037 tests: 3,028 passed, 1 failed, 8 skipped**, in 51.6 min (08:00–08:52 AEDT). The failure was the stale boot-order check above. After the fix, its suite passes 22 / 22 at `b0dbd887`, and that commit changes only that test file. The skips beyond the 02-07 baseline are PostgreSQL variants, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.2 min (08:52–09:35 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-13-perf-desktop-bf1308bc.json`. Delivered JS is −3 to +12 bytes from 02-12 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-13, with the one stale assertion corrected.

### 02-14 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md`

#### PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 449 / 449 | Every identity and job suite (the 02-13 list), including the new Task 1 scenarios |
| 2 | 488 / 488 | The same list plus the new bootstrap suite (both engines) and the token CLI suite |

SQLite, run separately: Task 1 sync suite 36 / 0 / 1; worker unit 11 / 11; bootstrap 6 / 0 / 1 (the skip is the PostgreSQL variant).

#### Commits and observations

- Task 1: `75562ef5`, observation 30 (record `0dd48fad`).
- Task 2: `2806bc80`, observation 31 (record `a1a907aa`).
- Gate companion: `e2fcf93b` (`tests/helpers/lms-platform-migration-runtime.ts`, outside every plan's file list).
- The lockfile is unchanged.

#### Standing gate

At `a1a907aa`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,069 tests: 3,058 passed, 1 failed, 10 skipped**, in 52.6 min (10:30–11:23 AEDT).
  - **The failure:** `lms-role-migration` "a normal boot of this release upgrades a previous-release database…" threw `ENOTEMPTY` while removing its previous-release workspace. That cleanup runs in a `finally`, so the error would also have hidden any earlier failure in that test.
  - **Reruns:** the file passed 5 / 5 three times in a row at the same revision, and it passed in both PostgreSQL proofs.
  - **Fix:** companion `e2fcf93b` makes the cleanup retry (`maxRetries: 5`), and the suite passes with it (role migration plus slugs, 11 / 11). This plan changes nothing that test exercises.
  - **Skips:** the ones beyond the 02-07 baseline are PostgreSQL variants, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.4 min (11:23–12:06 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-14-perf-desktop-a1a907aa.json`. Delivered JS is −7 to −2 bytes from 02-13 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-14, with the cleanup flake fixed.

### 02-15 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md`

#### Targeted results

- `platform-mailer.unit`: 7 / 7. Covers stub tracer, approved keys and defaults, missing and invalid configuration, address and header refusal, exact UTF-8 boundaries, concurrent isolation and closed transport results.
- `platform-mailer-provider.unit`: 10 / 10. Covers request shape and no retry, no HTTP without configuration, rejections, bounded JSON, the byte cap across chunks, sanitized exceptions, a deadline when the client ignores abort and a stalled read, and concurrent isolation.
- No network call, real key or live delivery. Provider tests use injected HTTP doubles only.

#### Standing gate

At `c62749ad` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend (`pnpm --dir apps/backend test`) | **3,171 passed, 0 failed, 17 skipped** (3,188; 2 h 9 min) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (59.9 min) |
| Phase 8 performance | **11 / 11** within budget; samples `evidence/02-15-perf-desktop-c62749ad.json` |

Against the merge gate, all 33 backend failures are gone, so the amendment-7 correction holds in the full suite, and the E2E flake did not recur. The skips are the PostgreSQL variants, unchanged from 02-14. `git status` was clean after the run.

Gate: **pass**.


### 02-16 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md`

#### Targeted results

Storage config, registration, attachment config, storage, extraction and benchmark unit suites: 205 passed, 0 failed, 1 skipped (a POSIX-mode check on Windows). After the companion: `ai-run-boot` and `keycloak-provisioning` 34 / 34.

#### Standing gate

At `d4b12416` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend | **3,268 passed, 3 failed, 17 skipped** (3,288) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (1.1 h) |
| Phase 8 performance | **11 / 11**; samples `evidence/02-16-perf-desktop-d4b12416.json` |

The three backend failures all come from one cause: the two boot unit suites' fake `extend()` dropped the private provider's methods. The companion `3fdef6cf` fixes them, and both suites pass alone (34 / 34). The full backend suite runs again at the 02-17 gate. E2E boots real Strapi with the shared storage on the renamed settings, and every attachment journey passes. `git status` was clean after the run.

Gate: **pass**, with the three fake-provider failures fixed by companion `3fdef6cf`; full-suite confirmation comes at 02-17.

### 02-17 — source: `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md`

#### Targeted results

| Suite | Result |
|---|---|
| platform-storage.unit | 11 / 11 |
| platform-storage-provider.unit | 7 / 7 |
| attachment-storage.unit | 18 / 18, 1 Windows skip |
| platform-storage-isolation.integration (real Strapi: eight concurrent LMS files round-trip; CSRM and LMS refuse each other's files before transport) | 1 / 1 |
| platform-storage-delivery.integration (unchanged CSRM headers and refusals; a foreign LMS file is refused as an integrity failure with no byte read) | 2 / 2 |
| request-attachments.integration | 49 / 49 |
| attachment-quarantine.integration | 10 / 10 |

#### Standing gate

At `0d0e2989` (Windows 11, Node 24.21.0), with no dev servers running:

| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510 |
| CSRM `api:check` | clean |
| Backend | **3,292 passed, 0 failed, 17 skipped** (3,309; 2 h 1 min) |
| CSRM E2E | **268 passed, 0 failed, 40 skipped** (51.2 min) |
| Phase 8 performance | **11 / 11**; samples `evidence/02-17-perf-desktop-0d0e2989.json` |

This run also confirms the 02-16 companion `3fdef6cf` in the full suite. The skips are the PostgreSQL variants. `git status` was clean after the run.

Gate: **pass**.

## Identity preservation artifacts

### Recorded assertion map

This map covers the 17 identity test/helper files plus the two amendment 6 tests. The outbox baseline is the parent of Task 1 commit `e48bc3b5`; Task 2 starts at `3775cde7` after observation 28 and amendment 6 confirmation. Counts below are **static assertion call sites**, counted by `\bassert(?:\.\w+)?\s*\(`. They include assertions in shared helpers and parameterized loops once; they are not executed test totals. Counts are shown as outbox baseline → Task 2 starting tree → prepared tree. Task 1 already added the stronger persistent dead-letter assertions. No scenario or assertion is deleted in Task 2. Existing test titles containing “outbox” identify historical scenarios; their persistence seam now uses jobs.

| File (relative to apps/backend/tests/) | Old seam | New seam | Assertion sites before → starting → after |
| --- | --- | --- | --- |
| `served-operations.integration.test.ts` | Internal collection deny-list included the removed collection | Internal collection deny-list includes idambox-jobs; routes/grants and inventory predicates retained | 98 → 98 → 98 |
| `iam-database-invariants.integration.test.ts` | Outbox scalar/user-target uniqueness and old schema-less fixture | Scoped job dedupe, singleton job-to-user binding, mismatch refusal; legacy fixture removes the job schema | 20 → 20 → 20 |
| `iam-scim-patch.integration.test.ts` | Outbox snapshots and subject scalar | IAM/keycloak-sync job snapshots and parsed payload subject; atomic rollback and ordered patch predicates retained | 39 → 39 → 39 |
| `iam-write-discipline.integration.test.ts` | Outbox table coordination and enqueue proof | Empty idambox_jobs UPDATE and scoped job enqueue proof; every bypass refusal retained | 25 → 25 → 25 |
| `lms-application-slugs.integration.test.ts` | Snapshot removed UID across migration/restart | Snapshot job rows across migration/restart; blocked-state and registered-source assertions retained | 37 → 37 → 37 |
| `iam-ownership.integration.test.ts` | SQLite UPDATE on removed table before deciding user read | SQLite UPDATE on idambox_jobs before the same read; busy retries, ownership and negative relation cases retained | 72 → 72 → 72 |
| `iam-keycloak-sync-worker.unit.test.ts` | Identity poller injected claim and textual shutdown warning | Generic lifecycle injected runOne, JOB_SHUTDOWN_TIMEOUT, configured one-lease drain; same locks/rollback/restart scenarios plus off-mode, bounds and jitter | 12 → 12 → 25 |
| `iam-keycloak-sync.integration.test.ts` | Outbox UID, syncStatus, scalar operation/subject; indefinite auth retries | Scoped IAM jobs, status, validated payload; generic claim generation; capped retries then persistent dead-letter (Task 1); every race/rollback/remote pair preserved | 151 → 164 → 164 |
| `lms-role-migration.integration.test.ts` | Outbox rows from the previous release compared around role migration | The previous release still proves pending work through its own outbox UID. After the upgrade no legacy work is transferred (`LEGACY_WORK_TRANSFERRED`), and a probe job queued before the migration comes through it unchanged (`JOBS_CHANGED`); all role/link/refusal predicates retained | 56 → 56 → 58 |
| `iam-scim-lifecycle.integration.test.ts` | Outbox lookup and enqueue fault injection | Scoped IAM job lookup/status and same fault injection; visibility, claims, private projections, rollback and tombstones retained | 109 → 109 → 109 |
| `iam-scim-routes.integration.test.ts` | Outbox pending assertion through HTTP harness | Scoped IAM job pending assertion; all 21 routes, grants and authentication/ownership refusals retained | 90 → 90 → 90 |
| `iam-write-discipline.unit.test.ts` | Removed UID relation binding; old-table atomic UPDATE examples | Job UID relation binding still refused; idambox_jobs atomic UPDATE expressions permitted; all semantic guard cases retained | 13 → 13 → 13 |
| `iam-schema-contract.unit.test.ts` | Independent full outbox schema transcription and no-router check | Independent full approved 17-field job schema transcription and no-router check; source/user contracts retained | 9 → 9 → 9 |
| `helpers/iam-live-scim-gate.ts` | Outbox lookup/status and scalar payload fields | Scoped IAM job lookup/status and validated payload subject; same live SCIM lifecycle and private-record assertions | 54 → 54 → 54 |
| `helpers/iam-live-keycloak-gate.ts` | Outbox pending/retry/completed lookup and subject scalar | Scoped IAM jobs with validated payload; signed session, immediate local refusal, retry and remote recovery predicates retained | 61 → 61 → 61 |
| `helpers/iam-postgres-gate.ts` | Outbox inverse-target race, four identity indexes, syncStatus and legacy generation | Singleton job-link insert race, three current identity indexes, status; claim increments generation before replacement (3); every process/race/fence scenario retained | 70 → 70 → 70 |
| `helpers/iam-process-runner.ts` | Removed UID, compatibility status projection, old worker claim barrier | Scoped jobs and status; generic runner afterClaim barrier with IAM handler; singleton link insert/restore fixture; positive jitter sample preserves retry-not-due assertion | 0 → 0 → 0 |
| `platform-job-invariants.integration.test.ts` | Generic fixtures incorrectly used identity handler type | Only the three approved fixture literals become invariant-fixture; every predicate unchanged | 29 → 29 → 29 |
| `platform-job-schema.integration.test.ts` | Generic schema restart fixtures incorrectly used identity type | schema-fixture in type/digest/type assertion; identical meaningful operation/subject/user/generation payload and restart assertions | 32 → 32 → 32 |

The invariant fixture diff is exactly the three reviewed type substitutions. The approved 28-assertion preservation requirement is unchanged; the static inventory counts 29 call sites, including the metadata-column assertion in the data helper. Schema-fixture payload equality still compares the complete operation/subject/user/generation object before and after restart. The singleton relation race changes the obsolete inverse-user uniqueness seam to the approved per-job binding uniqueness, preserving one successful contender, one rejected contender, restoration and subsequent completion assertions.

The worker unit suite retains stalled dependency, bounded drain, duplicate-worker refusal, transaction-local timeouts, abort rollback, database-timeout rollback and restart after stopping the poll delay. It uses the generic lifecycle's runner seam and retains a referenced test timer while the production worker timer is unreferenced. Off-mode inertness, handler eligibility, configuration bounds and overflow-safe capped jitter are explicit additional cases.


Later 02-14 evidence separately records worker call sites 25 → 50 and sync assertions 116 → 194; these use that plan’s baseline and must not replace the transition map’s earlier counts. The 17-file map plus two amendment-6 files is static preservation evidence, not a runtime total or semantic approval. General bearer/azp/SCIM/development-bridge assertions are in `apps/backend/tests/lms-transport-identity.*`, `lms-token-binding.integration.test.ts`, `keycloak-identity.*`, CSRM transport tests and the unchanged policy/record-scope matrix (credential plumbing adapted; amendment 7 adds notification rows).

## Approved records and amendments

Original whole-batch approval: vanbui, 2026-10-23, `0a4848079480e4653d770765a31d241de12ac925`. Current reviewed revision: `53430695ffd142ca711733c7ce263ecc0f945150`. Four exact immutable record digests and coverage live in `docs/contract-gaps/lms-platform-packages-approval.md`; all seven amendments are pinned sources.

1. Amendment 1: auth harness/route inventory/package exports and task coverage; reviewed `f1784b03`.
2. Amendment 2: 26 omitted human routes and six corrective task paths; reviewed `459f9e3a`.
3. Amendment 3: Windows shared-config test import correction in plan order; reviewed `9949c859`.
4. Amendment 4: Windows transport test temporary-directory correction in plan order; reviewed `d6ff0379`.
5. Amendment 5: semantic export expectations; reviewed `0b5c6872`.
6. Amendment 6: two identity-consistent job fixtures; reviewed `0c5c9dc7`.
7. Amendment 7: merge `b94c2162`, control change `26f724ff`, correction `815f8852`; reviewed `53430695`. Human confirmation of session-labelled reviews remains a separate outstanding item.

The backend README amendment does not yet exist. No new approval, reset, ADR acceptance or requirement completion is inferred here.

## Implementation artifacts by approved plan

These are the exact manifest coverage paths, not proof that each command ran. Environment-file paths are omitted from this readable inventory; their contents are prohibited.

### 02-03

- `pnpm-workspace.yaml`
- `packages/typescript-config/package.json`
- `packages/typescript-config/base.json`
- `packages/typescript-config/nextjs.json`
- `scripts/lms/workspace-packages.test.mjs`
- `packages/eslint-config/package.json`
- `packages/eslint-config/index.mjs`
- `packages/eslint-config/README.md`
- `scripts/lms/check-package-boundaries.mjs`
- `scripts/lms/check-package-boundaries.test.mjs`

### 02-04

- `packages/web-auth/package.json`
- `packages/web-auth/tsconfig.json`
- `packages/web-auth/src/oidc.ts`
- `packages/web-auth/src/oidc.test.ts`
- `packages/web-auth/vitest.config.ts`
- `packages/web-auth/src/return-to.ts`
- `packages/web-auth/src/return-to.test.ts`
- `packages/web-auth/src/index.ts`
- `packages/web-auth/README.md`

### 02-05

- `packages/web-auth/src/proxy-refresh.ts`
- `packages/web-auth/src/proxy-refresh.test.ts`
- `apps/csrm/src/lib/auth/oidc-session-refresh.ts`
- `apps/csrm/proxy.ts`
- `apps/csrm/package.json`
- `apps/csrm/src/lib/auth/oidc-auth-options.ts`
- `apps/csrm/src/lib/auth/return-to.ts`
- `apps/csrm/src/lib/auth/oidc-auth.ts`
- `apps/csrm/src/lib/auth/oidc-configuration.ts`
- `pnpm-lock.yaml`

### 02-06

- `packages/strapi-client/package.json`
- `packages/strapi-client/tsconfig.json`
- `packages/strapi-client/src/client.ts`
- `packages/strapi-client/src/client.test.ts`
- `packages/strapi-client/vitest.config.ts`
- `packages/strapi-client/src/schema-fixture.test-d.ts`
- `apps/csrm/src/lib/api/transport/server-client.ts`
- `apps/csrm/package.json`
- `pnpm-lock.yaml`

### 02-07

- `apps/backend/src/platform/keycloak-auth-strategy.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/api/csrm-current-user/routes/access.ts`
- `apps/backend/tests/lms-transport-identity.unit.test.ts`
- `apps/backend/tests/lms-transport-identity.integration.test.ts`
- `docs/references/specification.json`
- `apps/csrm/src/lib/api/generated/schema.d.ts`
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`
- `apps/backend/tests/lms-transport-contract.unit.test.ts`
- `apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts`
- `apps/backend/src/api/csrm-information-asset/routes/selected.ts`
- `apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts`
- `apps/backend/src/api/csrm-control-implementation/routes/csrm-control-implementation.ts`
- `apps/backend/src/api/csrm-request-attachment/routes/request-attachments.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/my-requests.ts`
- `apps/backend/src/api/csrm-ai-run/routes/ai-runs.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/alerts.ts`
- `apps/backend/src/api/csrm-request-note/routes/request-notes.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/my-request-status-summary.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/dashboard.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/request-assignment.ts`
- `apps/backend/src/api/csrm-risk/routes/risk-curation.ts`
- `apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts`
- `apps/backend/src/api/csrm-analyst-insight/routes/reports.ts`
- `apps/backend/src/api/csrm-risk/routes/csrm-risk.ts`
- `apps/backend/src/api/csrm-administration/routes/csrm-administration.ts`
- `apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts`
- `apps/backend/src/api/csrm-information-system/routes/selected.ts`
- `apps/backend/src/middlewares/csrm-keycloak-identity.ts`
- `apps/csrm/src/lib/api/transport/server-client.ts`
- `apps/csrm/src/lib/api/transport/server-client.test.ts`
- `apps/csrm/src/lib/api/transport/server-client-oidc.test.ts`
- `apps/csrm/e2e/production-hardening.spec.ts`
- `apps/backend/tests/lms-token-binding.integration.test.ts`
- `apps/backend/tests/iam-scim-auth.unit.test.ts`
- `apps/backend/tests/iam-scim-auth.integration.test.ts`
- `apps/backend/tests/iam-scim-routes.integration.test.ts`
- `apps/backend/tests/iam-scim-boundary.unit.test.ts`
- `apps/backend/tests/iam-scim-security.integration.test.ts`
- `apps/backend/tests/lms-effective-access.integration.test.ts`
- `apps/backend/tests/keycloak-identity.integration.test.ts`
- `apps/backend/tests/helpers/iam-live-scim-gate.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/backend/README.md`
- `docker/README.md`
- `apps/backend/config/middlewares.ts`
- `apps/backend/tests/keycloak-identity.unit.test.ts`
- `apps/csrm/playwright.config.ts`
- `apps/csrm/README.md`
- `apps/backend/tests/helpers/strapi-http-harness.ts`
- `apps/backend/tests/served-operations.integration.test.ts`
- `docs/references/served-operations.json`
- `apps/backend/scripts/lms-benchmark/cli.mjs`
- `packages/web-auth/package.json`
- `apps/csrm/src/lib/auth/return-to.ts`
- `apps/backend/tests/iam-scim-lifecycle.integration.test.ts`
- `scripts/lms/check-package-boundaries.test.mjs`

### 02-08

- `packages/design-tokens/package.json`
- `packages/design-tokens/bproton.css`
- `packages/design-tokens/semantic.css`
- `apps/csrm/app/globals.css`
- `apps/csrm/app/layout.tsx`
- `packages/design-tokens/edbright.css`
- `packages/design-tokens/theme.mjs`
- `packages/design-tokens/theme.test.mjs`
- `apps/csrm/package.json`
- `pnpm-lock.yaml`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md`
- `apps/csrm/src/lib/api/transport/server-client.test.ts`

### 02-09

- `packages/eslint-config/semantic-styles.mjs`
- `packages/eslint-config/semantic-styles.test.mjs`
- `scripts/lms/check-semantic-styles.mjs`
- `apps/csrm/package.json`
- `packages/design-tokens/package.json`
- `packages/design-tokens/fixtures/themes.html`
- `packages/design-tokens/fixtures/theme.spec.ts`
- `packages/design-tokens/README.md`
- `packages/design-tokens/fixtures/playwright.config.ts`
- `packages/design-tokens/fixtures/serve.mjs`
- `pnpm-lock.yaml`
- `packages/eslint-config/package.json`
- `scripts/lms/check-package-boundaries.test.mjs`

### 02-10

- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`
- `docs/references/idambox-datamodel.jdl`
- `apps/backend/types/generated/contentTypes.d.ts`
- `apps/backend/tests/platform-job-schema.integration.test.ts`
- `apps/backend/tests/helpers/platform-job-runtime.ts`
- `apps/backend/src/platform/jobs/database-invariants.ts`
- `apps/backend/src/platform/jobs/contracts.ts`
- `apps/backend/src/index.ts`
- `apps/backend/tests/platform-job-invariants.unit.test.ts`
- `apps/backend/tests/platform-job-invariants.integration.test.ts`

### 02-11

- `apps/backend/src/platform/jobs/store.ts`
- `apps/backend/src/platform/jobs/payload.ts`
- `apps/backend/tests/platform-job-store.unit.test.ts`
- `apps/backend/tests/platform-job-store.integration.test.ts`
- `apps/backend/src/platform/jobs/transitions.ts`
- `apps/backend/tests/platform-job-transitions.unit.test.ts`
- `apps/backend/tests/platform-job-transitions.integration.test.ts`

### 02-12

- `apps/backend/src/platform/jobs/registry.ts`
- `apps/backend/src/platform/jobs/config.ts`
- `apps/backend/src/platform/jobs/runner.ts`
- `apps/backend/tests/platform-job-runner.unit.test.ts`
- `apps/backend/tests/platform-job-runner.integration.test.ts`
- `apps/backend/src/platform/jobs/lifecycle.ts`
- `apps/backend/tests/platform-job-lifecycle.unit.test.ts`
- `apps/backend/tests/platform-job-lifecycle.integration.test.ts`
- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`
- `docs/migration/lms/JOB-RUNNER.md`

### 02-13

- `apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json`
- `apps/backend/src/iam/keycloak-sync/outbox.ts`
- `apps/backend/src/iam/identity/database-invariants.ts`
- `apps/backend/src/iam/identity/user-lock.ts`
- `apps/backend/src/iam/identity/register-identity-writes.ts`
- `apps/backend/src/keycloak/register-idambox-user-provisioning.ts`
- `apps/backend/src/bootstrap/boot-mode.ts`
- `apps/backend/types/generated/contentTypes.d.ts`
- `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md`
- `apps/backend/tests/platform-job-replacement.integration.test.ts`
- `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md`
- `apps/backend/tests/served-operations.integration.test.ts`
- `apps/backend/tests/iam-database-invariants.integration.test.ts`
- `apps/backend/tests/iam-scim-patch.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.integration.test.ts`
- `apps/backend/tests/lms-application-slugs.integration.test.ts`
- `apps/backend/tests/iam-ownership.integration.test.ts`
- `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/tests/lms-role-migration.integration.test.ts`
- `apps/backend/tests/iam-scim-lifecycle.integration.test.ts`
- `apps/backend/tests/iam-scim-routes.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.unit.test.ts`
- `apps/backend/tests/iam-schema-contract.unit.test.ts`
- `apps/backend/tests/helpers/iam-live-scim-gate.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/backend/tests/helpers/iam-postgres-gate.ts`
- `apps/backend/tests/helpers/iam-process-runner.ts`
- `apps/backend/src/iam/keycloak-sync/worker.ts`
- `apps/backend/src/iam/keycloak-sync/job-handler.ts`
- `apps/backend/src/index.ts`
- `apps/backend/tests/platform-job-invariants.integration.test.ts`
- `apps/backend/tests/platform-job-schema.integration.test.ts`

### 02-14

- `apps/backend/src/iam/keycloak-sync/job-handler.ts`
- `apps/backend/src/iam/keycloak-sync/outbox.ts`
- `apps/backend/src/iam/keycloak-sync/worker.ts`
- `apps/backend/src/iam/identity/register-identity-writes.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/iam/identity/database-invariants.ts`
- `apps/backend/src/iam/identity/user-lock.ts`
- `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts`
- `apps/backend/tests/platform-keycloak-bootstrap.integration.test.ts`

### 02-15

- `apps/backend/src/platform/mailer/contracts.ts`
- `apps/backend/src/platform/mailer/config.ts`
- `apps/backend/src/platform/mailer/service.ts`
- `apps/backend/tests/platform-mailer.unit.test.ts`
- `apps/backend/src/platform/mailer/resend-transport.ts`
- `apps/backend/tests/platform-mailer-provider.unit.test.ts`
- `docs/migration/lms/PLATFORM-DELIVERY.md`

### 02-16

- `apps/backend/src/platform/files/config.ts`
- `apps/backend/src/platform/files/register-storage.ts`
- `apps/backend/src/csrm/files/register-attachment-storage.ts`
- `apps/backend/tests/platform-storage-config.unit.test.ts`
- `apps/backend/tests/platform-storage-registration.unit.test.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/csrm/files/attachment-config.ts`
- `apps/backend/src/platform/files/private-local-provider.ts`
- `apps/backend/src/csrm/files/private-local-provider.ts`
- `apps/backend/config/plugins.ts`
- `apps/backend/scripts/lms-benchmark/cli.mjs`
- `apps/backend/tests/attachment-config.unit.test.ts`
- `apps/backend/tests/attachment-extraction.unit.test.ts`
- `apps/backend/tests/attachment-storage.unit.test.ts`
- `apps/backend/tests/harness-environment.integration.test.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/backend/tests/helpers/iam-process-runner.ts`
- `apps/backend/tests/helpers/strapi-http-harness.ts`
- `apps/backend/tests/iam-database-invariants.integration.test.ts`
- `apps/backend/tests/iam-identity.integration.test.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/tests/iam-ownership.integration.test.ts`
- `apps/backend/tests/iam-scim-auth.integration.test.ts`
- `apps/backend/tests/iam-scim-patch.integration.test.ts`
- `apps/backend/tests/iam-scim-query.integration.test.ts`
- `apps/backend/tests/iam-scim-token.integration.test.ts`
- `apps/backend/tests/iam-service-isolation.integration.test.ts`
- `apps/backend/tests/iam-source-registration.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.integration.test.ts`
- `apps/backend/tests/lms-benchmark.unit.test.ts`
- `apps/csrm/playwright.config.ts`

### 02-17

- `apps/backend/src/platform/files/storage-port.ts`
- `apps/backend/src/platform/files/namespace.ts`
- `apps/backend/tests/platform-storage.unit.test.ts`
- `apps/backend/tests/platform-storage-isolation.integration.test.ts`
- `apps/backend/src/csrm/files/storage-port.ts`
- `apps/backend/src/platform/files/send-stored-file.ts`
- `apps/backend/src/csrm/files/send-stored-file.ts`
- `apps/backend/tests/platform-storage-provider.unit.test.ts`
- `apps/backend/tests/platform-storage-delivery.integration.test.ts`
- `docs/migration/lms/PLATFORM-DELIVERY.md`

### 02-18

- `scripts/lms/verify-phase2-evidence.mjs`
- `scripts/lms/verify-phase2-evidence.test.mjs`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md`
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`
- `docs/adr/0009-swappable-design-tokens.md`

## Committed evidence directory inventory

12 desktop performance JSON files (02-05, 02-07..17), three 36-PNG capture sets each with run.json (111 capture files), and two visual crops (127 files total, including the two additional after-run diff.json files listed below). The complete committed listing below is pinned by the surface inventory; a capture’s presence is not a passing comparison.

```text
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/requestor-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/requestor-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/requestor-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/requestor-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-14-perf-desktop-a1a907aa.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/diff.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/detail-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/detail-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/detail-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-12-perf-desktop-bd4cec25.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/empty-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/empty-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/empty-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/form-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/form-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/form-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/form-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/form-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/list-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/list-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/run.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/detail-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/diff.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/form-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/form-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/form-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/detail-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-07-perf-desktop-46107d1a.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-15-perf-desktop-c62749ad.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/analyst-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/analyst-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/analyst-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/analyst-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/analyst-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/analyst-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/list-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/list-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/list-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/empty-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/empty-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/list-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/keyboard-focus-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/keyboard-focus-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/keyboard-focus-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/keyboard-focus-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/keyboard-focus-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/keyboard-focus-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/list-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/list-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/list-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-17-perf-desktop-0d0e2989.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/run.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/detail-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/list-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/empty-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/requestor-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/requestor-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/analyst-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/analyst-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/empty-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/keyboard-focus-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/keyboard-focus-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/keyboard-focus-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/overlay-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/overlay-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/overlay-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/overlay-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/overlay-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/overlay-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-08-visual-crops/requestor-shell-1440-dates.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-10-perf-desktop-2f06f068.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-08-visual-crops/analyst-shell-1440-dates.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-08-perf-desktop-472666ae.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/detail-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/detail-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/detail-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/refusal-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/refusal-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/refusal-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/form-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/overlay-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/overlay-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/overlay-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-11-perf-desktop-8cea4508.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-16-perf-desktop-d4b12416.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/run.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/empty-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/detail-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/empty-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/empty-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-09-perf-desktop-57e00544.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/requestor-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/requestor-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/refusal-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/refusal-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/refusal-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/empty-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/empty-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-05-perf-desktop-514b16dc.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/list-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/list-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/refusal-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/refusal-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/refusal-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/refusal-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/refusal-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/refusal-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/keyboard-focus-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/keyboard-focus-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/keyboard-focus-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/detail-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/analyst-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/analyst-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/analyst-shell-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/analyst-shell-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/detail-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/02-13-perf-desktop-bf1308bc.json
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/requestor-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/requestor-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/requestor-shell-375x812-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/requestor-shell-375x812-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/form-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/form-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/form-1440x900-dark.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095453Z/visual/after/overlay-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/after-20261023T095919Z/visual/after/overlay-1440x900-light.png
.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence/before-20261022T204343Z/visual/before/overlay-1440x900-light.png
```

## Visual and contrast disposition

Frozen manifest SHA-256 `85fd5dd7ece0b769e004a14b8be70c32039eee3da33569ecdbd4d2a6c09ff9a8`; before run `before-20261022T204343Z` at `2e0b457b211fa31cb2cecd9cb5c142efd2652b86`, recorded input-tree digest `011ae0f9fda6af9b1f639bb7a4a9d9173a5727485e766a5012200b770023fa2a`. 36 passed in 2.3 min. Both after sets at `472666ae` captured 36 cells in 2.8 min; final comparison refused. 19/36 cells identical in both; 17 differ across the two runs: six date cells, eleven rendering cells, seven unstable between repeats and three consistently differing list cells (3–8 pixels, max channel difference 1). Operator vanbui accepted explanations on 2026-10-23. This is an accepted exception, not zero-tolerance success. Seed-clock pinning, repeated-cell stability and any new baseline require follow-up/decision.

The isolated Chromium/axe fixture recorded 4/4, both themes at 375×812 and 1440×900, with system fonts and no external/font requests. It asserts the known EdBright conflict set; it does not prove those pairs meet WCAG. Five ratios and missing operator decision are in P2-14 above. Phase 5 retains responsibility for consuming the build-time theme contract and settling the contrast decision before consumer acceptance.

## Orchestrator runs on 2026-10-25

These were run by the orchestrating session at revision `3968dfb78f555a4cb43fad2884bc0d441a476b38`, tree `ba98f2f7f67e3d40d805ec61cb974dfb6792bd68` (Windows 11, Node 24.21.0, pnpm 11.24.0), with `pnpm_config_verify_deps_before_run=false`. `git status` was clean before and after.

### Package builds (PACKAGE-BUILDS)

Each package script listed in its `package.json` was run with `pnpm --dir packages/<name> run <script>`:

| Package | build | typecheck | lint | test |
|---|---|---|---|---|
| `@idambox/design-tokens` | no script | no script | exit 0 | exit 0, 7 / 7 |
| `@idambox/eslint-config` | exit 0 | exit 0 | exit 0 | exit 0, 64 / 64 |
| `@idambox/strapi-client` | exit 0 | exit 0 | exit 0 | exit 0, 36 / 36 |
| `@idambox/web-auth` | exit 0 | exit 0 | exit 0 | exit 0, 104 / 104 |
| `@idambox/typescript-config` | no scripts (configuration only) | | | |

The design-tokens theme fixture (`test:themes`, Chromium) was not re-run; its 4 / 4 result is in 02-09.

### PostgreSQL proofs (RUNTIME-PROVENANCE)

The disposable `iam_pg_gate` service (`docker compose --profile iam-pg-gate up -d --wait iam_pg_gate`, PostgreSQL 16.13 on `127.0.0.1:15432`, tmpfs) ran with one-time credentials generated in the invoking process. They were never printed or written to a file, and no local environment file was read. `LMS_PG_GATE_DISPOSABLE_DATABASE` confirmed the disposable database. The backend and test sources were compiled (`tsc`, `tsc -p tests/tsconfig.json`). Each file then ran alone with `node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<file>.js` from `apps/backend`. The service was stopped and removed afterwards.

| File | Tests | Passed | Failed | Skipped |
|---|---|---|---|---|
| platform-job-schema.integration | 4 | 4 | 0 | 0 |
| platform-job-invariants.integration | 52 | 52 | 0 | 0 |
| platform-job-store.integration | 31 | 31 | 0 | 0 |
| platform-job-transitions.integration | 108 | 108 | 0 | 0 |
| platform-job-runner.integration | 52 | 52 | 0 | 0 |
| platform-job-lifecycle.integration | 8 | 8 | 0 | 0 |
| platform-job-replacement.integration | 4 | 4 | 0 | 0 |
| iam-keycloak-sync.integration | 55 | 55 | 0 | 0 |
| platform-keycloak-bootstrap.integration | 12 | 12 | 0 | 0 |
| **Total** | **326** | **326** | **0** | **0** |

No test skipped, so every PostgreSQL variant ran next to its SQLite variant. This run supplies current-tree provenance for the claim, fence, retry, dead-letter, job-only replacement, restart and shutdown proofs. It does not retroactively add commands to the separate 02-10..02-14 runs, whose summaries stay as they are.

## Remaining gate

Run `node --test scripts/lms/verify-phase2-evidence.test.mjs`, then `node scripts/lms/verify-phase2-evidence.mjs --all`. The latter intentionally exits 1 while any required PENDING/FAILED item remains and prints item ids and reasons only. The execution report supplies actual results; this document does not predeclare them. No broad suite rerun is requested or performed by the verifier. Task 2 is not executed.

## Earlier failed 02-07 gate (source extract)

### First gate run failed; corrected under amendments 2 and 3

The first standing-gate run at `275d2df2` failed. The backend suite had 5 failures out of 2,682. The CSRM E2E run had 68 failures (180 passed, 40 skipped, 20 did not run).

- **Root cause:** 26 human routes were never moved onto `idambox-keycloak`. They are 24 in `csrm-questionnaire.ts` and two custom routes in `csrm-assessment-request.ts` (review queue, revert-to-draft). They had no `auth` block (so they were not among the 88 `content-api-token` settings) and took their identity from the removed global middleware, so every caller was refused. In CSRM, analysts saw "You don't have access to questionnaire reviews", and the generation and queue journeys failed. The specification already gave all 129 operations the bearer. The targeted pre-gate suites never reached these routes, so this was a gap in the review.
- **Correction (amendment 2, observation 13):** all 26 routes select the strategy with unchanged policies. The inventory has 129 human routes on `idambox-keycloak` and 21 on `source-bearer`. `lms-transport-identity.unit` now fails if any served non-SCIM route is left on the Strapi default. The harness writes a test subject below the Document Service, because the identity write guard refuses that write for a source-owned user. The SCIM lifecycle test compares against the bound row.
- **Off-surface companion (`4ce46a50`):** boot fakes in `ai-run-boot.unit` and `keycloak-provisioning.unit` provide `get('auth').register`. `contract-catalogue.integration` keeps its pinned hash by asserting and then removing the exact 02-07 delta, with the bearer on exactly the served human operations.
- **Amendment 3 (observation 14):** the operator's Windows fix to `scripts/lms/check-package-boundaries.test.mjs` (`5f26e9ac`, a 02-03 file) was restored and re-applied byte for byte, so it is recorded in plan order. That commit carries a co-author trailer, which the zero-attribution rule forbids. History is not rewritten; this is noted for the operator.
- Re-check before the second gate: the five failing backend suites pass (42 / 42 unit, 45 / 45 integration, served operations 12 / 12). Ten of the failed E2E spec files: 114 passed, 0 failed.


## Merge gate counts and corrective evidence (source extract)



| Check | Result |
|---|---|
| CSRM typecheck | clean |
| CSRM unit (`--maxWorkers=6`) | 6,510 / 6,510, 249 files |
| CSRM `api:check` | clean |
| Backend (`pnpm --dir apps/backend test`) | **3,121 passed, 33 failed, 17 skipped** (3,171) |
| CSRM E2E (`pnpm test:e2e`) | **266 passed, 1 failed, 40 skipped, 1 did not run** (51.5 min) |
| Phase 8 performance (`--project=desktop e2e/performance.spec.ts`) | 11 / 11 within budget |

### Backend failures, by cause

1. **Merged notification routes on `content-api-token` (29 tests).** The 19.1 routes still name the strategy 02-07 removed, so every call is 401: the three authorization-matrix notification rows, and the notification events, mounted notification and readability suites.
2. **No user bearer on the 19.1 operations (3 tests).** `lms-transport-contract` ("every human operation requires exactly the shared user bearer"), `lms-transport-identity` (served route count and strategy), and `contract-catalogue` (`USER_BEARER_OPERATIONS`).
3. **Role upgrade test (1 test).** `lms-role-migration`, "a normal boot of this release upgrades a previous-release database…": `IDS_MEMBERS_OR_FUNCTIONS_CHANGED`. This release's seed grants the new notification Function, which the previous release `0cf27f95` does not have.
4. **Knock-on (1 test).** `platform-job-replacement`, "fresh sqlite…", failed in the full run only. It passes 3 / 3 alone, both before and after the correction.

### E2E failure

`risk-curation.spec.ts:265` failed on desktop at `PH16_SC4_RELEASED_NO_CONTROLS`. The same journey passed on mobile, and the desktop spec passes 4 / 4 on rerun. It is a flake with no notification surface.

## After the correction (`815f8852`, with companion `be6351d1`)

Targeted runs on the corrected tree, each suite alone:

| Suite | Result |
|---|---|
| authorization-matrix.integration | 197 / 197 |
| notifications.integration | 22 / 22 |
| notification-events.integration | 26 / 26 |
| notification-readability.integration | 10 / 10 |
| notification-kinds.unit | 30 / 30 |
| contract-catalogue.integration | 33 / 33 |
| lms-transport-identity.unit | 8 / 8 |
| lms-transport-contract.unit | 4 / 4 |
| lms-role-migration.integration | 5 / 5 |
| platform-job-replacement.integration | 3 / 3, 1 PostgreSQL skip |
| served-operations (write, then check) | 12 / 12 |
| CSRM E2E `risk-curation.spec.ts`, desktop | 4 / 4 |

The full backend suite, CSRM E2E and Phase 8 run again at the 02-15 gate, after amendment 7 is approved.
