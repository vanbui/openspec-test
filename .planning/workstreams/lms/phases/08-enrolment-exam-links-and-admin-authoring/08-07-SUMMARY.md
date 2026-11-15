---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "07"
status: complete
subsystem: lms-admin
tags: [lms, admin, authoring, math-markdown, rbac]
requires: [08-01]
provides: [gated-admin-actions, admin-features-route, admin-entry, math-markdown-input, enrolment-approval-panel]
affects: [08-08, 08-09, 08-10, 08-11]
tech-stack:
  added: ["@codemirror/commands@6.11.1", "@codemirror/lang-markdown@6.5.2", "@codemirror/language@6.13.1", "@codemirror/state@6.7.6", "@codemirror/view@6.43.15", "mathlive@0.111.4"]
  patterns: [permission-gated-menu-links, server-decided-features, dynamic-admin-imports]
key-files:
  created:
    - apps/backend/src/admin/app.tsx
    - apps/backend/src/admin/lms/api.ts
    - apps/backend/src/admin/lms/approval-panel.tsx
    - apps/backend/src/admin/lms/decisions.ts
    - apps/backend/src/admin/lms/math-input.tsx
    - apps/backend/src/admin/lms/pages.tsx
    - apps/backend/src/lms/admin/extensions.ts
    - apps/backend/tests/lms-admin-extensions.integration.test.ts
    - apps/backend/tests/lms-admin-ui.unit.test.ts
    - docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md
  modified:
    - apps/backend/package.json
    - apps/backend/src/index.ts
    - pnpm-lock.yaml
completed: 2026-11-15
commits: 3
---

# Phase 8 Plan 7: Admin shell, actions and math input Summary

The shared admin entry now offers LMS authoring only when the server says so: three permission-gated menu links, a features route, the math-markdown editor and the enrolment approval panel. With LMS off, none of the new actions, routes or links exist, and the math field stays editable (D-02).

## What changed

- **Dependencies** (`2fc9aa4a`): the five CodeMirror packages and MathLive are pinned exactly, with provenance in `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`. Install scripts were disabled.
- **Server** (`5c0791ca`):
  - The author, import and offline-import actions are registered only when LMS is enabled. The send and manage actions came with 08-04, and the Phase 4 approve action is unchanged.
  - `GET /lms/features` returns `{ enabled: true, actions }`, listing only the LMS actions the admin holds. With LMS off it answers 404, with no session 401, and with no LMS action 403.
- **Admin** (`3a7a9c4a`):
  - `app.tsx` registers both math-markdown inputs. They use CodeMirror Markdown editing, MathLive equation entry and a preview through `@idambox/math-markdown`.
  - Three menu links, each requiring its action. Each points to a placeholder page that checks the features route until 08-08..08-10 replace it.
  - The enrolment Edit View panel.
  - Every LMS module loads through a dynamic import.

## Review and live verification (orchestrator)

Strapi ran on the host under `strapi develop`, with LMS on and then off. The flag was set in the process environment only, through temporary launch configurations that were reverted afterwards; no environment file was touched. The browser was signed in as the local development admin.

| Check | LMS on | LMS off |
| --- | --- | --- |
| Admin menu | Three LMS links present (online tests, offline exams, test assignments) | Only the core links; no LMS link |
| `GET /lms/features` | 200 for the super admin, with all six LMS actions; 401 with no session | 404 |
| `POST /lms/test-assignments/:id/exam-link` | 401 with no session | 405 (not mounted) |
| Placeholder page | "LMS online tests" renders after the features answer | Not reachable from the menu |
| Question Edit View (`body`, `explanation`) | Two math editors, each with "Insert equation" | Two math editors (D-02 exception holds) |
| CSRM Risk list | n/a | Unchanged |
| Console | No errors from the LMS modules | No errors |

The `strapi build` admin bundle compiled (TS compile and admin build both passed).

