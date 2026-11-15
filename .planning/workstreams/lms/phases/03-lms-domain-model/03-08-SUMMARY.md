---
phase: 03-lms-domain-model
plan: "08"
status: complete
completed: 2026-11-05
requirements: [DOM-05]
progress_observations: [17, 18, 19]
---

# 03-08 Summary: attempts, answers, assignments and exam tokens

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Attempts and answers with derived keys | `a829d879` | 17 | Attempt and answer schemas, `online-test.attempts` and `knowledge-point.answers` (both schemas now equal the record's final form). `studentTestKey` and `answerKey` derived on create, forged keys refused, parents and attempt source fixed, cross-test answers refused, decimal score kept. Test-side attempt guards and the knowledge-point delete guard for questions and answers. 22 pass, 2 skipped. |
| 2 Assignments and the closed token table | `1776760c` | 18 | Assignment and token schemas. Assignment key derived, student and test fixed, `assignedAt` set by the server, delivery bookkeeping refused (`LMS_SERVER_OWNED_FIELD`); tests with assignments refuse deletes. Every Document Service and bulk token write refused (`LMS_EXAM_TOKEN_WRITE_FORBIDDEN`); a raw-SQL token row reads back; the token schema has only `tokenHash`, `expiresAt`, `usedAt`, `assignment`. 28 pass, 2 skipped. |
| 3 Physical keys and races | `30894462` | 19 | Four named unique keys in `ensureLmsDatabaseInvariants`; a token lifecycle guard on every single and bulk database write. Concurrent duplicate attempts, answers and assignments leave one row with `LMS_DUPLICATE_KEY` from the constraint; duplicate token hashes refused; bulk updates and deletes refused. All LMS domain suites 202 pass, 0 fail, 13 skipped (PostgreSQL). |

Decisions:
- Assignment bookkeeping may be restated at its current or initial value (for example `sendCount: 0` from an admin form); any other value is refused.
- The knowledge-point delete guard (questions and answers) lives in `attempt.ts`, the first plan in which both inverses exist; practice question attempts are added by 03-09.

Owed to the 03-16 gate: the PostgreSQL run of both race tests with `LMS_PG_GATE_REQUIRED=true` and zero skips, the full backend suite, the CSRM gate and the Phase 8 performance spec.
