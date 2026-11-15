# Phase 1 — RUNBOOK Step 0 baseline

- **Date:** 2026-10-20 (06:18Z–10:42Z)
- **Revision measured:** `9358619d` (application code unchanged since; later commits are planning documents only)
- **Host:** 12th Gen Intel Core i7-1265U laptop, 31.8 GiB RAM, Windows 11 Pro 10.0.26200, Node 24.21.0, pnpm 11.24.0. This is not the workstation that recorded `docs/performance/phase-08-baseline.md`.
- **Host load:** NOT quiet. Planning runs were active on the same machine during the backend suite and most of the E2E run, and other developer applications were open.

## Results

| Gate | Command (from the repository root) | Result | Duration |
|---|---|---|---|
| Backend suite | `pnpm --dir apps/backend test` | **PASS** — 2,577 tests: 2,570 pass, 0 fail, 7 skipped (includes the CSRM authorization matrix) | 101 min |
| CSRM typecheck | `pnpm --dir apps/csrm typecheck` | **PASS** | — |
| CSRM unit | `pnpm --dir apps/csrm test` | **PASS** | — |
| CSRM E2E | `pnpm --dir apps/csrm test:e2e` | **FAIL** — 256 passed, 7 failed, 4 skipped, 5 did not run | 2.7 h |

## E2E failures

| Project | Spec | Failure |
|---|---|---|
| desktop | `administration-workflow.spec.ts:435` (CSV administration imports) | test timeout (180 s) |
| desktop | `design-system-conformance.spec.ts:297` (documented repair points) | test timeout (180 s) |
| desktop | `performance.spec.ts:395` `/app/review/assessments/{documentId}` | populated content not visible within 15 s |
| desktop | `performance.spec.ts:395` `/app/risks` | `page.goto: net::ERR_NETWORK_IO_SUSPENDED`, then populated content not visible |
| desktop | `performance.spec.ts:395` `/app/risks/{documentId}` | `PERFORMANCE_ROUTE_UNRESOLVED` (fixture link not visible within 15 s) |
| mobile | `ai-context-provenance.spec.ts:327` | locator click, test timeout (180 s) |
| mobile | `assessment-navigation-lifecycle.spec.ts:109` | element not visible within 60 s |

None of the failures is a performance-budget breach: every performance failure happened before a sample was measured. `ERR_NETWORK_IO_SUSPENDED` is the browser's report of suspended network I/O (host sleep or power management), and the other failures are timeouts consistent with a loaded or suspended host. That is a likely explanation, not a proven one.

## Attempt 2 — quiet, awake host

- **Date:** 2026-10-20 12:17Z–13:24Z, revision `d50b7dd3` (application code unchanged from `9358619d`; Phase 1 had added only the benchmark harness under `apps/backend/scripts/` and its unit test).
- **Host:** same laptop; no dev servers, builds, test runs or planning runs; sleep held off for the run.
- **Command:** `pnpm --dir apps/csrm test:e2e`, immediately after the benchmark and the Phase 8 web spec (which passed).
- **Result:** **FAIL** — 255 passed, 5 failed, 4 skipped, 8 did not run (1.1 h).

| Project | Spec | Failure |
|---|---|---|
| desktop | `exports-and-imports.spec.ts:77` (Risk register export) | element not visible within 15 s |
| desktop | `request-attachments.spec.ts:1068` (COLLAB02_UAT012) | test timeout (600 s) on a click |
| desktop | `risk-register-workflow.spec.ts:431` | "Treatment status is fully visible without scrolling at 1440px": 1425.7 px, limit 1399.5 px |
| mobile | `risk-curation.spec.ts:263` (PH16_SC2_SUGGEST_PAYMENT_FILE) | element not visible within 15 s |
| mobile | `risk-register-workflow.spec.ts:431` | same layout assertion: 1424.0 px, limit 1399.5 px |

No spec failed in both attempts. The layout assertion failed in both projects in attempt 2 and passed in attempt 1, so it depends on run order or data rather than being a fixed break; the rest are timeouts. Recording it in `.planning/WINDOWS.md` was attempted and refused: that ledger is already inconsistent (its JSON block merges entry 1 into entry 10, so its counts disagree), which needs repair by whoever owns it.

## Status

