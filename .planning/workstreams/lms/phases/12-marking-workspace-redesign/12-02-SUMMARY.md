# 12-02 Summary: Tabs and pure presentation selectors

Completed plan 12-02 only under `12-CONTEXT.md` P12-12/P12-13 and the status-copy and publish-reason tables in `12-UI-SPEC.md`.

## Deliverables

| New file | Responsibility |
| --- | --- |
| `apps/lms/src/components/ui/tabs.tsx` | App-local shadcn new-york Tabs wrappers on the installed unified `radix-ui` package; exports Tabs, TabsList, TabsTrigger and TabsContent. Manual activation defaults at the root and remains configurable through the underlying prop. Semantic surfaces, borders, focus indicators and the existing LMS label typography alias; triggers have `min-height: var(--lms-field-height)`, whose existing definition has a 44px floor. |
| `apps/lms/src/components/ui/tabs.test.tsx` | Roles, selected state, panel associations, target-height class contract, arrow/Home/End focus without activation, Enter/Space activation, pointer selection, controlled values and caller classes. |
| `apps/lms/src/features/marking/marking-presentation.ts` | Pure `workspaceStatus` and `publishBlockingReason` selectors accepting explicit coordinator inputs. Reuses `publishReady`, `rubricScore` and `markingEditable`; no transport, announcements, state changes or mutation authorisation. |
| `apps/lms/src/features/marking/marking-presentation.test.ts` | Contracted status copy, operation/notice/save/failure precedence, each publish priority row and every compatible pair of rows, additional admission and review/in-flight variants, missing/invalid criteria, malformed selections, zero versus null/undefined, blank feedback/correction, and dirty over-limit edits. |

The publish reason returns `undefined` only when the domain readiness predicate and all supplied coordinator guards permit review. Pending publication requires a status check; other unresolved outcomes require comparison. Open review and in-flight guards use the operation-busy reason. Criterion definitions are checked independently from saved selections: unavailable definitions use the context reason; malformed or incomplete selections use the rubric reason. Complete saved zero with blank feedback remains ready. Readiness status is suppressed while any supplied publish guard applies.

Workspace status preserves operation precedence over acknowledged success notices, then saving and failure states, before settled publication/persistence status. Only typed publication/reset success notices are accepted; detailed recovery text belongs in the recovery panel. These selectors and Tabs are not integrated into the workspace in this plan.

## Verification

Every pnpm invocation used `pnpm_config_verify_deps_before_run=false`. Final checks after the typography alias correction:

| Command from repository root | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | PASS |
| `pnpm --dir apps/lms lint` | PASS; zero semantic-style violations |
| `pnpm --dir apps/lms exec vitest run src/features/marking src/components/ui/tabs.test.tsx` | PASS; 13 files, 460 tests, including all existing marking tests and 124 new tests |

No existing test, plan 12-01 source, domain predicate, dependency manifest or lockfile was edited. No Git command or commit was performed. No workstream state, roadmap, other plan or shared application file was changed.

Playwright and next build were not run, as requested while the separate browser run is in progress. Actual tab geometry, responsive workspace integration and browser acceptance remain for the later plans; unit target-height assertions do not claim browser measurements. Only the four requested source/test files and this summary were authored.

## Orchestrator review (2026-11-26)

- `publishBlockingReason` returned "Check publication status" while a publish was still in flight (pending transition with no blocked outcome). It now asks for a status check only when the outcome is uncertain (`blocked === 'uncertain'` and a pending publish); an in-flight transition reads "Wait for marking to finish saving or updating". Tests updated and two in-flight cases added.
- The selected tab now carries a primary border (`data-[state=active]:border-primary`) instead of the neutral border, so the selection does not rest on a faint surface change and survives forced colours as a border.
