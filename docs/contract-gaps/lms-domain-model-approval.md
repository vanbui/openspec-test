# Phase 3 LMS domain model: complete approval batch

**Status: APPROVED 2026-11-05 by operator vanbui (whole batch, reviewed revision `091fa554`).** Prepared 2026-11-04 for workstream lms by plan 03-01; affected workstreams **csrm, lms, iam**. This manifest authorizes nothing until the operator records an attributed whole-batch approval and `node scripts/lms/verify-phase3-contract-batch.mjs --approved` passes. Fixed migration decisions D-01..D-30 and Phase 3 decisions P3-01..P3-19 remain binding. Context, research, the Phase 1 GO decision, the Phase 2 approval, passing tests and unattended execution never approve this batch.

## Purpose and whole-batch scope

One reviewable batch covers every shared-backend change Phase 3 makes (DOM-01..DOM-10), so one operator decision authorizes plans 03-02 to 03-17 exactly as recorded. Approve or hold all seven records together; partial approval authorizes nothing. Any later change to a record, to the verifier or its tests, or to any plan 03-02..03-17 is a material amendment that returns to this checkpoint.

| Record | Proposed delta | SHA-256 of exact bytes |
|---|---|---|
| `docs/contract-gaps/lms-domain-jdl.md` | Exact LMS JDL section (additions only), enum storage and translations, releasedAt mapping, retained types, byte-identical platform blocks, static model invariants | `aca7e10943edde4d61a190f76b0402ca697d59e36078122344b3a0c8eb904588` |
| `docs/contract-gaps/lms-domain-academic-content.md` | Exact schemas of the 9 academic and 4 content types, inverse landing, rules, private media, record-scope summary | `704e56c65e45be7a6b971ad9d92c15c14f06becf0702d0162952cc205bffd4bd` |
| `docs/contract-gaps/lms-domain-writing-tests.md` | Exact schemas of the 4 writing and 7 online-test types, both components, both text custom fields, release and token guards | `acfa9d2a528cd54509121bc9fddccff11f935b9bde03b361eee14c2a1ca4471c` |
| `docs/contract-gaps/lms-domain-practice-people-audit.md` | Exact schemas of practice, learner profile, enrolment and event log; transactional mastery; identity stays on IdamBox User | `309ecaabf59f0d13682d2ddd68dfd9b3c7ba7c3ec1c0e0279ebeb15e7a921279` |
| `docs/contract-gaps/lms-domain-seeds-people.md` | Catalogue seed (2/15/38), reference and 266-row KP seed, D-27 people, fixture subjects, realm users, seed flag, seed order | `311c67ff5ac3da2f045e3031df1f3a4787f9f73e949e67d56987f28f79c6fc6a` |
| `docs/contract-gaps/lms-domain-record-scope.md` | lms-record-scope over admitted grants, 38-operation registry, filters, parent-chain predicates, allowlist projections | `0f27bc03a364d47669255cdfc67c87effe00b683192afaadec7c85cc8d41e799` |
| `docs/contract-gaps/lms-domain-invariants-indexes.md` | Registrar, error codes, lifecycle dispositions, cross-engine keys, PostgreSQL-only indexes, boot order, test runtime, phase exit | `a206247fcbabd95e8121f68cbb86995f3355e53878c6a756afb887406e773ef1` |

Verifier controls: `scripts/lms/verify-phase3-contract-batch.mjs` (`1c5e0c9b845597be9647c47525423e3b3fa8524629c5feb395da66145dc736bc`) and `scripts/lms/verify-phase3-contract-batch.test.mjs` (`15ece08b0156d80848e819b26b4a6ceeb1f0d1f3b506f7a2e969b15b8e1c2b50`).

Each record states its exact paths, attributes, ownership, constraints, defaults, privacy, effect on csrm, lms and iam, compatibility, restart and rollback, and the tests that prove it. The JSON block below is the machine-readable binding: record, control and plan digests; coverage (every `files_modified` path of plans 03-02..03-17 mapped to the records that show it in backticks); baselineFiles (SHA-256 of every covered and no-change path at baselineHead, null when absent); baselineHead and baselineTree of the clean starting commit; and the empty initial working tree observed before preparation.

## Decisions flagged for explicit operator attention

These are proposals inside the batch. Approving the batch approves each of them as written; holding the batch is the way to change any of them.

1. **F-01 D-18 reconciliation.** Both text custom fields `global::math-markdown` and `global::math-markdown-inline` are registered unconditionally in `register()` as server-side storage only (type text), with no admin input component, editor or package (lms-domain-writing-tests).
2. **F-02 Business release field.** `releasedAt` is the business release timestamp; the framework's `publishedAt` is never release state. A submission is released only when `published` is true and `releasedAt` is set; no Phase 3 path can set either (lms-domain-jdl, lms-domain-writing-tests).
3. **F-03 Uppercase enum storage.** Every LMS enum is stored in uppercase with the listed translations from source values; enum type names gain the `Lms` prefix (lms-domain-jdl).
4. **F-04 Retained types and declined draft narrowings.** Attempt `score` stays decimal, academic dates stay datetime and optional, question and passage `images` stay multiple, option text stays inline math-markdown, question body stays optional, campus name is not unique, the question-attempt set item stays optional, and enrolment `studentName` and question-set `subject` are derived rather than stored (lms-domain-jdl).
5. **F-05 Entrance tests are denied to Tutors** until a future reviewed batch adds an explicit binding; Students reach them only through their own unrevoked assignment (lms-domain-record-scope).
6. **F-06 The dual person's CSRM Security Analyst grant.** The development Tutor and analyst person receives the existing CSRM Role Security Analyst, resolved by application csrm and name and merged with existing Roles; when that Role is absent the person receives Tutor only and the seed logs that the CSRM grant was skipped (lms-domain-seeds-people).
7. **F-07 Dropped optional indexes.** The cron scan index, the latest-attempt index and the three event-log secondary indexes are dropped; six query indexes are retained on PostgreSQL only (lms-domain-invariants-indexes).
8. **F-08 Released submissions never expose advisory drafts.** A released submission shows the Student the Tutor's feedback, correction, rubric, final score, marked time and release time, never any `aiDraft*` field (lms-domain-record-scope).
9. **F-09 One new field.** `lms-question-attempt.masteryAppliedAt` (private, server-owned) makes replaying a practice attempt idempotent; it is in neither the source nor the draft (lms-domain-practice-people-audit).
10. **F-10 Cross-workstream realm digest (iam).** Adding the four development users to `docker/keycloak/import/idambox-realm.json` changes the realm digest pinned by `docker/midpoint/e2e/journey-seed.test.mjs` (already stale since 01-09b). Resolved in the plans: 03-12 Task 2 refreshes that one pinned digest and must leave the test passing; no other iam file changes (lms-domain-seeds-people). Approving the batch approves this change.
11. **F-11 D-27 people.** Emails, usernames, fixed subjects ending 5e11, 5e12, 5e13 and 5e14, Roles, classes and local development passwords exactly as the table in lms-domain-seeds-people, section "Development people and realm fixture".

## Reviewed revision placeholder and binding rules

`reviewedRevision: PENDING_REVIEW_COMMIT` is deliberate. The orchestrator reviews these working-tree files and commits this manifest, all seven records and both verifier controls; that commit's full hash becomes the reviewed revision the operator records. baselineHead is evidence of the starting point, never a substitute reviewed revision. The review commit may contain this placeholder, avoiding a self-referential hash. The executor creates no commit.

`--pending` accepts the placeholder, validates the seven exact-byte record digests, both controls, all sixteen plan digests, plan path coverage, the baseline snapshot and the absence of no-change edits and contract-surface drift, refuses any filled approval field and any progress, and grants nothing. `--approved` fails closed while the placeholder or any pending, missing or partial approval field remains; it requires an attributed operator, a real calendar date, decision APPROVE, wholeBatch true and recordDigestsConfirmed equal to the record digests; resolves the reviewed revision in ancestry; and compares the committed record and control bytes and every immutable manifest field with the reviewed commit. It deliberately does not require the live implementation tree to equal the baseline.

## Repository-local execution progress protocol

The progress array starts empty and stays empty while pending. After approval the orchestrator records append-only observations, one per authorized task: sequence, plan, task, status (completed or in-progress, the latter only as the final entry), parent and revision (full committed hashes), exact files with before and after SHA-256 (null for absent), diffSha256 of `git diff --binary --no-ext-diff --no-textconv --no-renames <parent> <revision> --` and a contractReview (operator, date, decision compatible, acceptedBehavior of at least 20 characters explaining why the diff preserves the approved behaviour, and the same diffSha256). Paths must belong to that plan's coverage and that task's file list, never to a no-change path, and progress is serial in plan and task order. Reviewed merges from the default branch (P3-19) are recorded under integrations with their reviewed corrections; they re-anchor only the surface files they bring in.

Before each implementation task run `node scripts/lms/verify-phase3-contract-batch.mjs --approved` and `node scripts/lms/verify-phase3-contract-batch.mjs --implementation 03-NN`. The only mutable bookkeeping files are this manifest, `.planning/workstreams/lms/phases/03-lms-domain-model/03-01-SUMMARY.md` and `.planning/workstreams/lms/STATE.md`; that exemption authorizes no other edit there.

## Operator decision

APPROVED 2026-11-05 by operator vanbui: the whole batch exactly as recorded at reviewed revision `091fa554f82964f9cb79bd9630b39a993e488310`, including flagged decisions F-01..F-11, with all seven record digests confirmed. The decision was given in the orchestrating session and recorded there at the operator's instruction.