**Baseline not confirmed: the CSRM E2E suite is not reliably green on this host before any LMS change.** This is a pre-existing CSRM condition (owner: `csrm` workstream), not an LMS regression. Until it is resolved, the standing gate's "CSRM E2E unchanged" is judged as **no new failures relative to these two attempts**: each Phase 1 gate run must list its failures and show that every one is among the specs above or an equivalent timeout, and any new failure, any repeatable failure of the same spec, or any authorization-matrix change blocks. The operator should decide, with the `csrm` workstream, whether to stabilise the suite (above all the `risk-register-workflow.spec.ts:431` layout assertion) before plan 01-03.

## Attempt 3 — after the `csrm` stabilisation merge

- **Date:** 2026-10-21 00:26Z–01:27Z, revision `29c06b1a` (merge of the `csrm` fixes, including `8d3fc60b` for the wrapped table columns and the export spec; no LMS application change since attempt 2).
- **Host:** same laptop; no dev servers, builds, test runs or planning runs; sleep held off for the run; CPU load 5 % at the start.
- **Command:** `pnpm --dir apps/csrm test:e2e`.
- **Result:** **FAIL** — 266 passed, 2 failed, 4 skipped (1.0 h). The attempt 2 layout assertion (`risk-register-workflow.spec.ts:431`) and the export spec now pass.

| Project | Spec | Failure |
|---|---|---|
| desktop | `accessibility.spec.ts:305` (signed-in CSRM shell) | `expectSettled`: 85 `[data-slot="skeleton"]`/`[aria-busy="true"]` elements still present after 15 s at 1440 px |
| desktop | `request-attachments.spec.ts:1068` (COLLAB02_UAT012) | line 1266: focus is not on the restored file's `Download vendor-questionnaire.xlsx` after Restore (element present, not focused) |

**Reproduction.** A focused re-run on a fresh harness (`pnpm --dir apps/csrm test:e2e --project=desktop e2e/accessibility.spec.ts e2e/request-attachments.spec.ts --repeat-each=2`) failed both specs again on their first iteration with the same messages. Their second iterations in the same harness passed, which suggests a first-use (cold) condition rather than load. The other four failures in that re-run were second iterations of accessibility specs that share the harness's mutable data, and they are not evidence. One earlier attempt of the re-run never started: the harness's Strapi start exceeded the 600 s `webServer` timeout while cleaning `apps/backend/dist`.

`request-attachments.spec.ts:1068` has now failed in attempts 2 and 3 and in the re-run, so it is a repeatable failure, not host noise.

**Status: GO condition 4 is still not met.** Both failures are in CSRM code and specs (owner: `csrm`), with no LMS change involved. Plans 01-03 onward stay blocked until the `csrm` workstream makes both specs pass from a fresh harness and a full run is green on a quiet host.

## Attempt 4 — after the `csrm` first-run fixes

- **Date:** 2026-10-21 04:33Z–05:35Z, revision `e2e4e1fd315989f72a3361e665ef2b0f60781641` (merge of `2a76db82`, which focuses the restored file's action in the layout the browser shows, and `b4b32d7c`, which warms the E2E harness before the first test; no LMS application change since attempt 3).
- **Host:** same laptop; no dev servers, builds, test runs or planning runs; sleep held off for the run.
- **Command:** `pnpm --dir apps/csrm test:e2e`, exit 0.
- **Result:** **PASS** — 268 passed, 0 failed, 4 skipped (1.0 h). Harness warm-up: the analyst Home settled 2,170 ms after the servers answered. `accessibility.spec.ts:305` and `request-attachments.spec.ts:1068` (both projects) pass.

**Harness start-up note (owner `csrm`).** One earlier start of this attempt, at the same revision (04:19Z), and one re-run during attempt 3 never reached a test. In both, the Strapi `webServer` exceeded Playwright's 600 s start timeout. When `strapi develop` regenerates types (about 60 s), the dist clean inside "Compiling TS" then takes about 450 s on this host, and the whole start passes 600 s. When the types are unchanged, the same steps take about 2 s and 13–32 s. A start timeout runs no test, so it is not a test failure, but the harness has little margin on this laptop.

**Status: GO condition 4 is met.** The Step 0 baseline for the standing gate is attempt 4: backend suite, CSRM typecheck and CSRM unit tests from attempt 1, and CSRM E2E green at `e2e4e1fd`. From here on, "CSRM E2E unchanged" means green.
