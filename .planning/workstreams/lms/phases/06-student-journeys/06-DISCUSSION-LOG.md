# Phase 6: Student journeys - Discussion Log

**Date:** 2026-11-12
**Workstream:** lms
**Mode:** Explicitly unattended; recommended choices selected without operator questions.

Audit trail only. `06-CONTEXT.md` is the canonical downstream input. This log records alternatives and rationale; it supplies no operator approval for a shared change.

All gray areas were selected in one pass: learning entry points, writing persistence/release, test timing/autosave/recovery, practice/progress, private viewers/content, and verification/contract boundaries.

| Area / question | Recommended choice selected | Alternative considered | Rationale / context decision |
| --- | --- | --- | --- |
| What does Phase 6 inherit? | Current completed shell, membership/client, corrected themes and development default | Repeat stale pending todos or shell scaffolding | Current Position and code supersede historical summary wording; P6-01..03. |
| How are journeys discovered? | Existing registry plus membership-gated Student links, class/module content links and safe deep links | Role switch, arbitrary server menu URLs or a new global feed | D-25 and existing scoped shell seams; P6-04..07. |
| How does writing work? | Plain-text editor, explicit acknowledged draft save, confirmed save-then-submit | Rich-text/upload authoring or page-mount draft creation | Current text-only write contract and separate lifecycle transition; P6-08/10. |
| Where are unsaved essays kept? | Current editor memory, explicit unsaved status and leave warning; server drafts restore acknowledged work | Source homework-only localStorage shadow or new persistent offline cache | Avoid cross-person recovery and unsupported persistence claims; P6-09. |
| When does feedback appear? | Only current Student released projection, with no advisory drafts | Hide unpublished fields in client markup or infer grading progress | Strapi owns release; reset/revocation must refresh safely; P6-11. |
| Does leaving pause a test? | Continuous deadline from server attempt timestamps | Source active-time heartbeat, pause/beacon or lease semantics | Those source fields/operations are absent in the target; P6-12/13. |
| How does autosave behave? | One-second debounce, complete snapshots, one request in flight and visible failure | Parallel per-question mutations or optimistic Saved state | Save replaces answers; acknowledged persistence prevents lost selections; P6-14. |
| What happens on submit/expiry? | Flush and acknowledge before manual submit; expiry submits previously accepted answers | Assume optional submit answers are applied or client timer owns grading | Current submit code grades stored answers only; P6-15/16 and G6-03. |
| How does practice retry work? | Same requestId/body for retry; server correctness/mastery; explicit materialize from own result | New id per network retry or local mastery grading | Existing replay and spaced-repetition contracts; P6-17. |
| What do charts mean? | Existing own aggregates with null semantics and accessible tables; flag missing labels | Recompute scores/mastery or invent KP catalogue labels | Preserve authoritative denominators and schema limits; P6-18 and G6-05. |
| How do private files reach the browser? | Prove a bounded compatible delivery mechanism or prepare an approval-gated gap | Public uploads, browser bearer tokens or source proxy revival | Current private URL still needs server-held credentials; P6-19 and G6-01. |
| How do video/announcements render? | Scoped progressive playback, safe content/media and deterministic fixtures | Public embeds, raw HTML or live provider tests | Current provider/projection contract and no external calls; P6-20/21. |
| How much visual change is needed? | Reuse corrected semantic foundation; separately specify new interactions in both themes | Copy source palette/styles or reopen typography | Existing accepted theme decisions and accessible shell; P6-02/22. |
| Which tests run later? | Changed/reached selections and amended standing gate in each plan | Old full-suite-per-plan wording | D-21 amendment and SingleAgentPrompt validation scope; P6-23..25. |
| What if the existing contracts are insufficient? | Record gap findings now; future lms-prefixed records and operator approval before changes | Silently extend spec/model/grants during UI migration | Unattended defaults do not constitute operator approval; P6-03 and G6-01..05. |

The structured todo matcher returned no items. STATE todos were reviewed separately: development default/unused flag and contrast corrections are already delivered; the real-Strapi development bridge limitation remains a feasibility item. Historical operator/other-workstream items were not folded into Student journeys.

No fixed D-01..D-30 decision was reopened. The existing typography amendment and targeted-validation amendment were carried forward explicitly. No interactive answer, new approval, product-test pass, state change, plan, commit or subsequent workflow is claimed.

Implementation discretion and deferred ideas are recorded in `06-CONTEXT.md`. Scope remains STU-01..STU-09.
