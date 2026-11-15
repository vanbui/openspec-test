---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "08"
subsystem: lms-admin-authoring
tags: [strapi, docx, authoring, admin]
requires: [08-03, 08-07]
provides: [online-test-authoring, reviewed-docx-import]
affects: [08-09, 08-10, 08-11]
requirements-completed: [ENR-04, ENR-05]
tech-stack:
  added: []
  patterns: [document-service-transactions, strict-provider-settings, reviewed-import-drafts]
key-files:
  created:
    - apps/backend/src/lms/docx/index.ts
    - apps/backend/src/lms/docx/enrichment.ts
    - apps/backend/src/lms/ai/authoring-config.ts
    - apps/backend/src/lms/ai/authoring-provider.ts
    - apps/backend/src/lms/authoring/routes.ts
    - apps/backend/src/lms/authoring/service.ts
    - apps/backend/src/admin/lms/authoring/page.tsx
    - apps/backend/tests/lms-docx-import.unit.test.ts
    - apps/backend/tests/lms-authoring-routes.integration.test.ts
  modified:
    - apps/backend/src/lms/admin/extensions.ts
    - apps/backend/config/ai.ts
    - apps/backend/.env.example
    - apps/backend/src/admin/lms/pages.tsx
key-decisions:
  - Reuse the already pinned dependencies without installation or lockfile changes.
  - Reject external resource resolution during the synchronous equation transform and restore the platform in finally.
  - Preserve unresolved import references for explicit human correction and keep import free of persistence.
  - Register an early authoring-prefix refusal boundary so disabled routes return 404 before the admin fallback.
duration: not recorded
completed: 2026-11-15
coverage:
  - deliverable: Bounded DOCX parsing and local equation conversion
    verification:
      - kind: test
        ref: apps/backend/tests/lms-docx-import.unit.test.ts
        status: pass
    human_judgment: false
  - deliverable: Permission-protected authoring and unsaved import routes
    verification:
      - kind: test
        ref: apps/backend/tests/lms-authoring-routes.integration.test.ts
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-authoring-provider.unit.test.ts
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-authoring-import.unit.test.ts
        status: pass
    human_judgment: false
  - deliverable: Strapi authoring and per-question import review page
    verification:
      - kind: command
        ref: pnpm build (apps/backend)
        status: pass
      - kind: test
        ref: apps/backend/tests/lms-authoring-admin-state.unit.test.ts
        status: pass
    human_judgment: true
    rationale: Browser verification, visual adequacy and interaction checks are assigned to the reviewer by the operator.
---

# 08-08 Summary: online-test authoring and reviewed DOCX import

Only plan 08-08 was executed. The implementation and automated plan checks are complete; browser verification is explicitly deferred to the reviewer. Phase 8 remains in progress (7/11 plans). ENR-04 and ENR-05 above identify this plan's contributions; their workstream requirement status remains pending the other authoring plans and phase exit.

## Change set

- Ported the pure DOCX parser by intent from `$LMS_SOURCE/apps/backend/src/services/docx-test-import`, with synthetic in-memory DOCX builders and ten source test modules adapted to `node:test`. Strict-null fixes preserve the source parser's behavior. No source environment files, dependency directories or user records were copied, and the source checkout was not written.
- Added bounded ZIP/XML processing, the approved 20 MiB upload ceiling, local equation conversion using the supplied compiled stylesheet, rejected external declarations, and disabled external reads, HTTP and writes during the synchronous transform. Upload working copies live under the OS temporary directory and are removed in `finally`; the existing multipart cleanup removes request-owned files even on refusal.
- Added the nine approved online-test admin operations: list, create, load, reconcile, delete, stats, answer-key confirmation, reset and DOCX import. Authoring and import have separate actions. Disabled authoring paths answer 404, unauthenticated callers are refused, and missing grants answer 403. These remain admin routes under `/lms`, outside the content API contract.
- Authoring uses the 08-03 validation, mapping, normalization and reconcile modules. Composite writes run in Document Service transactions with definition locks. Duplicate or foreign child identities, invalid answer keys and unresolved import anchors are refused. Any attempt freezes save, delete, reset and answer-key confirmation. Stats include total/submitted attempts and per-question answered/correct counts.
- Added raw `LMS_AI_DOCX_*` configuration and a frozen strict parser on the writing-settings pattern. Unset settings are deterministic; malformed/incomplete settings are unavailable and cannot invoke transport. Explicit compatible configuration uses the existing shared client unchanged, with bounded output, cancellation and diagnostics disabled. Suggestions are separate from the imported definition and require explicit adoption. All transport tests use injected fixtures.
- Replaced only the online-test placeholder with the Strapi design-system authoring page: paged list, named module/subject-level choices, math-markdown question/passage/option/explanation inputs, option correctness, media and knowledge-point links, reconcile preview, statistics, destructive-action confirmation and DOCX review. Every imported question needs a review acknowledgement before save; edits clear acknowledgements. Failed requests retain the draft.

