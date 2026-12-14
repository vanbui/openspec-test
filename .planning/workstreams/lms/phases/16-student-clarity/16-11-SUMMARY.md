---
phase: 16-student-clarity
plan: "11"
requirements: [STU-23, STU-25]
status: complete
---

# 16-11 summary: practise any enrolled subject and topic

Start revision `d5e3e0ce`. `apps/lms` only; it uses the approved item 2 operations (the topic catalogue, the selection branch of materialize, and the practice read's level, topic and review filters). No backend, contract, shared package or dependency change.

## What changed

- **Choices (`practice-links.ts`, new and pure).** `subjectChoices()` groups the distinct subject-levels of the current enrolment by subject, including subjects with no tests or sets. A subject-level without its own, subject and level ids is not a choice. `resolvePracticeContext()` admits only an enrolled subject, requires an explicit level when a subject has more than one, and carries a topic id only when it is well formed. `practiceHref()` builds only validated links; plans 16-10 and 16-12 use it read-only for result and progress topic links.
- **Service (`practice-service.ts`).** `choices()` reads every enrolled class to completion through `collectComplete`. `topics()` reads the complete catalogue and rejects rows from another subject-level. `selected()` reads every page of the own selected items, due (the default) or all, narrowed by level and topic. `select()` is the only write: the explicit selection POST, checked against its grant and the caller's scope, acknowledged only by a valid response.
- **`/practice`.** Enrolled subjects with their levels. C8a when the enrolment has none; C13 "We couldn't load subjects" with Retry subjects. A refusal is the uniform 404; an ended session goes to sign-in.
- **`/practice/[subjectId]`.** Admission before streaming. A foreign subject, a topic the complete catalogue doesn't hold, and a refused read are the uniform 404. Multiple levels show a level choice. The "Choose what to practise" card has a Topic NativeSelect (all topics, zero-count topics labelled "No questions available for this topic", untitled topics disabled as "Topic details unavailable"), the review choice "Due for review" or "All selected questions", and "Show questions" (a GET). Then one Start practice, replaced by C8b when the complete catalogue proves zero eligible questions. An unavailable catalogue shows C13 Retry topics and no Start. Selected questions stay reachable either way: C8d "No questions due for review" links to "View all selected questions". After an acknowledged Start practice the page redirects to `review=all` in the same verified context; a failure keeps the reader in place with "We couldn't start practice. Please try again.".
- **Session (`practice-session.tsx`).** "Question n of N" over the complete selection. C8c "Practice finished" / "Your answers are saved." with View progress and Choose another topic. A topic change over an unchecked selection asks "Change topic?", with Keep practising focused. Answer recording, retry with the same request id, refusal masking and media blocking are unchanged.
- **Returns.** `returnTo` admits `/practice/[id]` with `levelId`, `knowledgePointId` (ids) and `review` (due or all) only.

## Deviations

- **No `phase16-practice-fixtures.ts`.** The shared Student stand-in gained the catalogue, the selection branch, `empty-bank`, `topics-failure`, `nothing-due` and `selection-failure` scenarios, and a record of selections and reads. The shared class fixture now carries subject-level ids, as real classes do.
- **`practice-state.ts` is unchanged.** The committed-answer state machine already meets R8 (one flight, the same request id on retry, no feedback before acknowledgement).
- **Mastery refresh.** Pages render dynamically, so the next visit to Progress or mastery reads fresh data; there is no client cache to invalidate. Plan 16-14's real-service journey checks the observation count.
- **Retired `practice.spec.ts` checks:** the paged "on this page" copy, and the set-based "no subjects" state (subjects now come from enrolment; C8a is covered by the accessibility matrix through the classes read).

## Validation

See `16-WEB-EVIDENCE.md`, section "Plan 16-11".
