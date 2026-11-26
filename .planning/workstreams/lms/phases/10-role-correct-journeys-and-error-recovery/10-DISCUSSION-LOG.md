# Phase 10: Role-correct journeys and error recovery - Discussion Log

> Audit trail only. Research and planning consume `10-CONTEXT.md`.

**Date:** 2026-11-25
**Workstream:** lms
**Mode:** Explicitly non-interactive; recommended choices authorised by the user. Options below were considered inline, not presented as answered interactive questions.
**Areas selected:** All four: class destinations/Profile, missing context/retry, public frame/boundaries, exam states.

## Class destinations and Profile

| Decision | Options considered | Choice and reason |
|---|---|---|
| Tutor materials/announcements | New server access; labelled non-links | Fixed user choice: labelled non-links. App-only, fails closed, reversible; P10-01. |
| Tutor homework | Complete existing homework-filtered queue; local filtering of one page; labelled non-link | Recommended non-link. Existing API/query supports class/paging/queue only; one-page filtering is incomplete and a scan adds reads. P10-02. |
| Tutor tests | Student attempt page; existing preview/insights | Recommended existing Tutor destinations under explicit capabilities; P10-03. |
| Tutor Profile | Learner panel; identity-only Tutor presentation | Recommended omit learner panel/read, including learner loading/retry language; avoids birthright-role confusion. P10-04. |

## Missing context and retry

| Decision | Options considered | Choice and reason |
|---|---|---|
| Missing classId | Retry; infer a class with reads; return to classes | Fixed direction/recommended action: "Open this from your class" with `/classes`; P10-05. |
| Denied/direct URLs | Enrolment advice; neutral role-appropriate recovery | Recommended neutral return without restricted data or futile Retry; P10-06. |
| Retry eligibility | Every unavailable response; transient causes only | Fixed transient-only rule, including rate-limit wait; malformed payloads are not transient by default. P10-07. |
| Actions | Duplicate refresh/retry controls; one meaningful primary next step | Recommended one primary action, scoped reuse of existing primitives; P10-08. |

## PublicFrame and boundaries

| Decision | Options considered | Choice and reason |
|---|---|---|
| Frame layout | Separate page frames; shared frame with compact/wide options | Fixed shared PublicFrame; recommended width options retain player readability. P10-09. |
| Dependencies | Protected shell/provider reuse; session-independent public fallback | Recommended independent frame; must also render when root layout fails. P10-10. |
| Boundaries | Root fallback only; cover public route failures and exam loading too | Recommended cover C-04 surfaces, with real navigation escapes; P10-11. |
| Keyboard/theme treatment | Per-page exceptions; shared lockup/skip/main contract in both themes | Fixed both themes and skip link; recommended one main/h1 and semantic geometry. P10-12. |

## Exam outcomes and conflict

| Decision | Options considered | Choice and reason |
|---|---|---|
| Terminal copy | Bare heading; explanation, centre guidance and next step | Recommended useful copy for invalid/expired/closed/used, but only where evidence establishes cause. P10-13. |
| Fresh-visit uniform 404 | Guess cause; change backend; flag conflict | Recommended flag conflict. Approved contract deliberately hides the distinctions; no backend change authorised. P10-14. |
| Acceptance evidence | Four mocked variants as closure; map real signals and retain unresolved acceptance | Recommended real signals only; ambiguous fallback does not fully satisfy UIX-03. P10-15. |
| Exam navigation | Phase 8 no-signed-in-page-link preference; newer audit's optional sign-in escape | Recommended newer Phase 10 direction for terminal recovery only, explicitly flagging P8-12 preference amendment; token isolation/session rules unchanged. P10-16. |

## Completion and workflow choices

- Recommended selection was "Next area" after each bounded area and "Ready for context" after all four. No additional areas or new capabilities were added.
- No prior Phase 10 context, plans, checkpoint, SPEC or blocking handoff existed. No pending todos matched. Discuss pre/post hooks returned no active hooks.
- No codebase maps, findings skills or decisions index were found in the checked repository locations. Scoped current code and three prior phase contexts supplied evidence.
- `$LMS_SOURCE` resolves outside the repository; it was not read because the current instruction requires staying inside this repository. No external calls were made.
- STATE/session update and auto-advance were omitted to respect the explicit phase-directory-only write scope and discussion-only request. Repository config has `commit_docs: true`; commit only the two completed phase documents with a neutral message and no trailer. No push.
- This step performs document review only. Product tests/screenshots are obligations for later plans, not claimed execution results.

## Planner discretion

Exact component locations, boundary composition, concise wording and plan ordering may be chosen within P10 constraints. Feasibility research cannot approve a contract change or waive UIX-03 acceptance.

## Deferred ideas

Server-side Tutor materials/announcement access via a later contract-gap batch; complete homework queue filter if it needs new reads/API changes; separately authorised resolution of the exam uniform-refusal conflict. Later-phase UI work and v1.0 carry-ins stay with their existing scopes. Full UIX-03 remains a flagged Phase 10 requirement.
