---
status: partial
phase: 07-tutor-journeys-and-ai-marking
source: 07-01-SUMMARY.md … 07-17-SUMMARY.md, 07-EVIDENCE.md
started: 2026-11-14T08:00:00Z
updated: 2026-11-14T08:00:00Z
audit_acknowledged:
  milestone: v1.0
  at: 2026-11-19
  gap_snapshot: "partial::scenarios=8"
---

## Current Test

[testing paused — operator acceptance outstanding]

Each test below lists the automated evidence already collected. "automated: pass" is not an operator acceptance: the operator confirms or reports an issue for each test, and the items marked pending need human judgement that no automated check can give.

## Setup

1. In the git-ignored `apps/backend/.env`, set `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_SEED_LMS=true` and `IDAMBOX_SEED_LMS_UAT=true`; leave every `LMS_AI_WRITING_*` setting unset so the deterministic provider is used and nothing leaves the machine.
2. Start Strapi (`pnpm develop` in `apps/backend`) and the LMS app (`pnpm dev` in `apps/lms`, development sign-in).
3. The first boot creates, in LMS Development Class A, module "UAT writing and tests": the narrative homework "UAT narrative: a small challenge" (two criteria with tiers), the writing AI settings if none exist, a submitted essay by lms.student.one, "UAT module test" (one question) and "UAT entrance test". Later boots leave it alone; to start over, reset the development database.
4. Sign in as lms.tutor for tests 1–4, 6 and 8; as lms.student.one for the Student checks in test 5. Insights show the empty state until the Student takes the module test.

## Tests

### 1. Marking queue and counts (TUT-01)
expected: As lms.tutor, /marking shows full counts (submitted / awaiting publish / published) and the awaiting-marking queue for your own classes only; class filter and paging keep the counts; another Tutor's class is never listed.
automated: pass — tutor-marking.spec.ts counts/queue cases 66/66 per theme; lms-writing-queue.integration both engines; real Tutor journey lists the scenario
result: [pending]

### 2. Manual marking workspace (TUT-02)
expected: Opening a submission shows the essay and prompt; you edit feedback, correction and one tier per criterion; the final score is derived; Save marking persists; a stale revision asks you to compare before saving.
automated: pass — tutor-marking.spec.ts manual/conflict/departure/expiry cases; marking units 335/335
result: [pending]

### 3. Request AI suggestions (TUT-03)
expected: "Request AI suggestions" shows queued, then in progress, then "AI suggestions ready — review before adopting." with three separate sections; nothing changes in your editors until you adopt; Pause updates stops checks.
automated: pass — real Tutor journey (actual Strapi, deterministic provider) 4/4 per theme; poll/pause fixture journeys
result: [pending]

### 4. Adopt, undo and save suggestions (TUT-03, TUT-02)
expected: Each Adopt action fills only its own field or tier set, asks before replacing your own text, offers Undo adoption, and saves only when you press Save marking.
automated: pass — tutor-marking.spec.ts suggestion journey; real journey adopts all three then saves
result: [pending]

### 5. Publish is the only release; reset clears it (TUT-04)
expected: The Student sees no marking and no AI suggestion before publish; after Review and publish the Student sees exactly the saved marking; Reset marking removes marking, suggestions and release while the essay stays submitted.
automated: pass — real Tutor journey and student-real-backend writing 4/4; recursive API/RSC/DOM checks
result: [pending]

### 6. Test preview and insights (TUT-05)
expected: From a class, a module test opens a read-only preview (no start, timer or attempt) and its insights (score statistics, KP evidence); an entrance test preview is refused.
automated: pass — real preview/insights case 4/4 per theme; tutor-tests.spec.ts 68/68 per theme
result: [pending]

### 7. Suggestion quality (human judgement)
expected: The deterministic suggestions are plausible teaching examples; the 24 corpus semantic review records get a named reviewer.
automated: not applicable — deterministic hard checks 129/129; semantic quality not claimed, no live provider
result: [pending]

### 8. Look and feel in both themes (human judgement)
expected: The AI suggestions section feels calm and clearly separate from the Student's essay and your saved marking, in EdBright and BProton, on phone and desktop.
automated: partial — axe, reflow, zoom, forced colours and reduced motion pass (tutor-accessibility.spec.ts 74/74 per theme with tutor-tests)
result: [pending]

## Summary

total: 8
passed: 0
issues: 0
pending: 8
skipped: 0
blocked: 0

## Gaps

<!-- none reported yet -->
