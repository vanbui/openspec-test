# Phase 7: Tutor journeys and AI marking - Discussion Log

> Audit trail only. Decisions and contract feasibility are in `07-CONTEXT.md`; use that file for subsequent research and planning.

**Date:** 2026-11-13
**Workstream:** lms
**Method:** Unattended decisions explicitly delegated in the run instructions. No questions were sent and no human answers or approvals are inferred. Each row records the selected option and reason; D-01..D-30 were not reopened.

## Evidence and workflow handling

The skill and discussion workflow were read. The initial default configuration query resolved the unrelated active `demo` workstream and reported no config there. No configuration or active-workstream mutation followed: the requested LMS documents were read directly. The requested Phase 7 directory did not exist, so there was no existing context, specification or blocking continuation checkpoint to overwrite. The current LMS STATE records Phase 6 complete and Phase 7 unplanned. The Phase 7 ROADMAP block contains stale Phase 3 plan listings; its Phase 7 goal, criteria and PHASES scope control this discussion.

Inspection first covered Phase 4 operation dispositions, the live shared specification and the backend Tutor read/write implementations, then the platform registry/boot and CSRM provider configuration. Findings distinguish declarations from actual runtime behavior: marking/publish/reset and Tutor aggregates are implemented; AI request deliberately returns 503 and its response schema references LmsError; the running registry is IAM-only. Source inspection through `$LMS_SOURCE` was read-only. Source queue execution is sequential, while D-14 fixes the target as three parallel generators. Source prompt files contain instructional material, not ready-labelled evaluation cases.

User run restrictions override workflow defaults for interactive questioning, extra checkpoints, hooks with possible side effects, state/config/roadmap updates, commits and auto-advance. Only the two requested documents are written. No test, application server, worker or external transport was started.

## Alternatives and Selected Decisions

