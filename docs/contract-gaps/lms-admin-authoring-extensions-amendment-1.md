# lms-admin-authoring-extensions amendment 1: Strapi's design system for the LMS admin inputs

Phase 8 (ENR-02 UI, ENR-04, ENR-05), workstream `lms`. Amends the approved record `docs/contract-gaps/lms-admin-authoring-extensions.md` (approved by vanbui on 2026-11-15), section "Dependencies (P8-18)". Decisions D-02, D-18 and D-19, and P8-13..P8-18, are unchanged. Raised by the 08-07 review (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-07-SUMMARY.md`, note 2).

Operator approval: approved — vanbui — 2026-11-15

Affected workstreams: csrm, lms, iam

## Why

The approved record's dependency list names the editor packages but no UI kit for the admin. So 08-07 built the `math-markdown` input, the enrolment approval panel and the placeholder pages with plain HTML controls. A live check with LMS on showed they work but don't match the rest of Strapi admin:
- The labels are unstyled.
- The buttons look like the browser's defaults.
- The editor has no field border.
- Errors don't use Strapi's field error style.
- The confirm step uses a bare `<dialog>`.

Plans 08-08 to 08-10 add the authoring, offline-exam and test-assignment pages on the same base. Fixing it now saves restyling three more surfaces later.

Strapi admin is built on `@strapi/design-system`, which has the field, button, dialog, layout, typography and status components the admin already uses. `apps/backend` gets it today only through `@strapi/admin`, so importing it directly from `src/admin` relies on hoisting. That breaks the repository's rule to declare what you import, and it could fail under a stricter pnpm layout.

## Proposed change

Add two exact pins to the approved list, as direct `apps/backend` dependencies:

| Package | Version | Why this version |
|---|---|---|
| `@strapi/design-system` | `2.2.3` | The exact version `@strapi/admin@5.51.0` pins, already in the lockfile. A different version would ship two copies of the design system and theme provider in the admin bundle. |
| `@strapi/icons` | `2.2.3` | The exact version `@strapi/admin@5.51.0` pins, already in the lockfile. It replaces the text glyph used as the LMS menu icon. |

Both packages are already in the repository's dependency graph at these versions, and the change adds no new code to the bundle. Before install, the host provenance check still runs and is recorded in `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`: registry metadata, maintainers, licence, install scripts, and confirmation that the release is at least two weeks old. Install with `pnpm --dir apps/backend add -E --ignore-scripts`. The version must stay in step with `@strapi/admin`: a later Strapi upgrade moves these pins with it, and the dependency record says so.

### Use

- `apps/backend/src/admin/lms/math-input.tsx`: `Field.Root`, `Field.Label`, `Field.Hint` and `Field.Error` around the editor, with a bordered `Box` for the CodeMirror mount, `Button` for "Insert equation", "Insert" and "Cancel", and an `Accordion` or toggle for the preview. Behaviour, value handling and the safe preview renderer don't change.
- `apps/backend/src/admin/lms/approval-panel.tsx`: `Button`, the design system's `Dialog` for the confirm step, and `Typography` for the status line. States and requests don't change.
- `apps/backend/src/admin/lms/pages.tsx`, and the 08-08..08-10 pages: `Layouts` and `Page` from `@strapi/strapi/admin`, with design-system components inside.
- `apps/backend/src/admin/app.tsx`: an `@strapi/icons` icon for the three menu links.

All LMS modules still load through dynamic imports, so nothing new loads with LMS off. The one exception is the `math-markdown` input, which stays registered under D-02 and gets the same styling in both flag states.

## Not changed

- The admin actions, routes, the features route, policies and the LMS on/off behaviour.
- No content-type, JDL or `specification.json` change.
- CSRM admin: with LMS off it looks as it does today. CSRM doesn't import the new admin modules, and Strapi's own admin already uses the same design-system version.
- No change to `apps/csrm`, `apps/lms` or any shared web package. CSRM and LMS keep their own semantic design tokens, and the Strapi admin keeps Strapi's theme.

## Tests

- `apps/backend/tests/lms-admin-ui.unit.test.ts` unchanged: the decision logic doesn't move.
- `pnpm --dir apps/backend build`: the admin build must pass, and the bundle must contain one copy of `@strapi/design-system`. Check that the lockfile resolves a single version.
- Browser check of the admin with LMS on and off, at 1440:
  - the question Edit View math fields
  - the enrolment approval panel, with a pending enrolment created through the public route once a campus is open for enrolment
  - a placeholder page
  - Strapi's dark theme
  - keyboard focus order and visible labels, checked with axe on the Edit View
- `lms-endpoints-approval.integration.test.ts` and `lms-admin-extensions.integration.test.ts` unchanged and run.

## Alternatives considered

1. **Keep plain HTML controls.** Works, but the authoring pages would look foreign inside Strapi admin, and every page would need its own accessible-dialog and field-error handling. Rejected for quality.
2. **Hand-written CSS against Strapi's theme.** The design system's theme lives in a styled-components provider, not in CSS variables, so values would be copied and drift on upgrade. Rejected.
3. **Import the design system without declaring it.** Relies on hoisting, which breaks the repository's dependency rule. Rejected.