```json
{
  "version": 1,
  "batch": "lms-phase3-03-01",
  "baselineHead": "391d66f5853b60b7a76cde7de6cd79672195159b",
  "baselineTree": "2ba2348838867a887a842a80ac5ee344b39c73c7",
  "initialWorkingTree": {},
  "records": {
    "docs/contract-gaps/lms-domain-jdl.md": "aca7e10943edde4d61a190f76b0402ca697d59e36078122344b3a0c8eb904588",
    "docs/contract-gaps/lms-domain-academic-content.md": "704e56c65e45be7a6b971ad9d92c15c14f06becf0702d0162952cc205bffd4bd",
    "docs/contract-gaps/lms-domain-writing-tests.md": "acfa9d2a528cd54509121bc9fddccff11f935b9bde03b361eee14c2a1ca4471c",
    "docs/contract-gaps/lms-domain-practice-people-audit.md": "309ecaabf59f0d13682d2ddd68dfd9b3c7ba7c3ec1c0e0279ebeb15e7a921279",
    "docs/contract-gaps/lms-domain-seeds-people.md": "311c67ff5ac3da2f045e3031df1f3a4787f9f73e949e67d56987f28f79c6fc6a",
    "docs/contract-gaps/lms-domain-record-scope.md": "0f27bc03a364d47669255cdfc67c87effe00b683192afaadec7c85cc8d41e799",
    "docs/contract-gaps/lms-domain-invariants-indexes.md": "a206247fcbabd95e8121f68cbb86995f3355e53878c6a756afb887406e773ef1"
  },
  "controlDigests": {
    "scripts/lms/verify-phase3-contract-batch.mjs": "1c5e0c9b845597be9647c47525423e3b3fa8524629c5feb395da66145dc736bc",
    "scripts/lms/verify-phase3-contract-batch.test.mjs": "15ece08b0156d80848e819b26b4a6ceeb1f0d1f3b506f7a2e969b15b8e1c2b50"
  },
  "planDigests": {
    "03-02": "a96fee62b0d4ec1ce4d984c3f5f75b9461fe9127667c3cc6d7b16d5430716868",
    "03-03": "114974c27b99477c589107e0741f4435483dcc091a15142c8e4880f7de966c3e",
    "03-04": "a2b8cf07305d4d2af6bab4b26de84e7366f3ec0c77b4c93307a5f7fe293d8a35",
    "03-05": "2d22c0350a846547ea297f6a0528d4ef9af058a401d5e12627b1774a87bf94e8",
    "03-06": "a65fdd3b20279d1c53dce4125b05053db9da99422e6b31ed48a197c24119f6db",
    "03-07": "abfa205ed64b512b0e3bf7cde24217a967a740befef684424125496f59c71217",
    "03-08": "17d379dd43b2d11b8fc083ae18709785e19129d7356cbf2f5566bc15178bc4f3",
    "03-09": "e9f8d93e77cc175df5757a33f0de3515ba7e762259b244f31b3ca861588e47ed",
    "03-10": "2182e9bb89ac34fdf1c254ae67d272ed79dbec89ab53751a61bea5ea5dc668c1",
    "03-11": "4b3510417d1debe7a961d9bd41f0a766ce7d7ee783d2cfaac260e3a2388fc15e",
    "03-12": "7611e9b3979cea3bf39707813a917975dec695dba24abbc644a310858c8b7696",
    "03-13": "a9553cdf4a2d58f03eb5acd018d034264eb451bbc902c4178c0b1a9950281185",
    "03-14": "08fc67c2fad40c94127799714b077b25be3bc148677ba070b9804f24f5d03c35",
    "03-15": "9902f228a4445a89aeccc2a1f329d03667ff3bc5d015d4f47856da2b081c0e70",
    "03-16": "b72fd8b866c49b3fe03eadd63865f8b93fac5c3ee2fc15b1e29efb5a82ca7eef",
    "03-17": "b6161a072b8d9fa7adc0acf0ccfaed2a0763f7165581f8b60874cc15554ad5de"
  },
  "coverage": {
    "03-02": {
      "apps/backend/src/api/lms-level/content-types/lms-level/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-subject/content-types/lms-subject/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/rules.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/reference.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-reference.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "docs/references/idambox-datamodel.jdl": [
        "docs/contract-gaps/lms-domain-jdl.md"
      ],
      "apps/backend/src/lms/model/uids.ts": [
        "docs/contract-gaps/lms-domain-jdl.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-model.unit.test.ts": [
        "docs/contract-gaps/lms-domain-jdl.md",
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/helpers/lms-domain-runtime.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-03": {
      "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-strand/content-types/lms-strand/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-reference.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/reference.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-reference.unit.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-04": {
      "apps/backend/src/api/lms-class/content-types/lms-class/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/class.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/tests/lms-domain-class.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/model/effective-relations.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-relations.unit.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ]
    },
    "03-05": {
      "apps/backend/src/api/lms-announcement/content-types/lms-announcement/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-material/content-types/lms-material/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-class/content-types/lms-class/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-content.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-class-recording/content-types/lms-class-recording/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/api/lms-homework-video/content-types/lms-homework-video/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/model/content.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-content.unit.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ]
    },
    "03-06": {
      "apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/writing.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/tests/lms-domain-writing.integration.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/components/lms/rubric-tier.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-criterion/content-types/lms-criterion/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/types/generated/components.d.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-writing.unit.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ]
    },
    "03-07": {
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-online-test-passage/content-types/lms-online-test-passage/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/online-test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/tests/lms-domain-online-test.integration.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/components/lms/test-option.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-online-test-question/content-types/lms-online-test-question/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/components.d.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-online-test.unit.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ]
    },
    "03-08": {
      "apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-online-test-answer/content-types/lms-online-test-answer/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/attempt.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-attempt.integration.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/api/lms-exam-attempt-token/content-types/lms-exam-attempt-token/schema.json": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-attempt.unit.test.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-09": {
      "apps/backend/src/api/lms-question-set/content-types/lms-question-set/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/api/lms-question-set-item/content-types/lms-question-set-item/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/practice.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-practice.integration.test.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/practice/mastery.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/tests/lms-domain-practice.unit.test.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-10": {
      "apps/backend/src/api/lms-learner-profile/content-types/lms-learner-profile/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json": [
        "docs/contract-gaps/lms-domain-academic-content.md"
      ],
      "apps/backend/types/generated/contentTypes.d.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/lms/model/people.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/register.ts": [
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-people.integration.test.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/audit/event-log.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/src/lms/model/database-invariants.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-people.unit.test.ts": [
        "docs/contract-gaps/lms-domain-practice-people-audit.md"
      ],
      "apps/backend/tests/lms-domain-invariants.integration.test.ts": [
        "docs/contract-gaps/lms-domain-academic-content.md",
        "docs/contract-gaps/lms-domain-writing-tests.md",
        "docs/contract-gaps/lms-domain-practice-people-audit.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-11": {
      "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": [
        "docs/contract-gaps/lms-domain-seeds-people.md",
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/bootstrap/seed-lms-data.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/.env.example": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/tests/lms-domain-seeds.integration.test.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ]
    },
    "03-12": {
      "apps/backend/src/bootstrap/lms-reference-data.json": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/bootstrap/lms-knowledge-point-catalogue.json": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/bootstrap/seed-lms-reference-data.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-reference-seed.integration.test.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/keycloak/development-fixture-subjects.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "docker/keycloak/import/idambox-realm.json": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "docker/midpoint/e2e/journey-seed.test.mjs": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/src/bootstrap/seed-lms-development-data.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ],
      "apps/backend/tests/lms-domain-development-people.integration.test.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md"
      ]
    },
    "03-13": {
      "apps/backend/src/lms/scope/operations.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/lms/scope/membership.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/policies/lms-record-scope.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/tests/lms-record-scope.integration.test.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/lms/scope/filters.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/tests/lms-record-scope.unit.test.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ]
    },
    "03-14": {
      "apps/backend/src/lms/scope/projection.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/tests/lms-release-projection.unit.test.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/policies/lms-record-scope.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/src/lms/scope/predicates.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ],
      "apps/backend/tests/lms-record-scope.integration.test.ts": [
        "docs/contract-gaps/lms-domain-record-scope.md"
      ]
    },
    "03-15": {
      "apps/backend/src/bootstrap/ensure-lms-indexes.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/src/index.ts": [
        "docs/contract-gaps/lms-domain-seeds-people.md",
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-indexes.integration.test.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "apps/backend/tests/lms-domain-indexes.unit.test.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-16": {
      "apps/backend/tests/lms-domain-boot.integration.test.ts": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      "docs/performance/lms-go-no-go.md": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    },
    "03-17": {
      "docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ],
      ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": [
        "docs/contract-gaps/lms-domain-invariants-indexes.md"
      ]
    }
  },
  "baselineFiles": {
    ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": null,
    "apps/backend/.env.example": "1b08cd6476908e5f1fe7b709571fc611858a898a20b93a1287b06294feb1ddf3",
    "apps/backend/src/api/application/content-types/application/schema.json": "30c3fd19c05aa98be80c344811702bac714e55517d947ec45e28ae81106a372b",
    "apps/backend/src/api/function-api/content-types/function-api/schema.json": "323192a456e231f9b3a3946add9b623b15d328285ee75802b9f520146029c64e",
    "apps/backend/src/api/function/content-types/function/schema.json": "3db72a2692724ee164934a1acbe27c32b2d6d0742c72edf652aa29f4d0eda6c2",
    "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": "a9b7ee5a5112ac1c5f0f6a88b0db3aff2573dba350fe2267f370e58252b1dc7d",
    "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json": "d7cc35d41272b1a6f70b4dd4dc3ab386db9c0e839992f751d2797e03c3b336d3",
    "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json": null,
    "apps/backend/src/api/lms-announcement/content-types/lms-announcement/schema.json": null,
    "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json": null,
    "apps/backend/src/api/lms-class-recording/content-types/lms-class-recording/schema.json": null,
    "apps/backend/src/api/lms-class/content-types/lms-class/schema.json": null,
    "apps/backend/src/api/lms-criterion/content-types/lms-criterion/schema.json": null,
    "apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json": null,
    "apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json": null,
    "apps/backend/src/api/lms-exam-attempt-token/content-types/lms-exam-attempt-token/schema.json": null,
    "apps/backend/src/api/lms-homework-video/content-types/lms-homework-video/schema.json": null,
    "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": null,
    "apps/backend/src/api/lms-learner-profile/content-types/lms-learner-profile/schema.json": null,
    "apps/backend/src/api/lms-level/content-types/lms-level/schema.json": null,
    "apps/backend/src/api/lms-material/content-types/lms-material/schema.json": null,
    "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": null,
    "apps/backend/src/api/lms-online-test-answer/content-types/lms-online-test-answer/schema.json": null,
    "apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json": null,
    "apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json": null,
    "apps/backend/src/api/lms-online-test-passage/content-types/lms-online-test-passage/schema.json": null,
    "apps/backend/src/api/lms-online-test-question/content-types/lms-online-test-question/schema.json": null,
    "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": null,
    "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": null,
    "apps/backend/src/api/lms-question-set-item/content-types/lms-question-set-item/schema.json": null,
    "apps/backend/src/api/lms-question-set/content-types/lms-question-set/schema.json": null,
    "apps/backend/src/api/lms-strand/content-types/lms-strand/schema.json": null,
    "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json": null,
    "apps/backend/src/api/lms-subject/content-types/lms-subject/schema.json": null,
    "apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json": null,
    "apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json": null,
    "apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json": null,
    "apps/backend/src/api/role/content-types/role/schema.json": "94541d7d3a15a88afa90cbcb3d3fde7b6e203427795a7a7baeaecebfd3587f33",
    "apps/backend/src/bootstrap/ensure-lms-indexes.ts": null,
    "apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json": "a07b350508c5f1a48309880c86a9e4148d1a9907e19e1379f5bb6e4f71d31333",
    "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": null,
    "apps/backend/src/bootstrap/lms-knowledge-point-catalogue.json": null,
    "apps/backend/src/bootstrap/lms-reference-data.json": null,
    "apps/backend/src/bootstrap/seed-lms-data.ts": null,
    "apps/backend/src/bootstrap/seed-lms-development-data.ts": null,
    "apps/backend/src/bootstrap/seed-lms-reference-data.ts": null,
    "apps/backend/src/components/lms/rubric-tier.json": null,
    "apps/backend/src/components/lms/test-option.json": null,
    "apps/backend/src/index.ts": "b577570a2710cb7188345f3293bc5512b1bd5c3603cb53e5eef43acc1c86bc07",
    "apps/backend/src/keycloak/development-fixture-subjects.ts": "5ff75d7bfe84be6786416f5af9d0fc19aa62019a7752965855f4c18710d8f94f",
    "apps/backend/src/lms/audit/event-log.ts": null,
    "apps/backend/src/lms/model/attempt.ts": null,
    "apps/backend/src/lms/model/class.ts": null,
    "apps/backend/src/lms/model/content.ts": null,
    "apps/backend/src/lms/model/database-invariants.ts": null,
    "apps/backend/src/lms/model/effective-relations.ts": null,
    "apps/backend/src/lms/model/online-test.ts": null,
    "apps/backend/src/lms/model/people.ts": null,
    "apps/backend/src/lms/model/practice.ts": null,
    "apps/backend/src/lms/model/reference.ts": null,
    "apps/backend/src/lms/model/rules.ts": null,
    "apps/backend/src/lms/model/uids.ts": null,
    "apps/backend/src/lms/model/writing.ts": null,
    "apps/backend/src/lms/practice/mastery.ts": null,
    "apps/backend/src/lms/register.ts": null,
    "apps/backend/src/lms/scope/filters.ts": null,
    "apps/backend/src/lms/scope/membership.ts": null,
    "apps/backend/src/lms/scope/operations.ts": null,
    "apps/backend/src/lms/scope/predicates.ts": null,
    "apps/backend/src/lms/scope/projection.ts": null,
    "apps/backend/src/policies/lms-record-scope.ts": null,
    "apps/backend/tests/helpers/lms-domain-runtime.ts": null,
    "apps/backend/tests/lms-domain-attempt.integration.test.ts": null,
    "apps/backend/tests/lms-domain-attempt.unit.test.ts": null,
    "apps/backend/tests/lms-domain-boot.integration.test.ts": null,
    "apps/backend/tests/lms-domain-class.integration.test.ts": null,
    "apps/backend/tests/lms-domain-content.integration.test.ts": null,
    "apps/backend/tests/lms-domain-content.unit.test.ts": null,
    "apps/backend/tests/lms-domain-development-people.integration.test.ts": null,
    "apps/backend/tests/lms-domain-indexes.integration.test.ts": null,
    "apps/backend/tests/lms-domain-indexes.unit.test.ts": null,
    "apps/backend/tests/lms-domain-invariants.integration.test.ts": null,
    "apps/backend/tests/lms-domain-model.unit.test.ts": null,
    "apps/backend/tests/lms-domain-online-test.integration.test.ts": null,
    "apps/backend/tests/lms-domain-online-test.unit.test.ts": null,
    "apps/backend/tests/lms-domain-people.integration.test.ts": null,
    "apps/backend/tests/lms-domain-people.unit.test.ts": null,
    "apps/backend/tests/lms-domain-practice.integration.test.ts": null,
    "apps/backend/tests/lms-domain-practice.unit.test.ts": null,
    "apps/backend/tests/lms-domain-reference-seed.integration.test.ts": null,
    "apps/backend/tests/lms-domain-reference.integration.test.ts": null,
    "apps/backend/tests/lms-domain-reference.unit.test.ts": null,
    "apps/backend/tests/lms-domain-relations.unit.test.ts": null,
    "apps/backend/tests/lms-domain-seeds.integration.test.ts": null,
    "apps/backend/tests/lms-domain-writing.integration.test.ts": null,
    "apps/backend/tests/lms-domain-writing.unit.test.ts": null,
    "apps/backend/tests/lms-record-scope.integration.test.ts": null,
    "apps/backend/tests/lms-record-scope.unit.test.ts": null,
    "apps/backend/tests/lms-release-projection.unit.test.ts": null,
    "apps/backend/types/generated/components.d.ts": "375b501a9cdbca503ea6c4627c21196353d678698db6c263a7c358852eaace12",
    "apps/backend/types/generated/contentTypes.d.ts": "2e723ea2680d028837117fe9af1ededc9f4801d68a8a6c4608711a5baa0b7306",
    "docker/keycloak/import/idambox-realm.json": "bf1c14d351c9fca560d6726f1664d4b7297c424f81b782d35ab7951f58d05afa",
    "docker/midpoint/e2e/journey-seed.test.mjs": "cc01fd125bf34439423fbb8d96a59d7f5b40268dedde994954e6cf056df84fb3",
    "docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md": "fec01fac9dfff94b029ddee3158411dd9af39308a41edec89b040a2f620db939",
    "docs/performance/lms-go-no-go.md": "a5bcc07b06fd33a0da2563db7ca877109fa7ca2c5979ad0642c8f99009aa07f8",
    "docs/references/idambox-csrm-role-function-api-catalogue.json": "a07b350508c5f1a48309880c86a9e4148d1a9907e19e1379f5bb6e4f71d31333",
    "docs/references/idambox-datamodel.jdl": "26954f9f53c2d98037fb59a3a50c7f7a8d16c0f37836062fa82024f1f3a3625a",
    "docs/references/specification.json": "7bd3d7bf8913048fa3e48a473a8b983d0501facbb421a5129718faf93625ef23"
  },
  "reviewedRevision": "091fa554f82964f9cb79bd9630b39a993e488310",
  "approval": {
    "operator": "vanbui",
    "date": "2026-11-05",
    "decision": "APPROVE",
    "wholeBatch": true,
    "recordDigestsConfirmed": {
      "docs/contract-gaps/lms-domain-jdl.md": "aca7e10943edde4d61a190f76b0402ca697d59e36078122344b3a0c8eb904588",
      "docs/contract-gaps/lms-domain-academic-content.md": "704e56c65e45be7a6b971ad9d92c15c14f06becf0702d0162952cc205bffd4bd",
      "docs/contract-gaps/lms-domain-writing-tests.md": "acfa9d2a528cd54509121bc9fddccff11f935b9bde03b361eee14c2a1ca4471c",
      "docs/contract-gaps/lms-domain-practice-people-audit.md": "309ecaabf59f0d13682d2ddd68dfd9b3c7ba7c3ec1c0e0279ebeb15e7a921279",
      "docs/contract-gaps/lms-domain-seeds-people.md": "311c67ff5ac3da2f045e3031df1f3a4787f9f73e949e67d56987f28f79c6fc6a",
      "docs/contract-gaps/lms-domain-record-scope.md": "0f27bc03a364d47669255cdfc67c87effe00b683192afaadec7c85cc8d41e799",
      "docs/contract-gaps/lms-domain-invariants-indexes.md": "a206247fcbabd95e8121f68cbb86995f3355e53878c6a756afb887406e773ef1"
    }
  },
  "progress": [
    {
      "sequence": 1,
      "plan": "03-02",
      "task": 1,
      "status": "completed",
      "parent": "0a5322fab6d2e967123992c7058230ccb4fb4d5b",
      "revision": "be6dd0fc2b3a213f460e39505c8dc0bcf88bca96",
      "files": {
        "apps/backend/src/api/lms-level/content-types/lms-level/schema.json": {
          "before": null,
          "after": "cfeab10ae50024833c1fc1dd6237465322ada148782ea1a9cc469dbd0c10cd17"
        },
        "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json": {
          "before": null,
          "after": "e4603d1949568ffe37ceeb5964f2c57b800bd65ec86f4073e03cf15c9f60f77c"
        },
        "apps/backend/src/api/lms-subject/content-types/lms-subject/schema.json": {
          "before": null,
          "after": "800bbb2ac04594764889f0f0278f8fbc049049c0af20b7e3ac4d91b3cb254fec"
        },
        "apps/backend/src/index.ts": {
          "before": "b577570a2710cb7188345f3293bc5512b1bd5c3603cb53e5eef43acc1c86bc07",
          "after": "27d81147976495cff558d85b1cde3ffc2f97ec9635a3a6e0656864ba02e1e806"
        },
        "apps/backend/src/lms/model/reference.ts": {
          "before": null,
          "after": "15576d874b05f79d0f9837af756ea239ee5c9bbc821555b90f40b26905458bee"
        },
        "apps/backend/src/lms/model/rules.ts": {
          "before": null,
          "after": "0ed220ad12a198da2c0f049c3e46423c42684a24fb4f5eb9e9f73fd334ed7d6c"
        },
        "apps/backend/src/lms/register.ts": {
          "before": null,
          "after": "435e31a881fac38f88c53d2864bebac1f3ab8884d64b0be26729b3a5b544d387"
        },
        "apps/backend/tests/lms-domain-reference.integration.test.ts": {
          "before": null,
          "after": "40661491bbb05f846ea8a1ce634396f078fae41fdf565b4f77fb2fe75ea69dda"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "2e723ea2680d028837117fe9af1ededc9f4801d68a8a6c4608711a5baa0b7306",
          "after": "1ab92e017b164208d703d014897bc4ffbee398df79b668c063de252ba558c003"
        }
      },
      "diffSha256": "7a48ed7a6f75f62c1116870427ac65a242bef31c2f6a6063833aeef2f1987d08",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-04",
        "decision": "compatible",
        "acceptedBehavior": "Adds the three approved reference schemas exactly as recorded, registered unconditionally through registerLmsModel; only LMS UIDs gain rules and the bulk guard, so CSRM and IAM document writes pass through unchanged. Reference integration test 20/20.",
        "diffSha256": "7a48ed7a6f75f62c1116870427ac65a242bef31c2f6a6063833aeef2f1987d08"
      }
    },
    {
      "sequence": 2,
      "plan": "03-02",
      "task": 2,
      "status": "completed",
      "parent": "d8151a9b7020e5c269c8996fa72806b28149073a",
      "revision": "1e9a71956d042079193b36e8bea7a848918abc8a",
      "files": {
        "apps/backend/src/lms/model/uids.ts": {
          "before": null,
          "after": "75482ee784311183b7eb5038c7c3c227822e51735f5e6470e06e19d60e4b1236"
        },
        "apps/backend/tests/lms-domain-model.unit.test.ts": {
          "before": null,
          "after": "165f8207412f5701d235a5c50fa53906cb8eb83f4dab0f7e5174409ed78e027c"
        },
        "docs/references/idambox-datamodel.jdl": {
          "before": "26954f9f53c2d98037fb59a3a50c7f7a8d16c0f37836062fa82024f1f3a3625a",
          "after": "4d2632896cd75ce6bb31fd719146cfee2436908c931b6339e14c838bbfad2f51"
        }
      },
      "diffSha256": "20d00e2d1da3d1673eb3831fe3102f34b8f7600a30251a6f289a56c3df4c8679",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-04",
        "decision": "compatible",
        "acceptedBehavior": "Appends the approved LMS section to the shared JDL with no deletion, so CSRM and IAM entities, Role, grantsGeneration and IdamboxJob stay byte-identical; adds the frozen UID registry and a static invariant test (6/6) that checks the section against the record.",
        "diffSha256": "20d00e2d1da3d1673eb3831fe3102f34b8f7600a30251a6f289a56c3df4c8679"
      }
    },
    {
      "sequence": 3,
      "plan": "03-02",
      "task": 3,
      "status": "completed",
      "parent": "71880045532c5d31d5e534f2d89f8b1dad2b1fdb",
      "revision": "fe7298c0b7e6d163432ea4d67116d73941bbf885",
      "files": {
        "apps/backend/src/index.ts": {
          "before": "27d81147976495cff558d85b1cde3ffc2f97ec9635a3a6e0656864ba02e1e806",
          "after": "9de853de3c71101c1ce8cad5d27a4cefc7e2e8afb53c14d56542b7d628b66c20"
        },
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": null,
          "after": "30324f36e91b4f997ecab9e1a3ec63b3b490c9c7e3e6ece8738660ad35ebe8e4"
        },
        "apps/backend/tests/helpers/lms-domain-runtime.ts": {
          "before": null,
          "after": "56da5c94ad88ac9fe5a7924d9d5b25789a17fab89fcca1e3e421953876b1f32a"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": null,
          "after": "268e1d784fe138bace8b05ce1a87950d86e55a25520f7b38b59808b3715483d7"
        },
        "apps/backend/tests/lms-domain-reference.integration.test.ts": {
          "before": "40661491bbb05f846ea8a1ce634396f078fae41fdf565b4f77fb2fe75ea69dda",
          "after": "51671d1363d660d0ddeff3729364481f0a6d507dcaa1b7236cd36c664ab2c705"
        }
      },
      "diffSha256": "6c403b483c0aba6ea24a070cf6e03b13c3968aaf9179f77031039363e1d5deb8",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-04",
        "decision": "compatible",
        "acceptedBehavior": "Adds ensureLmsDatabaseInvariants after the existing role invariants and before seeds; it only reads and creates the four approved LMS unique keys from metadata and refuses corrupt LMS rows, leaving CSRM and IAM tables untouched. Invariant and reference suites 30 pass, PostgreSQL variants deferred to the 03-16 gate.",
        "diffSha256": "6c403b483c0aba6ea24a070cf6e03b13c3968aaf9179f77031039363e1d5deb8"
      }
    },
    {
      "sequence": 4,
      "plan": "03-03",
      "task": 1,
      "status": "completed",
      "parent": "6a2b09a041c8a85cd5c8d6ea2c312e70cbae024a",
      "revision": "94c6122570370c94d5d3fc449ae8d51a168de813",
      "files": {
        "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json": {
          "before": null,
          "after": "456bce1e01e6f6c339d6399d7926d1284ab7d503228729144bc0c183dab3bc29"
        },
        "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json": {
          "before": null,
          "after": "df4b873527b62c5b81fb4cae913165bfdae59fe4469b0e9a969f6466f282370a"
        },
        "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": {
          "before": null,
          "after": "c9fcea6ab1bf2d91e66d378acb568ecea318ac11d2b7816780bdc7c09169522a"
        },
        "apps/backend/src/api/lms-strand/content-types/lms-strand/schema.json": {
          "before": null,
          "after": "eade37eb39cb9333dde1b00589d87d01e4f87c5c62c800f6ffac697401b5265c"
        },
        "apps/backend/tests/lms-domain-reference.integration.test.ts": {
          "before": "51671d1363d660d0ddeff3729364481f0a6d507dcaa1b7236cd36c664ab2c705",
          "after": "7c8e50c6b16ae3bc5028912696a399a7bd90f29a57eed5e58b7263527c025719"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "1ab92e017b164208d703d014897bc4ffbee398df79b668c063de252ba558c003",
          "after": "792f065014fc1079356724a2cd1b0a0b5cc8cc3aa9debab6d8648c79c66177a6"
        }
      },
      "diffSha256": "05f459f400f37966242bff0cda9ed288af78b9ed9eb2cf98097a6711d2502ceb",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-04",
        "decision": "compatible",
        "acceptedBehavior": "Adds the four approved academic reference schemas exactly as recorded, registered unconditionally with LMS on and off; only lms_ tables and generated LMS types change, so CSRM and IAM content types are untouched. Reference and model suites 34 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "05f459f400f37966242bff0cda9ed288af78b9ed9eb2cf98097a6711d2502ceb"
      }
    },
    {
      "sequence": 5,
      "plan": "03-03",
      "task": 2,
      "status": "completed",
      "parent": "70d6742c5b8529723fe524564752d2abb436ee1f",
      "revision": "2e3c85c32ab2f02095a7a9a9582cdfb9afde53ee",
      "files": {
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "30324f36e91b4f997ecab9e1a3ec63b3b490c9c7e3e6ece8738660ad35ebe8e4",
          "after": "59726af2e0a183edee74843e560cf9b90f9602222c4e196a79274c7b4c2b27d2"
        },
        "apps/backend/src/lms/model/reference.ts": {
          "before": "15576d874b05f79d0f9837af756ea239ee5c9bbc821555b90f40b26905458bee",
          "after": "c6efdb5ed1faf740b753f446af0b201dfb9cf5fc0b47e3690a376d23e8bfd42e"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "268e1d784fe138bace8b05ce1a87950d86e55a25520f7b38b59808b3715483d7",
          "after": "d344d3529b11cd47682fbd948976a1a69964d2ca1dc732177e3397acc45ca8a0"
        },
        "apps/backend/tests/lms-domain-reference.integration.test.ts": {
          "before": "7c8e50c6b16ae3bc5028912696a399a7bd90f29a57eed5e58b7263527c025719",
          "after": "a67e1c662662d167d8bba657cc89e3bd750134b07c8acf513e0f9e39d5145b93"
        },
        "apps/backend/tests/lms-domain-reference.unit.test.ts": {
          "before": null,
          "after": "431a7208e5379c73661f73d288e242a7fd7c70f36c73559ae444a2fb37ce4848"
        }
      },
      "diffSha256": "dc53ffba2717fc862eb910e8bd6c956e759545715a3f667aa4173a24dcadf518",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-04",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved academic identity rules and unique keys for the four new reference types inside the LMS registrar and invariant list; only LMS UIDs are affected, so CSRM and IAM writes and boot invariants are unchanged. Reference unit and integration plus invariant suites 54 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "dc53ffba2717fc862eb910e8bd6c956e759545715a3f667aa4173a24dcadf518"
      }
    },
    {
      "sequence": 6,
      "plan": "03-04",
      "task": 1,
      "status": "completed",
      "parent": "641efe02668a2eceebfc63491221a7a2652e9675",
      "revision": "8b068d460f4081d1517aff404964f8ac20c7238d",
      "files": {
        "apps/backend/src/api/lms-academic-period/content-types/lms-academic-period/schema.json": {
          "before": "456bce1e01e6f6c339d6399d7926d1284ab7d503228729144bc0c183dab3bc29",
          "after": "a7f8d811990caf0e53cec0b20bb77254d0e734aa5d273442b34e1618dd7e29ae"
        },
        "apps/backend/src/api/lms-class/content-types/lms-class/schema.json": {
          "before": null,
          "after": "01d18001f2df7a243f34b83f80832e656ddec3bd57d1219273180a40fd3dbff9"
        },
        "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": {
          "before": null,
          "after": "919fe8f87f94c3851d3b20c09a7360f3ba27e17512f33725ddc8ccb1e50230c0"
        },
        "apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json": {
          "before": "e4603d1949568ffe37ceeb5964f2c57b800bd65ec86f4073e03cf15c9f60f77c",
          "after": "186d3eec57c66af8f022b43087428f4665b99b9b30f2fb372adcc5630fa812f9"
        },
        "apps/backend/src/lms/model/class.ts": {
          "before": null,
          "after": "a6242e498d1b35a9e1479a4e4d799ebb86e5321a7d1c7a65d042e185b788cc6f"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "435e31a881fac38f88c53d2864bebac1f3ab8884d64b0be26729b3a5b544d387",
          "after": "bb1194086b2b3eb5704de8c90da332f4eefe0d8a4694530c9b01f3af4966b8ea"
        },
        "apps/backend/tests/lms-domain-class.integration.test.ts": {
          "before": null,
          "after": "5c24edcb69b0e1af08357587b20792ecea4ee2d2f0ba2fa718e10a3724bb7d29"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "792f065014fc1079356724a2cd1b0a0b5cc8cc3aa9debab6d8648c79c66177a6",
          "after": "88db4cd5ab62fb614699466306a32e7522a17adba68cf449ff91796a8468ba19"
        }
      },
      "diffSha256": "12572fa380c91e1edfd9f1dbd85036e464899a1ce5f5d8c3f22418047bd11215",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved lms-class and lms-module schemas and the classes inverse on subject-level and academic period, registered with LMS on and off; students and tutors are two one-way relations to IdamBox User whose schema is unchanged. Class and module creates require their parents, and the registrar composes several rules per UID without changing existing reference rules. Class and model suites 20 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "12572fa380c91e1edfd9f1dbd85036e464899a1ce5f5d8c3f22418047bd11215"
      }
    },
    {
      "sequence": 7,
      "plan": "03-04",
      "task": 2,
      "status": "completed",
      "parent": "435d80d50fee8b8674cbafa90c17b8be7152050f",
      "revision": "2aedc6c9489684c7e4d0e170a30147360a52ebe6",
      "files": {
        "apps/backend/src/lms/model/class.ts": {
          "before": "a6242e498d1b35a9e1479a4e4d799ebb86e5321a7d1c7a65d042e185b788cc6f",
          "after": "b48b9459c4be173d22624dee03164078ffd7083165a1e3fccc1ef32f211c67cf"
        },
        "apps/backend/src/lms/model/effective-relations.ts": {
          "before": null,
          "after": "d58701d7d5ea14f13d9ade6a16e1b11397c92a3d70d8ce7b3fd12a082f3d11f8"
        },
        "apps/backend/tests/lms-domain-class.integration.test.ts": {
          "before": "5c24edcb69b0e1af08357587b20792ecea4ee2d2f0ba2fa718e10a3724bb7d29",
          "after": "418291518db0f5ccf06368965c55c8312d9c80c3c12094f4d12bbff14bc14a8d"
        },
        "apps/backend/tests/lms-domain-relations.unit.test.ts": {
          "before": null,
          "after": "bcf036b81d5ea0567c5a561a0c0e541de9c19ad2e4ae1409e1c7e80a63d99267"
        }
      },
      "diffSha256": "5dd63905dc3a962101fef9bf3608313fdb366e80b40dff24eed7e5802d079024",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the pure effective-relation resolver and the class, module and parent-side guards from the approved record; rules run only for LMS UIDs, so CSRM and IAM writes are unchanged. Required parents, membership conflict, assessment type, date windows and delete guards are proved through the Document Service and bulk deletes. All LMS domain suites 91 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "5dd63905dc3a962101fef9bf3608313fdb366e80b40dff24eed7e5802d079024"
      }
    },
    {
      "sequence": 8,
      "plan": "03-05",
      "task": 1,
      "status": "completed",
      "parent": "51161abc29537f2222d1d30db1e9500c42df9d33",
      "revision": "2559b6fffc9fb456ffa74c9333a41060035a4a75",
      "files": {
        "apps/backend/src/api/lms-announcement/content-types/lms-announcement/schema.json": {
          "before": null,
          "after": "9da1e543a9fe19ee33ce6ed49ea7a0717f8cc8fb6c4d082088a4f773fc78683b"
        },
        "apps/backend/src/api/lms-class/content-types/lms-class/schema.json": {
          "before": "01d18001f2df7a243f34b83f80832e656ddec3bd57d1219273180a40fd3dbff9",
          "after": "e4545a41809958dca57ad1ad6f8bded7d163a2f98c0d9c1d91b325e15535b436"
        },
        "apps/backend/src/api/lms-material/content-types/lms-material/schema.json": {
          "before": null,
          "after": "f87e375e2f9b92ce7cd05dec18bdaa1388b7012bed82c3f96146dcf8ccb8c7b5"
        },
        "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": {
          "before": "919fe8f87f94c3851d3b20c09a7360f3ba27e17512f33725ddc8ccb1e50230c0",
          "after": "ef365a4b5050edfff486c01ca7d89773a04cc14280fb2b0a592ad7709d6cc887"
        },
        "apps/backend/tests/lms-domain-content.integration.test.ts": {
          "before": null,
          "after": "10e66f1ab92ac024773dfead0ed2f5f133ff1ab8b2137f9afccfb738543ffafc"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "88db4cd5ab62fb614699466306a32e7522a17adba68cf449ff91796a8468ba19",
          "after": "32bf5f4fa5f2b4d27fde66073d053317fac4a463e1a134095536f54518271c09"
        }
      },
      "diffSha256": "5e5075d04e064d4a976661477b0aedd358c2d9e60cc9cc30445a1904dddb027b",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved announcement and material schemas with private media and the class and module inverses, registered with LMS on and off; only lms_ tables and generated LMS types change. Content and model suites 14 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "5e5075d04e064d4a976661477b0aedd358c2d9e60cc9cc30445a1904dddb027b"
      }
    },
    {
      "sequence": 9,
      "plan": "03-05",
      "task": 2,
      "status": "completed",
      "parent": "779071dc589cfa727889b37997a9d5394e3aa77b",
      "revision": "1e5c74fab48c1ddd9f7f1d6a34a2ce98af73c219",
      "files": {
        "apps/backend/src/api/lms-class-recording/content-types/lms-class-recording/schema.json": {
          "before": null,
          "after": "6f9c00dd63409dea46c17e9f8638d9659a9151f08cba107842eab987ce90cd5a"
        },
        "apps/backend/src/api/lms-homework-video/content-types/lms-homework-video/schema.json": {
          "before": null,
          "after": "1699ad9d7211eb9a42eb6890da624f395ec057339837b04fa1d2db2cfd1ba652"
        },
        "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": {
          "before": "ef365a4b5050edfff486c01ca7d89773a04cc14280fb2b0a592ad7709d6cc887",
          "after": "18555d93322bdf6aa8023dd7af51e49180905f0c4ab270b016c55898f37be0dc"
        },
        "apps/backend/tests/lms-domain-content.integration.test.ts": {
          "before": "10e66f1ab92ac024773dfead0ed2f5f133ff1ab8b2137f9afccfb738543ffafc",
          "after": "2ebb419edf376acd1bd643a32caf44cfe42f1d543c4e55fc12266b1052cefd4d"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "32bf5f4fa5f2b4d27fde66073d053317fac4a463e1a134095536f54518271c09",
          "after": "c0c83407cd2440ab874e542c5e1b322aa5b3a6598120dc2dbcb30744fc0eae02"
        }
      },
      "diffSha256": "9c4d01dfa1a0458c4cf14ae9fe284df57f87761877ad826b7eb7596bb9f1d26c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved class-recording and homework-video schemas with provider-neutral video fields and private media, and the two module inverses in the record's final attribute order; no provider, subscriber or operation is added. Content and model suites 20 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "9c4d01dfa1a0458c4cf14ae9fe284df57f87761877ad826b7eb7596bb9f1d26c"
      }
    },
    {
      "sequence": 10,
      "plan": "03-05",
      "task": 3,
      "status": "completed",
      "parent": "109e02cbb032a3382adee25801b115871536efd9",
      "revision": "25f71b6c1200ed7180bac807a6a4e4e8fc1f9259",
      "files": {
        "apps/backend/src/lms/model/content.ts": {
          "before": null,
          "after": "0517dc932a78ae0754ecf055b99b2e4727f459dda5009f67b92b754af8c62a57"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "bb1194086b2b3eb5704de8c90da332f4eefe0d8a4694530c9b01f3af4966b8ea",
          "after": "35aa4b35b9889264d4d302dff0850411276a8cd43f78a4bd1c20bfd93fa41f8a"
        },
        "apps/backend/tests/lms-domain-content.unit.test.ts": {
          "before": null,
          "after": "3d1bcfa6b11c502774db0dc9f371cf07a5a43cf665446728f1e5ebf0d498fb63"
        }
      },
      "diffSha256": "dd275b2f537ec0de06fc75b62f61e45c1dcc13a9590903a597570b33760087f3",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved content rules for the four content UIDs and the module side through the LMS registrar only; CSRM and IAM writes are unchanged. Required module, module-side unlink and delete guards (document and bulk), audience values and window order are proved by the content unit suite; all LMS domain suites pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "dd275b2f537ec0de06fc75b62f61e45c1dcc13a9590903a597570b33760087f3"
      }
    },
    {
      "sequence": 11,
      "plan": "03-06",
      "task": 1,
      "status": "completed",
      "parent": "5e1a1276997e9d9cf1d0b755c59e875fc76d73a1",
      "revision": "b94fe381b19dd86c208289a9813fb121789be36e",
      "files": {
        "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": {
          "before": "18555d93322bdf6aa8023dd7af51e49180905f0c4ab270b016c55898f37be0dc",
          "after": "f865288e6db75193243c98bc68078ea1e74ffd3bdfafd26b0e01f6d14ab5b523"
        },
        "apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json": {
          "before": null,
          "after": "30f2624620e1d1925fc4e52d977f5135ff7c7c0cab30148234e7547f7bbb4781"
        },
        "apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json": {
          "before": null,
          "after": "7a01b6848578f8598cfd6d0e906eb23de995f0454cc4726b664e4cc7e47c73be"
        },
        "apps/backend/src/lms/model/writing.ts": {
          "before": null,
          "after": "cf3effb9bfb5ba48fe915aa977833225f7d2e2d519df5b577d2b45ed74adf4e7"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "35aa4b35b9889264d4d302dff0850411276a8cd43f78a4bd1c20bfd93fa41f8a",
          "after": "0834db28fce5d1b00b4281255fa7a8917e6362851c5256a15ace871d2c1551d6"
        },
        "apps/backend/tests/lms-domain-writing.integration.test.ts": {
          "before": null,
          "after": "33dfd1472609ef62f761c997ee4d7a54560ffd7a0ad358a8b62f850832d1650c"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "c0c83407cd2440ab874e542c5e1b322aa5b3a6598120dc2dbcb30744fc0eae02",
          "after": "923070246d4fd97ce8256e3bc12b240288e54cd2307f66fb90ab0abfb8dae16d"
        }
      },
      "diffSha256": "fa6c8982762565448c338d785479f61cbce772633733b8914761b3daf9852be2",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved writing homework and submission schemas and the module inverse, registered with LMS on and off, with the release guard on effective state and in database lifecycles for the submission UID only; the idambox-job and IdamBox User schemas are unchanged. Unreleased read-back and four refusal tests leave the row unchanged. Writing and model suites 24 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "fa6c8982762565448c338d785479f61cbce772633733b8914761b3daf9852be2"
      }
    },
    {
      "sequence": 12,
      "plan": "03-06",
      "task": 2,
      "status": "completed",
      "parent": "b7d03c86f9db2b011b979763c68147edbafb67f0",
      "revision": "590cdc715e849a90971118dba75bfee742970913",
      "files": {
        "apps/backend/src/api/lms-criterion/content-types/lms-criterion/schema.json": {
          "before": null,
          "after": "f2dd99d06c5421c0d1ea6b591518e6e8a1f3b6bcaa1f3d43ca8d6c7e4ca97f62"
        },
        "apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json": {
          "before": null,
          "after": "f0b8958deeddc181b395eb5f52c0ffa1de4d03c1a50544af371500238291a16a"
        },
        "apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json": {
          "before": "30f2624620e1d1925fc4e52d977f5135ff7c7c0cab30148234e7547f7bbb4781",
          "after": "880ca5ba54c57ae9ee6b9d67b062639bedb7877aee9cb56fb401b4082f65809e"
        },
        "apps/backend/src/components/lms/rubric-tier.json": {
          "before": null,
          "after": "96ea77ce96a9622501ce60dafd3f54c61acfecc0e8a27bb7d8b7fbe3c9c6b2ec"
        },
        "apps/backend/tests/lms-domain-writing.integration.test.ts": {
          "before": "33dfd1472609ef62f761c997ee4d7a54560ffd7a0ad358a8b62f850832d1650c",
          "after": "05b60d6261c759d5069e3a720cf2fb9de5a2294d476c5860e21e61d9ab83a8fa"
        },
        "apps/backend/types/generated/components.d.ts": {
          "before": "375b501a9cdbca503ea6c4627c21196353d678698db6c263a7c358852eaace12",
          "after": "cdd5ce6c7421e9d5d646050161bc4d38e83b7671edcfe6e913719bbc00232dd9"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "923070246d4fd97ce8256e3bc12b240288e54cd2307f66fb90ab0abfb8dae16d",
          "after": "bb47c27c932314ae89256856e051769f972d3d8ae46183da0f8972587f0668b1"
        }
      },
      "diffSha256": "9c8ac4eb98044c279eca405c863de1d63a908ca83e6b259ca6821a8cb52b34af",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved rubric-tier component, criterion and writing AI settings single type and the homework criteria relation, registered with LMS on and off; only lms_ and components_lms_ tables and generated LMS types change. Component, criterion and settings tests pass; writing and model suites 30 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "9c8ac4eb98044c279eca405c863de1d63a908ca83e6b259ca6821a8cb52b34af"
      }
    },
    {
      "sequence": 13,
      "plan": "03-06",
      "task": 3,
      "status": "completed",
      "parent": "098431bb0cde25e05ac436ac98ba174c4a8c613d",
      "revision": "9526d96445e1573a61257e77756501ff4984f3f5",
      "files": {
        "apps/backend/src/lms/model/writing.ts": {
          "before": "cf3effb9bfb5ba48fe915aa977833225f7d2e2d519df5b577d2b45ed74adf4e7",
          "after": "3c001950f124aa23b7d132a7c7aafb693315ab180b7c79bc7d7dbff8a491d385"
        },
        "apps/backend/tests/lms-domain-writing.unit.test.ts": {
          "before": null,
          "after": "38a7b3fa858e9045e42aaa5f5ddc00d219a3be16ffca51d01a78e7e1eb29f42b"
        }
      },
      "diffSha256": "c2766229ad6d35e1d9088a51a1dc31cf664a2b2b5cd0d7b66cc07248134ea0f3",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved writing rules in writing.ts through the LMS registrar only; the release guard stays caller-independent and no queue, cron, dispatch or worker is added. Every behaviour bullet has a named unit test over the real registrar; all LMS domain suites pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "c2766229ad6d35e1d9088a51a1dc31cf664a2b2b5cd0d7b66cc07248134ea0f3"
      }
    },
    {
      "sequence": 14,
      "plan": "03-07",
      "task": 1,
      "status": "completed",
      "parent": "5120bf12caa67fb0723eb270ccb45cfacbd366ad",
      "revision": "adaa4a6ffaf1be872e598ce895ef2da8c8b078c6",
      "files": {
        "apps/backend/src/api/lms-module/content-types/lms-module/schema.json": {
          "before": "f865288e6db75193243c98bc68078ea1e74ffd3bdfafd26b0e01f6d14ab5b523",
          "after": "dba2882bec63764ea12d2b59a9ccc144015dce99917e0a0792ba0121e2424a79"
        },
        "apps/backend/src/api/lms-online-test-passage/content-types/lms-online-test-passage/schema.json": {
          "before": null,
          "after": "d5cba0418130270829ac31c56d423283fa475051890b093667a9351a98ab7884"
        },
        "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": {
          "before": null,
          "after": "f8e98459f912b961954ec75319fe61ce0a9737671e36cefeae7f90b8f444103c"
        },
        "apps/backend/src/lms/model/online-test.ts": {
          "before": null,
          "after": "c069bde8548e8220e5008251228a2d859975affdcdd741f729388422fe81fe3c"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "0834db28fce5d1b00b4281255fa7a8917e6362851c5256a15ace871d2c1551d6",
          "after": "11647968e3f8298f357ec2a9853a993c07d660132b499825be001ce7f0d14580"
        },
        "apps/backend/tests/lms-domain-online-test.integration.test.ts": {
          "before": null,
          "after": "0920e414ae33558d797233579b809ff7e20c0f04d766fc8f2be923d3f1ad957a"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "bb47c27c932314ae89256856e051769f972d3d8ae46183da0f8972587f0668b1",
          "after": "93d311594458505c5701d2e3d8cb7e24d3e09042d1673f64de4671548b8f9019"
        }
      },
      "diffSha256": "da1c683d6dd470dc34505bc7bae07b31f5eb3426e99aeed221d9716a33d99f4b",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Registers the two approved text custom fields unconditionally in register(), adds the approved online-test and passage schemas and the module inverse, and the target, duration and passage-parent rules for LMS UIDs only. Boot with LMS off and on resolves both global custom fields; a long multi-line body round-trips byte-identical. Online-test and model suites 16 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "da1c683d6dd470dc34505bc7bae07b31f5eb3426e99aeed221d9716a33d99f4b"
      }
    },
    {
      "sequence": 15,
      "plan": "03-07",
      "task": 2,
      "status": "completed",
      "parent": "b96d47f24fdbc286f19efeb2d2bd33ee2a1d6a2d",
      "revision": "a0dd34adc155c68408fcbb7ab39a7fc26a17650d",
      "files": {
        "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": {
          "before": "c9fcea6ab1bf2d91e66d378acb568ecea318ac11d2b7816780bdc7c09169522a",
          "after": "1d15747c5cf774d256376fa360fc778bbf22df41f3f2d456f62f35b9af8eeccf"
        },
        "apps/backend/src/api/lms-online-test-question/content-types/lms-online-test-question/schema.json": {
          "before": null,
          "after": "5787f090aa79cbbf42a137b49ac52b82ab464f88e575c91a49fc95e4285c5d7c"
        },
        "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": {
          "before": "f8e98459f912b961954ec75319fe61ce0a9737671e36cefeae7f90b8f444103c",
          "after": "ee5e6d94fc1d5f828cb2090df0f77f6f6171cd5aeb4816b2155540b771bc2972"
        },
        "apps/backend/src/components/lms/test-option.json": {
          "before": null,
          "after": "5e82ee5847eebfefad0e854899ed408e3e7ae8aab52dd49449f420ac83e7962c"
        },
        "apps/backend/tests/lms-domain-online-test.integration.test.ts": {
          "before": "0920e414ae33558d797233579b809ff7e20c0f04d766fc8f2be923d3f1ad957a",
          "after": "473e48773312f0df1a67638c7f087bacd2b9ec2262a33d373217bcfebd08ffff"
        },
        "apps/backend/types/generated/components.d.ts": {
          "before": "cdd5ce6c7421e9d5d646050161bc4d38e83b7671edcfe6e913719bbc00232dd9",
          "after": "ee5bf609241b50cb51eeabe3956ce7e7e5b680d403b408193069927922da491d"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "93d311594458505c5701d2e3d8cb7e24d3e09042d1673f64de4671548b8f9019",
          "after": "c7d7c18ad025c3bf4d08b0562de4b85afb6df8a11f52aeea7a2fdc2cfdb23895"
        }
      },
      "diffSha256": "63c23e23ac1ed170a3486339fab9364be43224bca90089ee66ef95bd045595e1",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved test-option component and question schema and the online-test and knowledge-point inverses, registered with LMS on and off; only lms_ and components_lms_ tables and generated LMS types change. A three-option question round-trips in order with isCorrect preserved. Online-test and model suites 20 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "63c23e23ac1ed170a3486339fab9364be43224bca90089ee66ef95bd045595e1"
      }
    },
    {
      "sequence": 16,
      "plan": "03-07",
      "task": 3,
      "status": "completed",
      "parent": "579719ed867b47c798ef5346bdd48311b6eaf802",
      "revision": "d509c84741c8bf70d316c318a32cab1901a1feb7",
      "files": {
        "apps/backend/src/lms/model/online-test.ts": {
          "before": "c069bde8548e8220e5008251228a2d859975affdcdd741f729388422fe81fe3c",
          "after": "7c5165f464b759dc0953858cbd4ff6f262c47db96fd535da4a37394e73a14a33"
        },
        "apps/backend/tests/lms-domain-online-test.integration.test.ts": {
          "before": "473e48773312f0df1a67638c7f087bacd2b9ec2262a33d373217bcfebd08ffff",
          "after": "acfc3eef5146aed954e17303bc28e3999c39da67fe3dcbfb65a3b804815c63bb"
        },
        "apps/backend/tests/lms-domain-online-test.unit.test.ts": {
          "before": null,
          "after": "6a1de844d9d5ca6fcec1e0fadf30174e9c79578e9fb1cb1d154ef689e95c837c"
        }
      },
      "diffSha256": "1deb847d3330053309f4cb02fe7173dbcd9aac94503ba0e2517a44d91f893537",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved online-test, passage, question and module-side rules in online-test.ts for LMS UIDs only; no grading, import or authoring is added. Every behaviour bullet has a named test, with partial updates through the real Document Service; all LMS domain suites pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "1deb847d3330053309f4cb02fe7173dbcd9aac94503ba0e2517a44d91f893537"
      }
    },
    {
      "sequence": 17,
      "plan": "03-08",
      "task": 1,
      "status": "completed",
      "parent": "3c95b75e2d056989a411116d059c5ed931ba43e4",
      "revision": "a829d87953ae4180c539dd6927704350f9b71fad",
      "files": {
        "apps/backend/src/api/lms-knowledge-point/content-types/lms-knowledge-point/schema.json": {
          "before": "1d15747c5cf774d256376fa360fc778bbf22df41f3f2d456f62f35b9af8eeccf",
          "after": "a18e26850abea24b2fe188fe5ae00afb990dc48e8195efead1404bae244bcb58"
        },
        "apps/backend/src/api/lms-online-test-answer/content-types/lms-online-test-answer/schema.json": {
          "before": null,
          "after": "3cc72ebb02ca9dbfcd344fe38ea43b5014ee240f40711fac979e1d10d66a603e"
        },
        "apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json": {
          "before": null,
          "after": "2b3de6fff12d7885e01dd600358c469aa30881b1fb4f902d5f12a91919a6d5f3"
        },
        "apps/backend/src/api/lms-online-test/content-types/lms-online-test/schema.json": {
          "before": "ee5e6d94fc1d5f828cb2090df0f77f6f6171cd5aeb4816b2155540b771bc2972",
          "after": "8419d6675be250c2af74ec1bd695a9ab330dcbd425a7470562378eb4507bcd57"
        },
        "apps/backend/src/lms/model/attempt.ts": {
          "before": null,
          "after": "9b95eb3d883818e79df4209560a1d6e901085b3ca4023c51059234daa9dbb259"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "11647968e3f8298f357ec2a9853a993c07d660132b499825be001ce7f0d14580",
          "after": "10d0ec215b7487a3634407555978752cd2942502936a1a248be5d886db328c3e"
        },
        "apps/backend/tests/lms-domain-attempt.integration.test.ts": {
          "before": null,
          "after": "7d0d67f7afae916ea8bc254646271377ce85ba1ea87305deed6b6773d4e9a20a"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "c7d7c18ad025c3bf4d08b0562de4b85afb6df8a11f52aeea7a2fdc2cfdb23895",
          "after": "265971a57d77c9d2fda27f246645bc167c973f08a9dcd09c6317f125eed8e41d"
        }
      },
      "diffSha256": "8a88870620da3d82dedd9bfcdbfdc9b3a83c8203706d4f0c7f0786bea7320b29",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved attempt and answer schemas and the online-test and knowledge-point inverses, registered with LMS on and off, with derived pair keys, forged-key and parent-immutability refusals and the cross-test answer rule for LMS UIDs only; no start, submit or grading handler is added. Attempt and model suites 22 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "8a88870620da3d82dedd9bfcdbfdc9b3a83c8203706d4f0c7f0786bea7320b29"
      }
    },
    {
      "sequence": 18,
      "plan": "03-08",
      "task": 2,
      "status": "completed",
      "parent": "1622d40eae7f3cfa9ea6502db4d5fa38bb11b5be",
      "revision": "1776760c56702bd441d244cde80c33d14b27c5dd",
      "files": {
        "apps/backend/src/api/lms-exam-attempt-token/content-types/lms-exam-attempt-token/schema.json": {
          "before": null,
          "after": "04cbb994a15b5a156b01de6fc82659653b084d5c104834502e5607d0d6c66282"
        },
        "apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json": {
          "before": null,
          "after": "903c89b9c9b657b33e333969a1630ad08efaded094f478c185f58a7af4629488"
        },
        "apps/backend/src/lms/model/attempt.ts": {
          "before": "9b95eb3d883818e79df4209560a1d6e901085b3ca4023c51059234daa9dbb259",
          "after": "074a99c1cd8b2f0b7b4c8dd8e5f1a3934a414c079ca5f150c958be6633c13228"
        },
        "apps/backend/tests/lms-domain-attempt.integration.test.ts": {
          "before": "7d0d67f7afae916ea8bc254646271377ce85ba1ea87305deed6b6773d4e9a20a",
          "after": "4699fb2f386bcb2a4656899283ba29e4e83f1f3a449e907987b21136c84adf08"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "265971a57d77c9d2fda27f246645bc167c973f08a9dcd09c6317f125eed8e41d",
          "after": "781da9e81edd9d2054cc3ffcb65a6b88daa3cd595eb984ddb5967763f703f494"
        }
      },
      "diffSha256": "67f34d22d19bfe8c102078fe537145a0f006c4095da1662d2777f332d2c2ef25",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved assignment and exam-attempt token schemas with the assignment key, immutability and server-owned bookkeeping rules and a token write refusal for LMS UIDs only; no issue, send, revoke or redemption path exists, and a token is never a login session. Attempt suite 28 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "67f34d22d19bfe8c102078fe537145a0f006c4095da1662d2777f332d2c2ef25"
      }
    },
    {
      "sequence": 19,
      "plan": "03-08",
      "task": 3,
      "status": "completed",
      "parent": "520ee0592cdfb379c7a8ea063d81b99a3f5eae09",
      "revision": "30894462ff03258b4b612abb14c6e1f32885b3f1",
      "files": {
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "59726af2e0a183edee74843e560cf9b90f9602222c4e196a79274c7b4c2b27d2",
          "after": "45e2973b4e43c43cf9448ea189ae468774a350d7b2f2231bad3978c6a8dc37a7"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "10d0ec215b7487a3634407555978752cd2942502936a1a248be5d886db328c3e",
          "after": "a356d718472a6b29baff6e36cf84772febbfc816165845e9dd1759be212ff255"
        },
        "apps/backend/tests/lms-domain-attempt.unit.test.ts": {
          "before": null,
          "after": "46faf200095f519ed7f83a92bf5aa169f41fd67cc87e85a64601306d7f617f5b"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "d344d3529b11cd47682fbd948976a1a69964d2ca1dc732177e3397acc45ca8a0",
          "after": "a8a0d424ebc2bd67b792879574c6e08a306c22b1dfe3ac2ac81459217159a1e6"
        }
      },
      "diffSha256": "d8b138a5b102f482b200b3f46cff10827debf114ec86c718055d555fdd063d9a",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the four approved LMS unique keys to the boot invariant list and the token lifecycle guard for the token UID only; CSRM and IAM tables and boot steps are unchanged. Key, race, duplicate-hash and bulk-refusal tests pass on SQLite; all LMS domain suites pass; PostgreSQL race variants run at the 03-16 gate with LMS_PG_GATE_REQUIRED=true.",
        "diffSha256": "d8b138a5b102f482b200b3f46cff10827debf114ec86c718055d555fdd063d9a"
      }
    },
    {
      "sequence": 20,
      "plan": "03-09",
      "task": 1,
      "status": "completed",
      "parent": "dc8f0bacc3cc1b21869d5d4048f16e024f434011",
      "revision": "ff8cfc59ed7f3ded9b032f4844953cf1393ed0c8",
      "files": {
        "apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json": {
          "before": null,
          "after": "36fad215ce87e2499d9a079504caf30df7eb6450a655757cc447474ada9c5549"
        },
        "apps/backend/src/api/lms-question-set-item/content-types/lms-question-set-item/schema.json": {
          "before": null,
          "after": "8f9bed55db103a41b72e176c73262d04080f657d96553172d639af63b5f06e4f"
        },
        "apps/backend/src/api/lms-question-set/content-types/lms-question-set/schema.json": {
          "before": null,
          "after": "937482acfe2e48dc3eec7fe7bab4d3d82a943dbfc0b81c836bff18902c2e3b54"
        },
        "apps/backend/src/lms/model/practice.ts": {
          "before": null,
          "after": "1d03d1af915405b73abe914ffec384fd5b26e1d53ed497df29faf39725d154dc"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "a356d718472a6b29baff6e36cf84772febbfc816165845e9dd1759be212ff255",
          "after": "a5d0439c002cab4b3fe445e9fc94f82a4e22255250e318e4c6c9b1484b9a5dd5"
        },
        "apps/backend/tests/lms-domain-practice.integration.test.ts": {
          "before": null,
          "after": "e68a7e809dbc1c65efd52ae98ba073df146799e42655a01ee12e7072c1078590"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "781da9e81edd9d2054cc3ffcb65a6b88daa3cd595eb984ddb5967763f703f494",
          "after": "3a13d9ff2e70cd21f7bb8c5fb943c52b0c4005c76b796dfe8192a045275199df"
        }
      },
      "diffSha256": "23c9e62320d82e6a1e93849b7c6c2edce770295b282d68e94cff0a43b412bb59",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved question-set, item and practice-attempt schemas, registered with LMS on and off, with derived set and item keys, forged-key and parent-immutability refusals, the owner chain for attempts and source answers, a server-set attempt time and delete guards for LMS UIDs only; no mastery update, practice route or contract change. Practice and model suites 24 pass, PostgreSQL variants deferred to 03-16.",
        "diffSha256": "23c9e62320d82e6a1e93849b7c6c2edce770295b282d68e94cff0a43b412bb59"
      }
    },
    {
      "sequence": 21,
      "plan": "03-09",
      "task": 2,
      "status": "completed",
      "parent": "d7b3effd8f0bbf5dadeb1743703bf5ce5fcd8da2",
      "revision": "daf172b04d0d7fafa5a4c829770a123f60bd804a",
      "files": {
        "apps/backend/src/lms/model/practice.ts": {
          "before": "1d03d1af915405b73abe914ffec384fd5b26e1d53ed497df29faf39725d154dc",
          "after": "5fb8d80728956f7e49514872ea4a91b82438e72b0265f3a04eee39210114bb57"
        },
        "apps/backend/src/lms/practice/mastery.ts": {
          "before": null,
          "after": "bcf94c085f695f6cef6eed6e336fb2373efffb499d9d7fc522b53d7ee56a3909"
        },
        "apps/backend/tests/lms-domain-practice.unit.test.ts": {
          "before": null,
          "after": "aa41ceb978c968ce5d3fb675715cdd93653fe8f7926191620d605ca62b9c5411"
        }
      },
      "diffSha256": "2635ac2a0a06831fae6a09103c0e0badeb8de0bbea6ed1527ce3cf546c894558",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the pure mastery computation (no framework import) and the transactional, idempotent application of a practice attempt to its item, with row locks on PostgreSQL and no swallowed failure; the create-path middleware is defined but not yet registered, and no route or contract changes. Unit suite 9 pass.",
        "diffSha256": "2635ac2a0a06831fae6a09103c0e0badeb8de0bbea6ed1527ce3cf546c894558"
      }
    },
    {
      "sequence": 22,
      "plan": "03-09",
      "task": 2,
      "status": "completed",
      "parent": "76dfff4fe09c199a40a60f5be6cbd278f55ea1fc",
      "revision": "beb582e03926cecb5d1ebc346a4233e7a225f939",
      "files": {
        "apps/backend/src/lms/model/practice.ts": {
          "before": "5fb8d80728956f7e49514872ea4a91b82438e72b0265f3a04eee39210114bb57",
          "after": "6ad76f834d60d34741f3ffc40a35432ab6c43f7e8549309c38f25b2f5d7c16cf"
        }
      },
      "diffSha256": "0a22f5998c0c74b06a57b149992c5ec1a6b277d547e0d9251678fc0ab0277e6f",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Corrects the task 2 PostgreSQL row lock from FOR UPDATE to FOR NO KEY UPDATE, which removes the deadlock between concurrent practice-attempt creates on one item found by the task 3 race test while still serializing mastery writers; no other behaviour changes. Practice unit and integration suites pass on SQLite and PostgreSQL.",
        "diffSha256": "0a22f5998c0c74b06a57b149992c5ec1a6b277d547e0d9251678fc0ab0277e6f"
      }
    },
    {
      "sequence": 23,
      "plan": "03-09",
      "task": 3,
      "status": "completed",
      "parent": "8e5f9b54b254d1dd3ee1d4c2b1e56cecd8444cdf",
      "revision": "ddf63e52bcfb4c352b5e3a16c83458d32f542dae",
      "files": {
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "45e2973b4e43c43cf9448ea189ae468774a350d7b2f2231bad3978c6a8dc37a7",
          "after": "f06752c0e3e7ffc15a509fcaabb8a9a1be9025b3ddeb35897d97b07db1f677cf"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "a5d0439c002cab4b3fe445e9fc94f82a4e22255250e318e4c6c9b1484b9a5dd5",
          "after": "e8e72b13406e9473907346d63370bd173c800661294c0a286a04697910293594"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "a8a0d424ebc2bd67b792879574c6e08a306c22b1dfe3ac2ac81459217159a1e6",
          "after": "8706725c1df3b89b0382f75ead5c7f2837aeb2390734a4c55273d54be5cf6d9b"
        },
        "apps/backend/tests/lms-domain-practice.integration.test.ts": {
          "before": "e68a7e809dbc1c65efd52ae98ba073df146799e42655a01ee12e7072c1078590",
          "after": "ea117f2a45be5ae633cae8c4a3cb875ff74ed42d6cad8f97fc6cd140ab2da79e"
        }
      },
      "diffSha256": "81b7047699055127ae552148cbde77f4f65e0ed417e4d258b8e24b66fd9b7312",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the set and item physical keys to the boot invariants and registers the mastery middleware so a practice-attempt create and its item update share one transaction; proven atomic, idempotent and free of lost updates on SQLite and PostgreSQL 16, with set and item races leaving one row and bulk writes refused, for LMS UIDs only; no route or contract change.",
        "diffSha256": "81b7047699055127ae552148cbde77f4f65e0ed417e4d258b8e24b66fd9b7312"
      }
    },
    {
      "sequence": 24,
      "plan": "03-10",
      "task": 1,
      "status": "completed",
      "parent": "3499edb22b15ebab41ed81a3afc5c0a1ec41d80e",
      "revision": "53b55a6f49a6f27de800c2902c8a980feeb3177e",
      "files": {
        "apps/backend/src/api/lms-campus/content-types/lms-campus/schema.json": {
          "before": "df4b873527b62c5b81fb4cae913165bfdae59fe4469b0e9a969f6466f282370a",
          "after": "1159a2d2875fd4cf955309900fd2e55df452ef0f5804f679a35626ca63d7afb8"
        },
        "apps/backend/src/api/lms-learner-profile/content-types/lms-learner-profile/schema.json": {
          "before": null,
          "after": "3ae80da55ad52b11ade669c3511c0a8c45cda4feefc4ee4bc7966a5910066a8e"
        },
        "apps/backend/src/lms/model/people.ts": {
          "before": null,
          "after": "5a37c0d65fc3fce2e8d02ea98f823ff33da9a638d9b92611df4e10817332ea86"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "e8e72b13406e9473907346d63370bd173c800661294c0a286a04697910293594",
          "after": "3f8a1cfaffac48b8aa328a348d3b619f25f1d594c866b1cc4bbb0fb852390f5f"
        },
        "apps/backend/tests/lms-domain-people.integration.test.ts": {
          "before": null,
          "after": "ef4f627de85397fac4115c3a07e6d62b0da8734d8e37e974441083680bf35d62"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "3a13d9ff2e70cd21f7bb8c5fb943c52b0c4005c76b796dfe8192a045275199df",
          "after": "676ced7be8708662b8e9cd277ad18f6bdc3b01121b320bb2ced748fb7332ff5a"
        }
      },
      "diffSha256": "c8190556e60df63483672c89338f9cd493a70dec2a1938c4e671745f05dd79f9",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved learner-profile schema and the campus inverse, registered with LMS on and off, with a required, existing and immutable IdamBox User and a campus delete guard for LMS UIDs only; the IdamBox User schema, identity write path and contract are unchanged. People and model suites 26 pass on SQLite and PostgreSQL.",
        "diffSha256": "c8190556e60df63483672c89338f9cd493a70dec2a1938c4e671745f05dd79f9"
      }
    },
    {
      "sequence": 25,
      "plan": "03-10",
      "task": 2,
      "status": "completed",
      "parent": "051e081ed1d5bd4c5a96d29becf1bd94b77e8733",
      "revision": "dbd2f4e781f9fc2eb7d1b9f93f5c71f6c0fadd76",
      "files": {
        "apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json": {
          "before": null,
          "after": "b878c3f8ac06983643d30659d0a09f06327c53ce812006db6f882cf59adf5622"
        },
        "apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json": {
          "before": null,
          "after": "e03caa6c1578025f75cccad19991e41db63290da7a46bbbcab74a3666dc76765"
        },
        "apps/backend/src/lms/audit/event-log.ts": {
          "before": null,
          "after": "15913e60245646760b7393011eac6f065e66bfc925916fe7521c1c581be89469"
        },
        "apps/backend/tests/lms-domain-people.integration.test.ts": {
          "before": "ef4f627de85397fac4115c3a07e6d62b0da8734d8e37e974441083680bf35d62",
          "after": "d458dd63fadcab5b90ed130f19603f32c09c2db424d5fd2a9f56f92d1d3654db"
        },
        "apps/backend/types/generated/contentTypes.d.ts": {
          "before": "676ced7be8708662b8e9cd277ad18f6bdc3b01121b320bb2ced748fb7332ff5a",
          "after": "67cb61df5c18fa01c4d7a26d5e168593945221c048116fd514472227d5039a45"
        }
      },
      "diffSha256": "eb2380039d45d85a4e9e5329602a0bc9ec79c7489eb0b85aacb2f80c15a2404d",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the approved enrolment and event-log schemas, registered with LMS on and off, and appendLmsEvent, the validated, idempotent append path that resolves user and actor from stored IdamBox Users inside a module-private trusted context; no enrolment approval, provisioning, route or contract change, and the append-only refusals land in task 3. People and model suites 38 pass on SQLite and PostgreSQL.",
        "diffSha256": "eb2380039d45d85a4e9e5329602a0bc9ec79c7489eb0b85aacb2f80c15a2404d"
      }
    },
    {
      "sequence": 26,
      "plan": "03-10",
      "task": 2,
      "status": "completed",
      "parent": "14d9a3bd75623e54353382754371b9efba1bfb14",
      "revision": "dc132042e72d4731651e5ba02283bea9ffb2adf8",
      "files": {
        "apps/backend/tests/lms-domain-people.integration.test.ts": {
          "before": "d458dd63fadcab5b90ed130f19603f32c09c2db424d5fd2a9f56f92d1d3654db",
          "after": "8985441c332be95eec32e45e3610cbba4f55a38c454121abe4c4bc3066e9f766"
        }
      },
      "diffSha256": "f271ef0b75f57bfa59963559ef5a6fbddf0df58757fb34620c7d9b896799d9d5",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Test-only correction: the people integration test calls appendLmsEvent from the served build so its module-private trusted marker is the one the backend's append-only guard reads; no production behaviour changes.",
        "diffSha256": "f271ef0b75f57bfa59963559ef5a6fbddf0df58757fb34620c7d9b896799d9d5"
      }
    },
    {
      "sequence": 27,
      "plan": "03-10",
      "task": 3,
      "status": "completed",
      "parent": "ef99e5a4c6dcd649f45a5c6f0fba559c74a04d4b",
      "revision": "f81e6a65e6d11e14d7e999b249e21d31ebf11e62",
      "files": {
        "apps/backend/src/lms/model/database-invariants.ts": {
          "before": "f06752c0e3e7ffc15a509fcaabb8a9a1be9025b3ddeb35897d97b07db1f677cf",
          "after": "f87a4a245f97c961a3c18fff763f18946d033a3e4d4fa87ec29e0610f5c520ce"
        },
        "apps/backend/src/lms/model/people.ts": {
          "before": "5a37c0d65fc3fce2e8d02ea98f823ff33da9a638d9b92611df4e10817332ea86",
          "after": "a46b6ced2f3a908776e86ed6f65630d595eba2552a1c944de3fd1237071e38e2"
        },
        "apps/backend/src/lms/register.ts": {
          "before": "3f8a1cfaffac48b8aa328a348d3b619f25f1d594c866b1cc4bbb0fb852390f5f",
          "after": "31f29085f33db244ce1ac5228f4dc602e7a49a22b7adff110b101a18e01a45bc"
        },
        "apps/backend/tests/lms-domain-invariants.integration.test.ts": {
          "before": "8706725c1df3b89b0382f75ead5c7f2837aeb2390734a4c55273d54be5cf6d9b",
          "after": "db65ce72d1bc7ef8e12fa701d32b6b13185980b71ab2c0edb51c517ed0075a1f"
        },
        "apps/backend/tests/lms-domain-people.unit.test.ts": {
          "before": null,
          "after": "f46f77fac68005e44edb9ecf8ed199d015c8f89790dc886e2cdc619d9b6a030c"
        }
      },
      "diffSha256": "85641c27b9f15d2ac7fda1e7f3879fbb077a140b4d97eaf0c2b616142741c59e",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the profile link-table and event dedupe physical keys, per-user serialization of profile creates, profile field checks, the closed enrolment transition, the append-only event log guard on Document Service and database writes, and the campus enrolment delete guard, for LMS UIDs only; no route, provisioning or contract change. Suites 68 pass on SQLite and PostgreSQL.",
        "diffSha256": "85641c27b9f15d2ac7fda1e7f3879fbb077a140b4d97eaf0c2b616142741c59e"
      }
    },
    {
      "sequence": 28,
      "plan": "03-11",
      "task": 1,
      "status": "completed",
      "parent": "174726009a9bad3ed72fb84d3a2f2b4adf0096bf",
      "revision": "30905e539310b3b36e38a96ffb48478058e0bbe3",
      "files": {
        "apps/backend/.env.example": {
          "before": "1b08cd6476908e5f1fe7b709571fc611858a898a20b93a1287b06294feb1ddf3",
          "after": "196c7dab9bcd82e8f31af720cebe9ef75cb8e22291197c8547026a41cb3e2530"
        },
        "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": {
          "before": null,
          "after": "b45e111882a977e2a2ef075ea85301ad7457a8b7a787e95d36c57df546475889"
        },
        "apps/backend/src/bootstrap/seed-lms-data.ts": {
          "before": null,
          "after": "4922be8f5d2452e3018413da59247e13178f76066653e1f7834c3a548cba0300"
        },
        "apps/backend/src/index.ts": {
          "before": "9de853de3c71101c1ce8cad5d27a4cefc7e2e8afb53c14d56542b7d628b66c20",
          "after": "3e53278051cabccce9b70ef5e6824aa080515a7d3963d7170496105d5b108dcf"
        },
        "apps/backend/tests/lms-domain-seeds.integration.test.ts": {
          "before": null,
          "after": "9ef20533e62a711f333ec851b054bfbabc9bf9ab7eecaa8412e04faeb9fb9477"
        }
      },
      "diffSha256": "59ddfc586c1011dbc4115e27ae4cba239115af0da2fcd2110b76f65ce26b5de6",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the byte-identical bootstrap catalogue and the exact-flag, validated, transactional LMS catalogue seed wired after every CSRM and IAM seed and fixture; a fresh user is admitted to a Student operation through the birthright on an lms-bound client only and refused a Tutor-only operation; no CSRM or IAM row, route or contract change. Seed suite 14 pass on SQLite and PostgreSQL.",
        "diffSha256": "59ddfc586c1011dbc4115e27ae4cba239115af0da2fcd2110b76f65ce26b5de6"
      }
    },
    {
      "sequence": 29,
      "plan": "03-11",
      "task": 2,
      "status": "completed",
      "parent": "6896cda398d1b5e7653eac32ea2f7e78ea6d635e",
      "revision": "4621333cfb01a25aba87729d90c11edd4e1d1c96",
      "files": {
        "apps/backend/tests/lms-domain-seeds.integration.test.ts": {
          "before": "9ef20533e62a711f333ec851b054bfbabc9bf9ab7eecaa8412e04faeb9fb9477",
          "after": "dffaad5e7ccbccefb2da247b96f7ec822a19ee34f417516a02e419ad7ed35c55"
        }
      },
      "diffSha256": "13042d94111bcc0cccb96884f6bffe889b5ba8f8ae1588f0e9cd94af1ddd9f8b",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Test-only: proves the catalogue seed idempotent across boots, exact-flag with zero writes otherwise, isolated from CSRM and IAM rows and Role links, and fail-closed on a foreign Tutor Role or a corrupted catalogue before any write; the seeder is unchanged. 31 pass on SQLite and PostgreSQL.",
        "diffSha256": "13042d94111bcc0cccb96884f6bffe889b5ba8f8ae1588f0e9cd94af1ddd9f8b"
      }
    },
    {
      "sequence": 30,
      "plan": "03-12",
      "task": 1,
      "status": "completed",
      "parent": "35a38c377220149be307150af45dbbe587232d5a",
      "revision": "eb85c6c82572a877080b603d0b27a3363462e6e9",
      "files": {
        "apps/backend/src/bootstrap/lms-knowledge-point-catalogue.json": {
          "before": null,
          "after": "ab5cfcb202e4a122988b4dbac220b7a553a334f665d881e4bebd431fc187c842"
        },
        "apps/backend/src/bootstrap/lms-reference-data.json": {
          "before": null,
          "after": "d2e6d0b69437a544a368347d36c710aaa56e90a7dc3628afa76ddd43c8df5591"
        },
        "apps/backend/src/bootstrap/seed-lms-reference-data.ts": {
          "before": null,
          "after": "22aa039b3ef56f9b329be4ee954e73dbf3b6f5a4444f7586ca580e01dbee3eb7"
        },
        "apps/backend/src/index.ts": {
          "before": "3e53278051cabccce9b70ef5e6824aa080515a7d3963d7170496105d5b108dcf",
          "after": "2d896f3ab8c6c9d61bf879848e5c6c85db4122d072261dc3f79e044e7d0d9543"
        },
        "apps/backend/tests/lms-domain-reference-seed.integration.test.ts": {
          "before": null,
          "after": "392a7f733807dea77499005c859a79ce0aabbe2b1e49e12814d84c08fbdb1866"
        }
      },
      "diffSha256": "ef3a1ea3555f8c27b69451967c0dd13416edb482dbe69695642d3452d125d7ad",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the record's reference data file, the 266-row knowledge-point catalogue with provenance, and the exact-flag, validated, collision-preflighted, transactional reference seed wired after the catalogue seed, writing through the reference rules for LMS UIDs only; operator-edited create-only fields survive. 16 pass on SQLite and PostgreSQL.",
        "diffSha256": "ef3a1ea3555f8c27b69451967c0dd13416edb482dbe69695642d3452d125d7ad"
      }
    },
    {
      "sequence": 31,
      "plan": "03-12",
      "task": 2,
      "status": "completed",
      "parent": "fdb6a161353ef9088cc8f9b47133db6a95a7cfe0",
      "revision": "cf6af1c5962ef042f222afcdb752fdac4e48e348",
      "files": {
        "apps/backend/src/bootstrap/seed-lms-development-data.ts": {
          "before": null,
          "after": "361bffc723b2610cdecdee725a320f3bd2586c8e00f7d3b65f68fec00c5bf732"
        },
        "apps/backend/src/index.ts": {
          "before": "2d896f3ab8c6c9d61bf879848e5c6c85db4122d072261dc3f79e044e7d0d9543",
          "after": "6c951b27bca4f0179c7edcbf62d8dc2a4acbf90c26b6d68d1c7d65c5935ebe0d"
        },
        "apps/backend/src/keycloak/development-fixture-subjects.ts": {
          "before": "5ff75d7bfe84be6786416f5af9d0fc19aa62019a7752965855f4c18710d8f94f",
          "after": "274a7f3b8f8cda424c1611a6ddf50d8d3e3a331cd795a1763f5b72a6b5b0fea7"
        },
        "apps/backend/tests/lms-domain-development-people.integration.test.ts": {
          "before": null,
          "after": "e74fc549c8c2177b2b5c7e9e60d94b71a801403d28a0b5ed0325c3483e681b05"
        },
        "docker/keycloak/import/idambox-realm.json": {
          "before": "bf1c14d351c9fca560d6726f1664d4b7297c424f81b782d35ab7951f58d05afa",
          "after": "2821d32600f33c7d437689825a7790d128b89ba2b673b90a7338af2c7165e01f"
        },
        "docker/midpoint/e2e/journey-seed.test.mjs": {
          "before": "cc01fd125bf34439423fbb8d96a59d7f5b40268dedde994954e6cf056df84fb3",
          "after": "84e7ed93ab1d9edb0b57d6b40e89eebca5aa52a5dcec32fbc632f2e8a9aff3c0"
        }
      },
      "diffSha256": "540654bd1bad08acbebecf9559bb96ec6b59e2006c653233679acaf5d7d5443b",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the four approved development people with fixed subjects to the fixture map and the local realm import, refreshes the single stale iam realm digest pin, and seeds the people, Role merges and two development classes only with the exact flag in development or test; Jane, Bob, other realm content and every CSRM fixture are unchanged. 39 pass on SQLite and PostgreSQL; journey check 7/7.",
        "diffSha256": "540654bd1bad08acbebecf9559bb96ec6b59e2006c653233679acaf5d7d5443b"
      }
    },
    {
      "sequence": 32,
      "plan": "03-13",
      "task": 1,
      "status": "completed",
      "parent": "9505bd7e57cbc81044dac9a8c072383d1198d465",
      "revision": "75e4215e5b8876b76e6537d99099ad3713a3ce44",
      "files": {
        "apps/backend/src/lms/scope/membership.ts": {
          "before": null,
          "after": "f0f7b9fd465ba56336070431e45ba9d5b67feed115be7ff94578a4e4f8b9bf27"
        },
        "apps/backend/src/lms/scope/operations.ts": {
          "before": null,
          "after": "19495e27b9f8f3c9692d6f86b019517a76de6835abbe02c298bc1e2ac6ac66bf"
        },
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": null,
          "after": "0fbf26c51a6c2488861dce29ff6ee9b4e907a5adcd0f723a9fb898f6c408dfa5"
        },
        "apps/backend/src/policies/lms-record-scope.ts": {
          "before": null,
          "after": "c161a7040f00036d47cf6bf18f0bd2803ed8ca95865cc80d1bcbb39676f0c63a"
        },
        "apps/backend/tests/lms-record-scope.integration.test.ts": {
          "before": null,
          "after": "5f7d680fe078f6197379f973050b7ffcad16ee0cebb68b965b9cff0188b258de"
        }
      },
      "diffSha256": "80f22c56a1c0bffb9697a80871dbe0fbb15fafe346456b5f8b32fcf94009c8bb",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the lms-record-scope policy, its registry with the class read, membership resolution and the class predicates, reusing only the grant gate's admission for LMS UIDs; no route, contract, CSRM policy or gate change. Integration suite 16 pass on SQLite and PostgreSQL.",
        "diffSha256": "80f22c56a1c0bffb9697a80871dbe0fbb15fafe346456b5f8b32fcf94009c8bb"
      }
    },
    {
      "sequence": 33,
      "plan": "03-13",
      "task": 2,
      "status": "completed",
      "parent": "e1bf272b361ad58453469a0378bd3d7d402aa751",
      "revision": "a10950a4fe97a209f07afa213286627d1c5a0c69",
      "files": {
        "apps/backend/src/lms/scope/filters.ts": {
          "before": null,
          "after": "338488ec1392e17bbeecc063c0927c60a30a6af690ff3172996c581f5789f53d"
        },
        "apps/backend/src/lms/scope/membership.ts": {
          "before": "f0f7b9fd465ba56336070431e45ba9d5b67feed115be7ff94578a4e4f8b9bf27",
          "after": "0cd883eade251ac89cd2f09b1cf85975d0e69e92d65cc21b8c57dc08e1924a70"
        },
        "apps/backend/src/lms/scope/operations.ts": {
          "before": "19495e27b9f8f3c9692d6f86b019517a76de6835abbe02c298bc1e2ac6ac66bf",
          "after": "fa08cabe0cc92dd502379843d1aee9b6f2b01df4490e3cd85529c2c8f9437210"
        },
        "apps/backend/src/lms/scope/predicates.ts": {
          "before": "0fbf26c51a6c2488861dce29ff6ee9b4e907a5adcd0f723a9fb898f6c408dfa5",
          "after": "c478f344d29920619173ef84d36030f825de5291acf8cd8cfbc40e30b8fb3dd9"
        },
        "apps/backend/tests/lms-record-scope.unit.test.ts": {
          "before": null,
          "after": "858cd2009511b908ab17816affa6d5318dc0b42161befb67ea1436456e718012"
        }
      },
      "diffSha256": "95b86fad0fa1cad282ae00b107059b2a003dd0993edd63f6bd9266e0ebadd142",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Completes the 38-operation registry, the server collection filters composed with caller filters, the parent-chain entity predicates and entrance-assignment membership for LMS UIDs only; no route, contract, CSRM policy or gate change. Unit suite 15 pass; integration 16 pass on SQLite and PostgreSQL.",
        "diffSha256": "95b86fad0fa1cad282ae00b107059b2a003dd0993edd63f6bd9266e0ebadd142"
      }
    },
    {
      "sequence": 34,
      "plan": "03-14",
      "task": 1,
      "status": "completed",
      "parent": "7ae3a27c662dd78373b0d9efb7e761754c9aa063",
      "revision": "41966a852aac478033b9128be076128891ac45cd",
      "files": {
        "apps/backend/src/lms/scope/projection.ts": {
          "before": null,
          "after": "f0532dad5ca0ed7ca58e3399f12dd11afaa0d43884e0470bccdad4d6b93b0888"
        },
        "apps/backend/tests/lms-release-projection.unit.test.ts": {
          "before": null,
          "after": "e964f083838b28fa552bd8f0b05fc1ffb097f42bd7b7bd2f64d256e63f1f7fda"
        }
      },
      "diffSha256": "24c4e2009f3dbf5b8e62085ec8457241b67d64b9271e4451fee9fbf942c1b27d",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the explicit allowlist projections for every LMS resource with fail-closed release state, pre-submit answer-key hiding, recursive nested projection and denied resources, as pure functions; no route, publish path or contract change. Projection suite 10 pass.",
        "diffSha256": "24c4e2009f3dbf5b8e62085ec8457241b67d64b9271e4451fee9fbf942c1b27d"
      }
    },
    {
      "sequence": 35,
      "plan": "03-14",
      "task": 2,
      "status": "completed",
      "parent": "62a0a17f200f28a20a7e1bc54b9d56d62a0ccdb6",
      "revision": "4309038c9f724985bccb0301585926e1f434669b",
      "files": {
        "apps/backend/src/policies/lms-record-scope.ts": {
          "before": "c161a7040f00036d47cf6bf18f0bd2803ed8ca95865cc80d1bcbb39676f0c63a",
          "after": "9df2b245cfd212b3bf585498b117ed92d93f026b8972c5ceb89692928190f3e3"
        },
        "apps/backend/tests/lms-record-scope.integration.test.ts": {
          "before": "5f7d680fe078f6197379f973050b7ffcad16ee0cebb68b965b9cff0188b258de",
          "after": "cea705aa829e113bdca995fe2003765e7cd19f0dd2eba5562d6e29c15e5cc5c1"
        }
      },
      "diffSha256": "5c27b315e7fed534b15dda57d357ce92ad0859202bd38d49e57b1ba8acc49741",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the projection selection to the scope decision and the adversarial real-document integration suite through the real gate, policy and projector; no predicate change, route, publish path or contract change, CSRM matrix unchanged. 55 pass on SQLite and PostgreSQL; authorization matrix 197 pass.",
        "diffSha256": "5c27b315e7fed534b15dda57d357ce92ad0859202bd38d49e57b1ba8acc49741"
      }
    },
    {
      "sequence": 36,
      "plan": "03-15",
      "task": 1,
      "status": "completed",
      "parent": "8f0794a17cb5c1e927c9a1566faac458b7aefd16",
      "revision": "0ae700d85145161779dcff6dfe97546993cbbd4e",
      "files": {
        "apps/backend/src/bootstrap/ensure-lms-indexes.ts": {
          "before": null,
          "after": "c9c3f43f6381733c9b2045a12f25177cf33cfb0ad60737899f8c82523273c441"
        },
        "apps/backend/src/index.ts": {
          "before": "6c951b27bca4f0179c7edcbf62d8dc2a4acbf90c26b6d68d1c7d65c5935ebe0d",
          "after": "c3921d10b6d575cbb1a5a883f48558dcc7148a9135f09f6d71156e97ad1748cf"
        },
        "apps/backend/tests/lms-domain-indexes.integration.test.ts": {
          "before": null,
          "after": "0903c387ed462309d7604023d3a7a55a74729f8266ae092c811538f716135c1c"
        }
      },
      "diffSha256": "9e8b908285cf6a3b8ec848b252258043355c6d6f5dca5905dac48d1fe4e36afd",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Adds the PostgreSQL-only, metadata-resolved, catalog-checked query index bootstrap with its first retained index, wired after the LMS invariants; no SQL on SQLite, no migration, no table or column change. SQLite no-SQL and PostgreSQL first and second boot tests pass.",
        "diffSha256": "9e8b908285cf6a3b8ec848b252258043355c6d6f5dca5905dac48d1fe4e36afd"
      }
    },
    {
      "sequence": 37,
      "plan": "03-15",
      "task": 2,
      "status": "completed",
      "parent": "9729013980c3e88f1ac3f6d200519bfe60cd8c9e",
      "revision": "afd206e2cb4275de8e6ffab6275f477d924d02c4",
      "files": {
        "apps/backend/src/bootstrap/ensure-lms-indexes.ts": {
          "before": "c9c3f43f6381733c9b2045a12f25177cf33cfb0ad60737899f8c82523273c441",
          "after": "561c82e9d800bfad5f460a13bcb8b7d330508ce2316ba04c3c029450ffc48fb2"
        },
        "apps/backend/tests/lms-domain-indexes.integration.test.ts": {
          "before": "0903c387ed462309d7604023d3a7a55a74729f8266ae092c811538f716135c1c",
          "after": "76e81a1978db4854d6e036f762f40ecfb402aff2ffd65ecf4a51c89a577b9df1"
        },
        "apps/backend/tests/lms-domain-indexes.unit.test.ts": {
          "before": null,
          "after": "9d48e8a1d2f72f01f144bf9ecec8ea8243fe9eb5aa01e9165a716a4f52d1bfd0"
        }
      },
      "diffSha256": "1795ac1391bfa58e102de3db2a7c9ec608ce71841318135c5951d53c956a50fd",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Completes the six retained PostgreSQL query indexes with definition checks and concurrent-creation handling, proven against the record's list and on PostgreSQL with LMS disabled; SQLite issues no SQL, no migration, table or column change. 11 pass on SQLite and PostgreSQL.",
        "diffSha256": "1795ac1391bfa58e102de3db2a7c9ec608ce71841318135c5951d53c956a50fd"
      }
    },
    {
      "sequence": 38,
      "plan": "03-16",
      "task": 1,
      "status": "completed",
      "parent": "a6938ab1c0d7b273ab7a47f380049505f3c34175",
      "revision": "a48333ded09518374020ee05e4b405994504a12b",
      "files": {
        ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": {
          "before": null,
          "after": "332df1812091d432b47d3fd55e03bac877e6d53fbe57e7151299c52085225d5e"
        },
        "apps/backend/tests/lms-domain-boot.integration.test.ts": {
          "before": null,
          "after": "a5b5ac6517ab941ce8da07408e62a67a08f24a7e4dc83cc1fde65ab5523dbe5e"
        }
      },
      "diffSha256": "334f73e8b6cda54ccc17a07173d6e32025690bb7dc09353c28643835490c8f8c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-05",
        "decision": "compatible",
        "acceptedBehavior": "Test and evidence only: adds the whole-model boot proof across LMS and seed flags on both engines and the Phase 3 evidence matrix with empty results and a pending ADR 0010 decision; no production change. 28 pass on SQLite and PostgreSQL.",
        "diffSha256": "334f73e8b6cda54ccc17a07173d6e32025690bb7dc09353c28643835490c8f8c"
      }
    },
    {
      "sequence": 39,
      "plan": "03-16",
      "task": 2,
      "status": "completed",
      "parent": "bc1e473c60c0ffa30e2303c6bb5f0acb503dd564",
      "revision": "1ab57ee697ee4d85b3a14929f1a7a5fa7f4a2a9a",
      "files": {
        ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": {
          "before": "332df1812091d432b47d3fd55e03bac877e6d53fbe57e7151299c52085225d5e",
          "after": "e942916c7af14937859b4b948722f86e5330b3dde3105361b71f883d7e418368"
        }
      },
      "diffSha256": "4fb1bd18334de32d8336983e6f7d11005a4c41b4b4bd86300724c60444a90f5e",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "decision": "compatible",
        "acceptedBehavior": "Evidence only: records the 03-16 Task 2 standing gate, PostgreSQL proofs, remeasure and A1..A7 closure as actually observed; no production or test change. Task 2 stays in progress: CSRM unit fails one C-W3 test, the web capture is INCOMPLETE and the go/no-go report is blocked without p1-before on this host.",
        "diffSha256": "4fb1bd18334de32d8336983e6f7d11005a4c41b4b4bd86300724c60444a90f5e"
      }
    },
    {
      "sequence": 40,
      "plan": "03-16",
      "task": 2,
      "status": "completed",
      "parent": "1b0b84019cbc47d7c306b98f90ee4f91bdcdd12d",
      "revision": "022ac91306f0228015234158a98a4a859b68ff65",
      "files": {
        ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": {
          "before": "e942916c7af14937859b4b948722f86e5330b3dde3105361b71f883d7e418368",
          "after": "024dfd92753d761ed8757665fa13285b35da059330be32753d01b526ef2a5468"
        }
      },
      "diffSha256": "75bdcbad7e99f4d92c8ad7d7db361bdd31686680f83a48875df75c3d2cf9b0fa",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "decision": "compatible",
        "acceptedBehavior": "Evidence only: records the operator's three accepted exceptions for 03-16 Task 2 (the CSRM C-W3 unit failure and the 11-versus-10 web capture go to the csrm workstream; the go/no-go report is accepted without a p3-after snapshot). Failed and blocked rows keep their results; no production or test change.",
        "diffSha256": "75bdcbad7e99f4d92c8ad7d7db361bdd31686680f83a48875df75c3d2cf9b0fa"
      }
    },
    {
      "sequence": 41,
      "plan": "03-16",
      "task": 3,
      "status": "completed",
      "parent": "56f1ae547a1030521ded2d994a0686cfed80d849",
      "revision": "2ac9f5cc74b02da556869b30162dd9d766c2bed8",
      "files": {
        ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": {
          "before": "024dfd92753d761ed8757665fa13285b35da059330be32753d01b526ef2a5468",
          "after": "f0b136b85e9fecf273749a9b14f92849dc6933ebbd2be727aa141fd49f8ae723"
        }
      },
      "diffSha256": "3e648bcdd58ea1e8fba56f4eddc64854adf27e5a1cd8f7a5947143d76588b7f4",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "decision": "compatible",
        "acceptedBehavior": "Evidence only: records operator vanbui's dated ACCEPT of ADR 0010 with the accepted exceptions D1 to D3; no production or test change.",
        "diffSha256": "3e648bcdd58ea1e8fba56f4eddc64854adf27e5a1cd8f7a5947143d76588b7f4"
      }
    },
    {
      "sequence": 42,
      "plan": "03-17",
      "task": 1,
      "status": "completed",
      "parent": "2d33b075976e52fcc9ab3f4ba2f89d8aeaac5bce",
      "revision": "550e80d6fee28565d1e14d83ceeb443c8fb1644d",
      "files": {
        "docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md": {
          "before": "fec01fac9dfff94b029ddee3158411dd9af39308a41edec89b040a2f620db939",
          "after": "062cb66b60f1980f00903635dd43011288449f1e3d97cfa772904cc9616d3bdf"
        }
      },
      "diffSha256": "8ebf17fbd42d32c2c2aa8359b35b86027a321bf0e11161477a65ad8086dbd91d",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "decision": "compatible",
        "acceptedBehavior": "Documentation only: ADR 0010 status Accepted on the operator's recorded ACCEPT, with an Acceptance section that copies the 03-EVIDENCE.md figures and exceptions; Context, Decision and Consequences unchanged.",
        "diffSha256": "8ebf17fbd42d32c2c2aa8359b35b86027a321bf0e11161477a65ad8086dbd91d"
      }
    },
    {
      "sequence": 43,
      "plan": "03-17",
      "task": 2,
      "status": "completed",
      "parent": "372ad67e2d84069d1866584fd88d5c6701338d41",
      "revision": "0ea94221b4a96de896478ef5544aad048976d3a7",
      "files": {
        ".planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md": {
          "before": "f0b136b85e9fecf273749a9b14f92849dc6933ebbd2be727aa141fd49f8ae723",
          "after": "7309c539a63b284509073fa7cfed72b529183f72b867090f6cf554aba990bc7d"
        }
      },
      "diffSha256": "6ab144019ce1c4ac81dd0bcb522ee8c18b0fdd4388db229ed41b3508c9e767d6",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-06",
        "decision": "compatible",
        "acceptedBehavior": "Evidence only: adds the accepted-ADR cross-reference row and marks the DOM-10 ADR result as recorded at 550e80d6; no other row changes.",
        "diffSha256": "6ab144019ce1c4ac81dd0bcb522ee8c18b0fdd4388db229ed41b3508c9e767d6"
      }
    }
  ],
  "integrations": []
}
```
