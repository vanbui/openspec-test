---
phase: 03-lms-domain-model
plan: "09"
status: complete
completed: 2026-11-05
requirements: [DOM-06]
progress_observations: [20, 21, 22, 23]
---

# 03-09 Summary: practice sets, items, attempts and mastery

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Practice set, item and attempt | `ff8cfc59` | 20 | The three approved schemas (byte-identical to the record), registered with LMS on and off; types regenerated. `setKey` and `itemKey` derived, forged keys and parent changes refused, the owner chain enforced for attempts (set owner = student, item in the set asking the attempted question, set and item given together) and for source answers (same owner, same question), `attemptedAt` and `masteryAppliedAt` server-owned, delete guards for sets with items, practised items and questions in use. Practice + model suites 24 pass, 2 skipped (PostgreSQL). |
| 2 Mastery port and transactional application | `daf172b0`, correction `beb582e0` | 21, 22 | `src/lms/practice/mastery.ts`: `computeMasteryUpdate` and the box constants, a pure port with no framework import and no clock. `applyPracticeMastery` locks the attempt and then the item, skips an applied attempt, writes the item and `masteryAppliedAt` in one transaction, and rethrows failures (the source's swallowed hook is not inherited). `registerPracticeMastery` wraps a practice-attempt create and its application in one transaction. Unit suite 9 pass. Correction (observation 22): the PostgreSQL lock is `FOR NO KEY UPDATE`; `FOR UPDATE` deadlocked two concurrent creates (40P01) because each create's relation row holds a key-share lock on the item. |
| 3 Physical keys and atomic mastery | `ddf63e52` | 23 | `lms_question_sets_set_key_uq` and `lms_question_set_items_item_key_uq` in the boot invariants (fourteen keys); the mastery middleware registered ahead of the rule middleware. Proven: set and item races leave one row with `LMS_DUPLICATE_KEY`; an injected item failure leaves no attempt row and an unchanged item; a replay changes nothing; two concurrent correct attempts raise the streak by two; a wrong attempt resets to 0 with immediate review; bulk writes to the three types refused. |

## Evidence

- SQLite: invariants + practice integration 41 pass, 0 fail (3 PostgreSQL skips in that run).
- PostgreSQL 16 (`iam-pg-gate`, `LMS_PG_GATE_REQUIRED=true`): invariants 35 of 35 PostgreSQL-only cases pass; practice unit + integration on both engines 65 pass, 0 fail, 0 skipped.
- `verify-phase3-contract-batch.mjs --approved` and `--implementation 03-10` pass after observation 23.

## Decisions

- A correction to an earlier task of the same plan is recorded as a second observation for that task (equal rank is serial for the verifier), not folded into a later task whose file scope does not cover it.
- Practice attempts on a set are applied on Document Service `create` only. A `clone` of an attempt is not a practice path in this phase; Phase 4 exposes no clone route.
- The test-side lifecycle used for failure injection subscribes only inside the test runtime.

Owed to the 03-16 gate: the full backend suite, the CSRM gate and the Phase 8 performance spec. The PostgreSQL run for this plan's suites is already recorded above.
