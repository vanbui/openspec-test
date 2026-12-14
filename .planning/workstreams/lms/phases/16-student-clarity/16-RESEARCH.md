# Phase 16 local research

Date: 2026-11-27. Offline repository inspection only; no source-input directory or environment file read. Research and review are inline under `SingleAgentPrompt.md`. Binding: `16-CONTEXT.md`, `16-UI-SPEC.md`, the six approved items in `docs/contract-gaps/lms-phase-16-student-clarity.md`, Phase 16 of ROADMAP and STU-18..STU-25. D-01..D-30 remain fixed. Discussion and UI design were reused, not repeated.

## Evidence and implementation seams

| Approved item | Existing seam | Planning consequence |
|---|---|---|
| 1 own test state | `apps/backend/src/lms/attempts/start-save.ts` list branch; `scope/projection.ts`; strict `http/schemas.ts` | Add a list-specific projection/schema; join only admitted test IDs to own attempts; no writes, player-schema widening or module field addition. |
| 2 practice topics/bank | `src/api/lms-question-set/{routes,controllers}/practice.ts`; `src/lms/practice/operations.ts`; `scope/{operations,filters,predicates,projection}.ts` | Existing itemAgrees accepts nullable sourceAnswer without fresh class eligibility. Implement a shared eligibility seam and apply it to catalogue, selection, read, answer and replay. New route requires all three app/grant/scope policies, registry, Student catalogue and literal matrix row. |
| 3 mastery | `src/lms/progress/aggregates.ts` queries submitted MODULE attempts only; mastery counts answer-topic links, including existing ungraded semantics | Add committed own practice rows, deduplicate distinct topics, use attemptedAt for practice and submittedAt for tests. Reuse current-scope eligibility; no persisted aggregate or scheduler. |
| 4 named trends | `scorePoint` in aggregates | Add test and subjectLevel from validated MODULE parents; retain test-only numeric semantics and ordering. |
| 5 late result/origin | `attempts/submit-result.ts`, `audit/event-log.ts`; web `features/tests/result-service.ts` requires detail and result grants and calls detail first | Supply result-specific definition and subjectLevel with current own-submitted admission; remove web detail dependency. Validate timer origin before transition and retain first event origin on replay; legacy UNKNOWN. No audit endpoint or player-window relaxation. |
| 6 automatic mistakes | submit already holds owner/attempt transaction; private materialize in practice opens its own owner transaction | Extract transaction-aware core with consistent lock order, retaining standalone manual wrapper. Call core from first submit and replay before success; do not nest independent owner transactions. Failure injection must prove rollback or safe committed-submission recovery. |

Paths in rows 2..6 under src are relative to `apps/backend`. New helper filenames in plans are deliberate planned files, not claims of existing modules.

## Established web patterns

- `features/classes/classes-service.ts` and `class-context.ts` already validate complete authored module collections and verified breadcrumbs; preserve the 1,000-module bound and unavailable recovery. Dashboard currently uses page-one reads; replace that assumption for due work.
- `features/writing/submission-service.ts`, editor-state/departure and rubric-presentation retain the latest acknowledged draft and release filtering. Consolidation changes composition and admitted redirects, never create-on-GET.
- Existing tests feature contains test-service, test-schema, result-service/schema/view, timer, submit-state and test-actions. Practice has service/schema/actions/state/session/view; Progress has service/schema/model/charts/view. Use these seams rather than a second transport.
- Reuse native details/summary with per-record retained state; primary editor, rubric, current question and announcement body remain open. Existing SafeMath/private media supply safe content; verify links rather than adding a renderer dependency.
- New routes `/todo` and `/announcements` require route-inventory ownership. Analysis and old submission entries become admitted redirects. Each creating plan owns its route inventory update immediately; route-inventory writes are serialized. Shared real-backend fixture edits follow disjoint web work.

## Conservative decisions for execution

1. Approval line, not the stale Proposed paragraph, activates exactly the six approved deltas. Extend the historical checker by composable per-item activation, preserving old ledgers and negative drift tests. Validate the approval once and every active delta; reject partial active surfaces. Do not demand all later items while an earlier coherent backend plan runs.
2. Backend plans are sequential because specification, runtime schemas, scope, checker and generated LMS client overlap. Each item lands with its executable backend tracer, schema checks and owned client. Catalogue/read and explicit bank selection split across two plans; each is independently complete for its installed subset. No web consumer begins until all six backend plans pass. Web work is split into foundations, To do/dashboard, writing, result/player, practice, Progress and announcements to keep runs bounded.
3. Use one server cutoff per response. Unknown/malformed eligibility fails closed. Nullable sourceAnswer bank items require closed MODULE eligibility; released own mistake items keep their separate submitted MODULE/valid ENTRANCE eligibility, with renewed parent scope. Never convert entrance material into a bank.
4. Prefer a transaction-aware existing mistake core under the submit transaction. If the actual lock graph cannot support it without shared schema changes, stop that task with a precise blocker; do not acknowledge a broken postcondition or invent a migration. Rollback preserves Student work and append-only history.
5. Plans are reversible coordinated service/contract/consumer edits, with costly rollback once bank items and origin payloads exist. Never delete those records to roll back a view. No one-way storage change is authorized.
6. Current offline comparison `git log HEAD..<locally resolved default ref> -- apps/backend` returned no entries. This proves only local-ref parity. Before each backend plan repeat the local check and plan review. Host must attest default-ref freshness; stale/unknown refs block backend execution. No fetch, merge, network or git mutation is authorized here; newer changes require reconciliation in a separately authorized session and repeat review.
7. All browser, Playwright, live HTTP/Strapi integration, installs and missing-dependency setup are host work. No execution pass can be claimed while a required host check is pending. No installs authorized by these plans.
8. CSRM measured-route code and shared grant loader are not planned changes. A new LMS catalogue entry reaches grant-isolation tests, but does not by itself alter a measured CSRM request path. Reassess actual imports/diff per task; shared loader/bootstrap changes would trigger the conditional CSRM E2E/performance command in 16-VALIDATION.md.

## Validation architecture

Use `16-VALIDATION.md` for exact commands and execution environments. Each plan embeds its targeted selection and D-21 obligations. Finish a task, its local and host-selected checks, and its own SUMMARY entry before the next task. A pending host task is a clean stop, never a pass. Final integration owns inventory/fixture convergence and the union of affected journeys once; do not repeat valid unchanged evidence.

Known limits: empty practice bank in an enrolled subject; historical timer UNKNOWN; existing server whole-day Progress filters; Phase 15 video/refresh intermittents, skips, unrun real-backend and unavailable PostgreSQL concurrency evidence, and Phase 23 rejection fixture remain separate. No feature test ran during research.