Dependencies and `pnpm-lock.yaml` are unchanged from the supplied host installation (`056bbc9f`), whose provenance remains in `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`. The approved extension record and amendment 1 were checked before implementation. No content type, domain model, content API operation, grant catalogue or shared compatible client was changed.

## Commits

| Commit | Change |
|---|---|
| `4413ef77` | Bounded parser, equation conversion, synthetic fixtures and source pure tests |
| `257c8db4` | Protected authoring/import backend, configuration and workflow tests |
| `cfac2642` | Strapi authoring page, typed admin helper and review-state tests |

## Checks run and results

Commands below ran from `apps/backend`; every compiler invocation used `npx --offline`.

| Check | Result |
|---|---|
| `pnpm run grading:build` | PASS |
| `node scripts/refuse-maintenance-switches.mjs` | PASS |
| `npx --offline tsc --pretty false` | PASS |
| `npx --offline tsc -p tests/tsconfig.json --pretty false` | PASS |
| `node --test --test-timeout=300000 .tmp/tests-dist/tests/lms-docx-import.unit.test.js` | PASS: 563 tests, 70 suites, 0 failures/skips |
| `node --test --test-concurrency=1 --test-timeout=300000 .tmp/tests-dist/tests/lms-authoring-provider.unit.test.js .tmp/tests-dist/tests/lms-authoring-routes.integration.test.js .tmp/tests-dist/tests/lms-authoring-*.unit.test.js` | PASS: 212 tests, 26 suites, 0 failures/skips; real HTTP and disposable SQLite |
| Existing `lms-admin-extensions.integration` and `lms-admin-ui.unit`, plus the parser suite | PASS: 569 tests, 70 suites, 0 failures/skips (563 parser + 6 registrar/UI regressions) |
| `pnpm build` | PASS: server compilation and production admin bundle |
| `npx --offline tsc -p src/admin/tsconfig.json --pretty false` | Pre-existing example-only failure: `src/admin/vite.config.example.ts` cannot resolve `vite` |
| `npx --offline tsc -p .tmp/authoring-admin-tsconfig.json --pretty false` | PASS: all real admin modules; temporary config extends the existing admin config and excludes only the unused `vite.config.example.ts` |
| Whitespace check with `cr-at-eol`, excluding the verbatim vendored XSL | PASS for authored changes; the supplied XSL retains its upstream trailing whitespace |
| Dependency manifest/lockfile comparison with `056bbc9f` | Unchanged |

The final selections cover create/load/reconcile, foreign identities, invalid options, refusal, a DOCX with both standalone and passage questions, no persistence during import, save after review, action separation, frozen definitions, pagination bounds, malformed uploads, all nine disabled HTTP paths, deterministic/unavailable provider behavior, strict suggestion validation, external-resource refusal, working-copy cleanup, oversize rejection and import review state. No real enrichment, mail or object-storage calls were made. The shared compatible client was not modified.

Temporary local evidence: `.tmp/lms-authoring-verification.log`, `.tmp/lms-authoring-regression-verification.log`, `.tmp/lms-authoring-bundle-verification.log` under `apps/backend` (ignored build/test artifacts).

## Deviations and issues encountered

- Task 1's provenance/install step was already complete. Per the operator instruction, no package command installed, added or upgraded anything.
- **Resolved correctness gap:** absent admin POST paths initially answered 405 through Strapi's fallback. A prefix-specific refusal boundary now registers during `register`, before routing, so disabled authoring paths consistently answer 404 without registering disabled operations. The HTTP suite verifies every method/path.
- Minimal wiring also touches the existing `src/lms/admin/extensions.ts` registrar and the `src/admin/lms/pages.tsx` export, which are necessary to reach the planned routes and replace the placeholder. The registrar test now includes the authoring routes while retaining its previous exact feature/exam-link expectations.
- Initial test adaptation corrected the source's old 10 MiB expectation to the approved 20 MiB limit. An integration fixture's nonexistent user-field query was corrected before the final passing run.
- The unused admin Vite example's missing type dependency remains unchanged. No additional package is necessary for the implemented page: the scoped strict typecheck and production build pass.

