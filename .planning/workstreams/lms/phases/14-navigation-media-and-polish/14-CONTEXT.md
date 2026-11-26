# Phase 14: Navigation, media and polish — Context

**Requirements:** UIX-13, UIX-14, UIX-15, UIX-16, UIX-18. **Findings:** UX-09, UX-10, UX-11, UX-13, UX-15, C-11, C-12, C-13, C-15.
**Start commit:** `88fa0423` (Phases 12 and 13 complete and accepted, so the edits to their files and the closing checks are unblocked). **Owns:** the shell navigation and breadcrumbs, the PDF viewer, class cards, the voice guide and the dark-mode ADR (ROADMAP "Execution order").

The single-agent session ran the discussion. It worked from the roadmap, the 2026-11-25 audit (`audits/2026-11-25-ui-review/UI-REVIEW.md` UX-09, UX-10, UX-11, UX-13, UX-15; `CODE-AUDIT.md` C-11 to C-15) and the code. Phase 14 has no required UI-SPEC step. The visual rules extend `phases/11-design-system-foundation/11-UI-SPEC.md` and `05-UI-SPEC`: four sizes, weights 400 and 500, semantic tokens. No `apps/backend`, contract, CSRM or shared-package change is planned.

## Decisions

- **P14-01 (navigation below 1024px: the drawer).** Below 1024px the sidebar is replaced by the existing top bar with the Menu drawer. The shell breakpoint moves from 768 to 1024 in the CSS, the two `matchMedia` checks and the menu button's visibility class. The drawer was chosen over an icon rail for three reasons:
  - The drawer already has tested focus handling: the shell is inert while it is open, focus moves to Close, and the page heading gets focus after a navigation.
  - An icon rail would show icons without visible labels, which the audience (Students and Tutors) reads less easily.
  - Only one breakpoint changes, so the 768 tablet layout gains the full content width the audit asked for.

  The page gutters keep their 640/1024 steps.
- **P14-02 (breadcrumbs on every detail route).** `Breadcrumb` becomes general: `trail` (links) and `current` (text with `aria-current="page"`), rendered through `PageHeader`'s `breadcrumb` slot so it sits above the h1 on every detail route. Without a `trail` it keeps its old shape, My Classes › current. Trails:
  | Route | Trail |
  |---|---|
  | `/classes/[classId]` | My Classes › class |
  | `/homework/[homeworkId]` | Homework › homework title |
  | `/submissions/[submissionId]` | Homework › homework title › Your submission (when the read gives the homework), else Homework › Your submission |
  | `/tests/[testId]` | Online tests › test title on the introduction. The open player has none: leaving an attempt goes through its exit control, which saves first. The exam-link player has none either, because its page carries no signed-in links (D-17) |
  | `/tests/[testId]/result`, `/analysis` | Online tests › test title (linked) › Result / Analysis |
  | `/tests/[testId]/preview`, `/insights` | My Classes › Test preview / Test insights (no class in the URL) |
  | `/materials/[id]`, `/recordings/[id]`, `/homework-videos/[id]`, `/announcements/[id]` | My Classes › Class (linked to `/classes/<classId>` from the URL) › item title |
  | `/practice/[subjectId]` | Practice › subject |
  | `/progress/mastery` | Progress › Knowledge point mastery |
  | `/marking/[submissionId]` | Marking › homework title |

  The class crumb reads "Class", because these pages' reads do not return the class name and a second read only for a label is not worth its cost. The top "Return to class", "Back to homework" and "Return to marking" links become the breadcrumb, so there is one back affordance at the top of each page. Marking's crumb stays a full-page `<a>` (C-12) so the unsaved-marking departure guard still runs. The breadcrumb's links are 24px targets.
- **P14-03 (compact PDF toolbar).** One toolbar row:
  - **Controls:** an icon-button group (Previous page and Next page, each with an `aria-label` and a tooltip `title`), a page indicator "1 / 3" with a visually hidden "Page 1 of 3", and a Go to page form whose input keeps its label.
  - **Zoom:** at 640px and wider, Zoom out, Zoom in and Fit width are shown as icon buttons. Below 640px they sit in an overflow menu (shadcn DropdownMenu, already a dependency) labelled "More PDF options".
  - **Open and Download:** these become secondary icon-and-text buttons in the toolbar.
  - **Page text:** it moves into a closed `<details>` disclosure, "Page text", so it no longer repeats the document below it.
  - **One refresh action:** the viewer has one, "Reload material". It re-requests the file, so access is checked again. When a PDF is shown, the material page drops its separate "Refresh material" button. It keeps that button only when the material has no PDF.
