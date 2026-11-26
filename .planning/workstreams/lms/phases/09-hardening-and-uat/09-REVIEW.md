---
phase: "09"
workstream: lms
reviewed: "2026-11-18"
scope: "product code changed since fc7e1077 (apps/backend/src, apps/lms/src)"
critical: 0
warning: 0
info: 1
---

# Phase 9 - Code Review

**Reviewed:** 2026-11-18, single-agent session (`/gsd-code-review 9 --ws lms`). The pilot read every product diff in the Phase 9 change set: policies, exam token service, assignment and authoring services, the DOCX and OMR modules, the admin authoring and offline pages, MathInput, and the LMS shell, classes, tests and exam components.

critical: 0
warning: 0 open (2 found and fixed in this review)

## Fixed in this review

- **WR-01: early exam links looked broken.** A-WR-04 lets an administrator send a link before the test opens. Until then the exam page answers with the uniform "This link is not valid or has expired" (P8-11 forbids a distinguishing response), so a taker who opens the email early sees what looks like a broken link. **Fix:** when the window starts after the send, the email states it ("Opens: …") above "Expires: …". The admin response shape is unchanged. Test: `lms-exam-links.integration.test.ts`, A-WR-04 case (asserts the line for an early send and its absence for an open test).
- **WR-02: the delete refusal named an action that does not exist.** B-WR-04's message said "revoke and remove this test's assignments", but assignments can be listed, created, sent and revoked, never removed. **Fix:** the rule is explicit and fails closed. An assigned test cannot be deleted, as a test with attempts cannot change, and the message says that revoking stops every exam link. Tests: `lms-assignments-admin.integration.test.ts`, `lms-authoring-admin-state.unit.test.ts`.

## Checked and correct

- `examOperation` uses `hasOwnProperty`, so `GET:/__proto__`-style keys cannot match. Both policies share it, and the LMS-on path still fails closed on unknown operations.
- The `createMany` guard refuses any bulk row carrying a delivery field; the single-row path keeps its identity for the capability check (the cast does not copy the event).
- Issue checks (not online, ended, opens after expiry, has media) run inside the locked transaction before any token or mail; redemption keeps the full window check through `usableAssignment(…)` without `ignoreStart`.
- `withContiguousOrder` changes only offline drafts; review ticks were already cleared on every edit, so renumbering loses nothing.
- MathInput: external syncs carry the annotation and skip history; user edits still reach `onChange`.
- The test page's return link now renders only outside the player, so leaving a running test always goes through the player's save-before-leave exit.

## Info

- **IN-01:** `testHasMedia` loads every question and option of a test to look for images. That is fine at authoring scale (tests have tens of questions) and runs only on an admin send. A count query would be cheaper if tests grow large.