## Review behavior and limits

- Import never persists a test, passage, question or media file. Equations are converted locally. Embedded images remain explicit anchors with file-reference evidence and require manual Media Library linkage; unmatched knowledge-point labels remain visible for manual mapping. Neither images nor curriculum tags are silently guessed or discarded. Option images also retain explicit review anchors.
- The imported snapshot is retained in the current browser session. Reset restores that draft for review and a later explicit save; reloading loses the snapshot. The reset endpoint validates a supplied reviewed snapshot under the same locks and ownership checks. No competing persistence entity was introduced.
- Upload/preparation progress is indeterminate because the supplied admin fetch client has no upload-byte callback. The page does not invent percentage progress.
- Target choices are bounded to 1,000 modules and 1,000 subject-levels. The test list itself uses server pagination (25 by default, at most 100).
- Browser verification is **not run**, as instructed. No screenshots or browser acceptance are claimed. The reviewer should exercise authoring, composite import, per-question correction/acknowledgement, reset, refusal recovery, stats and the disabled state at mobile/desktop widths in light/dark themes, including keyboard and accessibility checks.

## Suites not run

Full backend suite; PostgreSQL authoring selection; full authorization/served-operation matrices; unchanged enrolment-approval integration suite; CSRM/LMS web unit, transport and E2E suites; shared compatible-client regression suites; browser/axe checks; CSRM performance exit gate (owned by 08-11). No external-service integration was run. No push occurred.

No other Phase 8 plan was started. Phase completion, cross-phase verification and requirement closure were not performed in this single-plan run.

## Orchestrator review and live verification (2026-11-15)

- **Commits audited:** no attribution in messages or content. The `openai-compatible` provider name is the product's existing provider-layer value.
- **Security review:** authoring routes check the LMS gate, admin session, the exact action and strict ids; uploads are size-bounded and copied into an OS temp directory removed in `finally`; writes go through the Document Service in a transaction with definition locks, and any attempt freezes the definition; `LMS_AI_DOCX_*` is deterministic when unset and unavailable when malformed (no transport call); the OMML transform refuses DOCTYPE/ENTITY declarations and stubs Saxon's file and HTTP hooks for the transform's duration.
- **Change:** the `/lms/online-tests` 404 boundary is a server middleware that runs on every request, including CSRM's; its path test now runs before the application lookup, so other applications pay only one anchored regex match.
- **Host re-run (fresh build):** plan selection plus the admin-extension and exam-link regressions, 790 tests: 789 pass, 1 skipped (exam links on PostgreSQL, gate not loaded for this run; it passed on PostgreSQL in the 08-05 run). `pnpm build` (server and production admin bundle) passes.
- **Live, Strapi develop with LMS on (Playwright, 1440 and 375):** the page lists the two UAT tests; importing `buildFormulaDocx()` gives one question with both equations converted to LaTeX (0 unresolved), nothing saved; save is blocked until the per-question acknowledgement, then asks for confirmation with the reconcile summary; confirm sends one POST (200) and the list shows 3 tests with statistics, answer-key confirmation and delete available. No console errors (only the 08-07 menu-link deprecation warnings). No horizontal overflow at 375. The first load after the build showed a blank page while Vite re-optimised the new editor dependencies; a reload fixed it (development server only). The imported fixture test remains in the local development database.
- **Follow-ups for 08-10 / Phase 9 polish (not blocking):** knowledge points and images are entered as raw comma-separated document IDs rather than pickers; the DOCX chooser is a native file input, not a design-system control; "1 questions" is not pluralised; indeterminate upload progress only.
- **Operator note, licences:** `apps/backend/src/lms/docx/enrich/omml/OMML2MML.XSL` is Microsoft's OMML-to-MathML stylesheet with one documented line changed, byte-identical to the EdBright Portal's copy. The file states no licence. Confirm its redistribution terms (with the SaxonJS notice, `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`) before any distribution.
