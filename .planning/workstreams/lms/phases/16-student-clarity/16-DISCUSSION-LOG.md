# Phase 16: Student clarity - Discussion log

**Date:** 2026-11-27
**Mode:** Unattended, explicitly requested by the operator. No interactive answers or approval were solicited or inferred.

Audit trail only. The canonical decisions and reasons are P16-01 to P16-24 in `16-CONTEXT.md`; the proposed contract is `docs/contract-gaps/lms-phase-16-student-clarity.md`.

| Area | Alternatives considered | Selected and reason | Decisions |
|---|---|---|---|
| Gate | Treat Phase 15 approval as sufficient; record Phase 16 separately | One proposed batch and stop; approval is phase-specific | P16-01 |
| Existing work | Revisit landed behaviour; build on Phase 15 | Keep acknowledged saves, centre time, release and refusal guarantees | P16-02, P16-03 |
| Test states | Guess from availability; probe result/start; own list summary | Server-owned summary joined to existing reads; GET remains read-only | P16-04, P16-05 |
| Due grouping | Current page only; complete scoped inventory | Complete inventory, Sydney week boundary and truthful partial failures | P16-06, P16-07 |
| Writing | Separate new/draft pages; canonical homework page | One admitted page with existing draft and open rubric; preserve save guards | P16-08 |
| Results | Keep duplicate Analysis; combine result; loosen player read after close | Canonical result with its own safe definition; preserve player admission | P16-09, P16-10 |
| Timer origin | Infer from elapsedSeconds; browser-only flag; durable validated origin | Existing append-only event payload with server validation; historical UNKNOWN | P16-11 |
| Progress | Mixed test/practice score line; per-subject tests and combined mastery | Named test trends, explainable strongest/weakest topics, practice in topic counts | P16-12, P16-13, P16-14 |
| Practice inventory | Global/live bank; owned mistakes only; scoped closed-test bank | Enrolled subject-level closed MODULE content plus existing released own mistakes; empty content remains empty | P16-15, P16-16, P16-18 |
| Automatic mistakes | Result-render side effect; submit postcondition | Retry-safe materialisation on submit, preserving item review state | P16-17 |
| Announcements | New API; existing list and safe rendering | Existing scoped reads, successful-content cleanup and safe links | P16-19 |
| Phones | Collapse everything; summaries and secondary disclosures | Primary work remains visible and keyboard-accessible | P16-20 |
| Release wording | Silently widen access; invent test publication; flag ambiguity | Preserve existing explicit gates and flag the terminology for operator review | P16-21 |
| Verification | Full suites by habit; targeted standing gate | Every future plan carries D-21, actual selections and evidence limits | P16-22, P16-23, P16-24 |

No alternatives in this log constitute operator approval. Bank eligibility and unrecoverable historical origin are documented limits. No additional roadmap work or todo was folded into Phase 16. Task completion and documentation checks are recorded in `16-SUMMARY.md`.