| Decision | Alternatives considered | Selected option and reason |
|---|---|---|
| P7-01 | Recreate early Phase 6 proposals; follow current completion | Reuse completed media/test/shell work and dated theme amendments. Avoid duplicating delivered contracts or reverting approved choices. |
| P7-02 | Treat unattended choice as approval; retain operator gate | Keep exact contract approvals separate. Automation cannot approve shared backend changes. |
| P7-03 | Mix Tutor routes into Student enrolment flows; separate Tutor destinations | `/marking`, workspace, preview and insights use explicit capabilities and class context. Tutors without Student enrolment must work normally. |
| P7-04 | Copy source BFF/client fetching; existing RSC/typed services/actions | Use the established server boundary with a marking client island. It preserves token privacy and D-10/D-11. |
| P7-05 | Filter one mixed page; scan all records; additive server queue mode | Propose a bounded, Tutor-only SUBMITTED/unreleased filter and seek approval later. Only server filtering can give truthful queue counts/pages. |
| P7-06 | New rich-text system; existing safe text/content workspace | Essay/prompt plus reviewed fields, adjacent on desktop and stacked on mobile. Existing rendering and semantic components cover the need. |
| P7-07 | Autosave/force-overwrite; acknowledged explicit save with revision | Explicit save, retained dirty edits and 409 reconciliation. Current optimistic locking should remain visible and effective. |
| P7-08 | Arbitrary score override; tier selection with derived score | Derive finalScore from all selected valid rubric tiers. Existing publish rejects inconsistent totals. |
| P7-09 | Save auto-releases; explicit saved-review publish | Confirm publish after successful save. Only the existing human-authorised service releases fields to Students. |
| P7-10 | Reset returns essay to draft; clear only marking/release/suggestions | Explain actual backend reset semantics and refresh after acknowledgement. Preserve submitted text/state and cancellation fencing. |
| P7-11 | Automatic/on-view generation; explicit eligible request | Submitted/unreleased, current Tutor/class, complete context and Tutor projection required. Fail closed on missing authority. |
| P7-12 | A job per click; one deduped active intent | Atomically enqueue/link one intent, reconcile duplicates, validate identifiers/context and define terminal retry in a future approved request contract. |
| P7-13 | Source sequential/partial text output; parallel strict complete result | Three parallel generators with zod and exact tier validation; atomic all-or-nothing advisory commit. This follows fixed D-14. |
| P7-14 | Worker overwrites reviewed fields; explicit local adoption | Suggestions stay separate and require Tutor adoption/save. Existing edits need confirmation before replacement. |
| P7-15 | Lease alone authorises domain writes; linked-intent and domain fence | Recheck submission/input/job generation/lease/state/scope under consistent locks. Reset/publication/revocation must defeat late completion. |
| P7-16 | Reuse CSRM domain config; separate writing adapter with shared transport | Propose additive writing config/temperature support, preserve CSRM defaults and keep deterministic mode. Existing completion code is not a writing provider. |
| P7-17 | SSE/new job payload API; bounded safe-status polling | Five-second visible-workspace polling, stop on terminal/refusal and reread suggestions. Existing latest projection suffices without sensitive job fields. |
| P7-18 | Claim prompts are labelled fixtures; curate synthetic evaluation cases | Port intent from all three prompts into deterministic examples and adversarial structural/release checks. Live teaching quality remains unproven. |
| P7-19 | Student test player reused as Tutor attempt; read-only Tutor preview | Existing preview shows correct options/explanations without starting or grading an attempt. Authoring stays Phase 8. |
| P7-20 | Invent labels/rankings; render actual aggregates with unavailable-name fallback | Summary statistics and KP correct/total/mastery only. Labels require optional approved enrichment, not a browser catalogue or opaque-id title. |
| P7-21 | New style values; established themes and accessible components | Reuse semantic tokens and validate responsive/focus/status behavior in both themes. New screen details belong in later UI design work. |
| P7-22 | Full suites each plan; targeted standing gate each plan | Dated PHASES/Validation scope amendment controls selection; preserve explicit Phase 7 runner/provider performance and CSRM AI obligations. |
| P7-23 | Happy-path fixtures only; meaningful workflow and adversarial evidence | Curated real-Strapi and deterministic UI tests plus cross-engine async races prove release, scope and idempotence. |
| P7-24 | Auto-advance/write more files; stop after context/log | Preserve AI-SPEC-before-planning and later evaluation review as handoffs. The user expressly limits this run to two documents. |

## Gap Dispositions

G7-01..G7-12 in the context cover all five success criteria. Five proposed records require later operator approval: `docs/contract-gaps/lms-tutor-marking-queue.md`, `docs/contract-gaps/lms-writing-feedback-request.md`, `docs/contract-gaps/lms-writing-feedback-runner.md`, `docs/contract-gaps/lms-writing-feedback-provider.md` and `docs/contract-gaps/lms-writing-feedback-completion.md`. G7-10 additionally names optional `docs/contract-gaps/lms-tutor-cohort-labels.md` if meaningful curriculum labels become required. None was created. The accessible-media issue already has a record; it is not duplicated.

Queue UI, workspace, reviewed save/publish/reset, suggestion adoption/status, Tutor preview/insights, local schemas/prompt adaptation/fixtures and tests fit existing or explicitly identified future approved boundaries. That classification does not waive dependencies or prove those features complete.

## Discretion and Deferred Work

The unattended delegation covered every product gray area within the fixed migration scope, with fail-closed choices preferred. It did not authorise new content types, shared contracts or approvals. Internal module names and accessible composition remain implementation discretion within the context. Phase 8 workflows, bulk marking, richer analytics, new roles, retakes, live provider/media UAT and optional label enrichment remain deferred.

## Validation and Stop

Documentation-only inspection; no product tests were run and no feature verification is claimed. Verify the final change set contains only `07-CONTEXT.md` and `07-DISCUSSION-LOG.md`; no other planning file, contract record, product/source code, installation or Git history change belongs to this run. Stop after these files; do not start AI design, UI design, planning or execution here.