- **P14-04 (voice guide and copy pass).** A new `docs/guides/lms-voice-guide.md` is short. Its audience is Students and Tutors: plain words, no system or vendor names (Keycloak, UTC milliseconds, "authorized", "best effort", "selectors"), local times, status as Badges, sentence-case headings without a trailing full stop, and an ellipsis on loading text. The copy pass covers:
  - **Local times:** announcement dates, module dates, the writing submission time, the marking submitted time, the test result time, progress trend dates, the rate-limit "Try again after" time and the exam-link expiry. They render through `LocalTime`, which shows the viewer's zone after hydration and is labelled UTC before it. Date-only filters on Progress stay UTC days, because the server filters by UTC day. Their labels drop "(UTC)", and the one note about them sits in "About this data".
  - **System terms removed:**
    - Profile: "Session name" becomes "Name", and "Identity details are managed by Keycloak." becomes "Your name and email come from your organisation's sign-in."
    - Sign-in: the "authorization service" sentence becomes "Use the account your learning centre gave you."
    - Marking: the "Browser departure warnings are best effort." copy is reworded.
    - Homework: "View writing submission 1" becomes "View your submission".
  - **C-13:** loading labels gain an ellipsis, and the insights h1 loses its full stop.
  - **C-15:** the class-detail failure copy says what to do next.

  "Saved state" was already replaced by Badges in Phase 13 (P13-14). This phase checks that it is gone everywhere.

  **Left as UTC, labelled:** the online-test introduction metadata and the exam-link "Link valid until" row. Both are string rows built by shared schema helpers (`introMetadata`, `examIntroMetadata`) that the server page and the client player both read. Moving them to `LocalTime` changes those helpers' row type, and that is left for a follow-up. The rate-limit "Try again after" time on the shared state panel and on the error page already switches to local time after hydration. The video and announcement refresh retry times now use `LocalTime`.
- **P14-05 (class cards and targets).** A class card has one link: the title (h2 › a). A `::after` pseudo-element stretches its hit area over the card, so the metadata stays outside the link's accessible name and keeps its own colour in forced colours. Inline links inside status and alert regions (the empty marking queue, UX-13) get `min-height: 24px` and `inline-flex` alignment through `.lms-inline-link`'s target rule: every inline link is at least 24px tall. Buttons and form controls stay at 44px (`--lms-field-height`) where they already are; the full-inventory gate checks it.
- **P14-06 (the full-inventory gate).** The gate is a shared helper, `e2e/inventory-gate.ts` (`inventoryGate()`), called by the spec that already owns each route's fixture. Each spec owns the fixture API shaped for its screen (09-02), so a second copy of the fixtures would drift. The covering specs are:
  - `student-accessibility` for every Student route;
  - `tutor-accessibility` for the marking queue and workspace;
  - `tutor-tests` for preview and insights;
  - `public-frame` for sign-in, enrol and the exam link.

  On each route the helper works at 320, 375, 768 and 1440. At each width it asserts:
  - no horizontal page overflow;
  - no axe violations with the WCAG 2.2 AA tags (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`);
  - every visible link, button, summary, tab, menu item and field is at least 24×24px. Links inside running text are exempt, as WCAG 2.5.8 allows;
  - every form field (input, select, textarea) is at least 44px tall.

  Radio and checkbox glyphs are exempt, because their whole labelled row is the 44px target. **Reading:** "44px for controls" in SC4 is read as the form-field contract from 11-UI-SPEC (UIX-06). Buttons follow the theme's control height (44px in EdBright; 36px in BProton at 768px and wider, per 05-UI-SPEC) and must clear the 24px target rule. Both themes come from two runs with `IDAMBOX_LMS_THEME`. `route-inventory.test.ts` fails if a rendered route has no covering spec that calls `inventoryGate()`, so a new page cannot skip the gate.
- **P14-07 (dark mode ADR).** `docs/adr/0012-lms-stays-light-only.md` records the decision. LMS v1.1 stays light-only in both themes (`color-scheme: light`, OS dark ignored without breakage). `prefers-color-scheme` support is left as an optional later phase in the backlog, not scheduled. The reasons:
  - The 05-UI-SPEC contract says light-only.
  - The EdBright theme has no dark palette from its source.
  - Dark mode would double the visual QA matrix (two themes × two schemes × four widths).
  - The audit found no breakage under OS dark.

  The design-tokens package's dark values stay CSRM's.
- **P14-08 (re-run review).** The closing check re-runs the whole-app review on the 2026-11-25 method, written by this session into `14-UI-REVIEW.md`. It is a live pass of both themes at 375, 768 and 1440 plus a code audit, scored on the six pillars. The score is recorded honestly. If the review scores below 21/24 or finds a High issue, the phase records the gap instead of claiming SC5.

## Not in this phase

- A Tutor "Tests" list (UX-09 remediation 4): it is out of scope and would need new authoring IA.
- Real dark-mode support: an optional later phase, per P14-07.
- Class names in the class crumb (P14-02): they would need a second read on each content page.