Targeted tests on the host after review: the plan's own tests plus every suite the change reaches. These were `lms-exam-token`, `lms-admin-ui`, `lms-domain-attempt` (unit and integration), `lms-exam-links`, `lms-admin-extensions`, the LMS authorization matrix, the CSRM authorization matrix (unchanged) and its provenance test. Result: 922 tests, 919 passed, 0 failed, 3 skipped (PostgreSQL-only paths). `lms-endpoints-approval`: 38 tests, 35 passed, 0 failed, 3 skipped.

## Notes for the operator

1. **Route paths:** Strapi 5.51 mounts admin-type routes with a custom prefix at `/lms/...`, not `/admin/lms/...`. This is the Phase 4 convention (authorization-matrix row 47 is `/lms/enrolments/{id}/approve`, and the contract test asserts `/admin/lms/...` is refused). The records' "`/admin/lms/...`" refers to the admin route type, and the code is consistent with Phase 4.
2. **Admin input styling: resolved by amendment 1** (`docs/contract-gaps/lms-admin-authoring-extensions-amendment-1.md`, approved by vanbui on 2026-11-15; commit `9e8c294f`). `@strapi/design-system` and `@strapi/icons` are pinned at 2.2.3 to match `@strapi/admin@5.51.0`; the lockfile resolves one version of each, and provenance is in `ADMIN-AUTHORING-DEPENDENCIES.md`.
   - **Restyled:** the math input (Strapi field label, hint and error, a bordered editor that highlights on focus, Strapi buttons, an equation panel, a preview toggle), the approval panel (Strapi buttons and `Dialog`), the placeholder pages (`Layouts` and `Page` with an empty state), and the menu icons (Book, File, PaperPlane).
   - **Bugs found and fixed in the live check:** the equation entry never took focus when opened, because MathLive applies focus asynchronously after it connects. It now focuses on a timer and returns focus to "Insert equation" on Cancel. The equation field also kept MathLive's white background in dark mode and now inherits the admin theme.
   - **Verified live, LMS on, at 1440 in light and dark:** equation insert works (`\(x^2\)` inserted, KaTeX preview renders); axe finds 0 WCAG 2.2 AA violations on both math fields, including with the preview and equation panel open, in both themes.
   - **Verified live, LMS off:** no LMS links, and the restyled editor still renders (D-02).
   - **Build and tests:** the admin build passes; `lms-admin-ui`, `lms-admin-extensions` and `lms-endpoints-approval`: 44 tests, 41 passed, 0 failed, 3 skipped.
3. **Enrolment approval panel: verified live on 2026-11-15** after the LMS UAT seed gained enrolment data (`56f94518`). With `IDAMBOX_SEED_LMS_UAT=true` the scenario now creates two campuses (North and South Learning Centre, codes `UAT-NORTH` and `UAT-SOUTH`) and one pending lead, Uma Tester, at North. Both are created once and are added to existing databases on the next boot.
   - **Panel:** appears only on the pending lead; axe finds 0 WCAG 2.2 AA violations.
   - **Confirm dialog:** opens with focus on Cancel; Escape dismisses it.
   - **Approving:** sets the lead to APPROVED and links a provisioned user.
   - **A second lead submitted through the public route** at South (Pat Visitor) was approved the same way.
   - **Two defects found and fixed** (`1d443bef`):
     - The edit view kept showing PENDING after approval. The panel now refetches the entry and confirms with an admin notification.
     - Editing an approved enrolment was refused with an outdated "in this phase" message. It now states the rule. The code `LMS_ENROLMENT_TRANSITION_FORBIDDEN` and the behaviour are unchanged, and the server refused the stale save, so the approval and the link held.
   - **Known limit:** the provisioned-user relation on the form updates only on the next load. Strapi keeps relations in a separate cache that it doesn't expose, and an unchanged relation is never written.
   - **Tests:** the enrolment, admin and UAT selection ran 75 tests: 70 passed, 0 failed, 5 skipped (PostgreSQL). The admin build passes.
4. **Not run:** the PostgreSQL selections, and screenshots at 375px. The Strapi admin isn't an LMS-themed surface, and its narrow layout collapses the menu.

## Self-Check: PASSED with the open items above
