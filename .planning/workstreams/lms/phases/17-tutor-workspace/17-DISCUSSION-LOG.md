# Phase 17: Tutor workspace - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in `17-CONTEXT.md`; this log preserves the alternatives considered.

**Date:** 2026-11-27
**Phase:** 17 - Tutor workspace
**Mode:** `--auto`, unattended single-agent session. Every area auto-selected; for each question the option that fails closed and stays nearest the approved contracts was chosen. No operator input beyond choosing the workstream.

## Areas and choices

| Area | Options considered | Selected | Notes |
|---|---|---|---|
| Roster versus gradebook reads | (1) one gradebook read for both; (2) separate roster and gradebook reads | (1) | Same cells; two reads would drift (P17-04) |
| Draft visibility to Tutors | (1) drafts read as Not submitted; (2) a separate Draft state | (1) | Drafts are private; no Tutor draft read exists (P17-05) |
| Student page scope | (1) shared classes only, no practice or mastery; (2) the whole Student record | (1) | Record scope; flagged for operator review (P17-07, P17-08) |
| Queue filters | (1) additive enum values, filters and sort, old value unchanged; (2) redefine `awaiting-marking` | (1) | Backward compatible; reuses the Phase 15 `readyToPublish` predicate (P17-09) |
| Publish and next | (1) next row read fresh from the server; (2) next from the cached page | (1) | Avoids stale or another Tutor's work (P17-11) |
| Decision 4 recommendation | (a) amend as a new version with a note; (b) Reset only | (a), recommended to the operator | Gate, not decided here (P17-13, P17-16) |
| Amendment storage | A1 stored fields (content-type change); A2 derived from the audit log | A1, recommended to the operator | A2 joins the audit log on every read (P17-14) |
| Amendment drafting | (1) one atomic transition, edits held in the browser; (2) unpublish, edit, republish | (1) | The Student never sees a gap (P17-13) |
| Insights | (1) one new insights read, existing reads unchanged; (2) extend `score_stats` | (1) | No change to existing callers; per-Student rows link to the Student page, not attempts (P17-17) |
| Tutor content reads | Materials and announcements web-only; homework gets a Tutor branch and grant | As stated | Backend already scopes materials and announcements for Tutors (P17-19, P17-20) |

## Deferred

Mastery and practice for Tutors on the Student page; Tutor attempt-answer review; historical class membership; Student notification of amendments (Phase 21); Tutor navigation and Home (Phase 18).
