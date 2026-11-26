# LMS whole-application UI/UX review

**Workstream:** `lms` · **Date:** 2026-11-25 · **Build audited:** branch `lms` at `ce9b46d8`, BProton theme (`IDAMBOX_LMS_THEME=bproton`), dev server and Strapi with the seeded v1.0 UAT scenario.
**Scope:** every route in `apps/lms/src/app`, not just the most recent phase. Audited against the 05/06/07 UI-SPECs, `docs/design/csrm-design-direction.md` and the earlier 05 and 09 UI-REVIEWs.
**Method:**
1. A live browser pass (Playwright plus axe-core with the WCAG 2.2 AA tags). It signed in as Student One, Tutor One and Tutor Analyst through the development identity chooser and crawled every reachable page. Each page was captured at desktop 1440×900, tablet 768×1024 and mobile 375×812, followed by keyboard, forced-colours, OS-dark, reduced-motion, 320px reflow and form-validation checks.
2. A code-level six-pillar audit (`CODE-AUDIT.md`, finding IDs `C-xx`).

No application source was changed.

**Evidence:** `screenshots/` holds 126 PNGs, named `{actor}__{route}__{viewport}.png`. `crawl-results.json`, `recap-results.json` and `extra-results.json` hold the raw measurements (headings, overflow, axe violations, tab order, field state).

> Not covered: Student Two, the isolated fixtures (`no-enrolment`, `tutor-student`), a real exam token, the exam player and the result/analysis pages, the practice session, writing submission (the seed submission is already submitted), the AI-suggestion round-trip and a live video. The EdBright theme was not rendered. These pages were covered by the code audit only. Retest them in the deferred UAT run.

## Scores

| Pillar | Score | One-line reason |
|---|---|---|
| Copywriting | 2/4 | The domain copy is clear, but implementation details leak to Students and Tutors (UTC milliseconds, "first 25 authorized question sets", "Keycloak", "best effort"), and some empty states go to the wrong audience. |
| Visuals | 3/4 | A strong, consistent shell. Marking breaks the serif title system, and lists and detail pages are flat label/value stacks with little hierarchy. |
| Color | 3/4 | Fully semantic tokens and AA contrast, and status is never shown by colour alone. Forced colours works. Native controls fall back to UA colours. |
| Typography | 2/4 | Weight 600 and Tailwind sizes break the four-size, two-weight contract. Marking h1s render in sans 24px/600 while every other h1 is the 28px serif. |
| Spacing | 3/4 | A consistent 4/8 rhythm and page gutters. Some links sit flush against alerts and labels, and control heights vary. |
| Experience design | 2/4 | Guards, retries and focus handling are thorough. Tutors hit wrong-audience dead ends, error pages outside the shell are unbranded or bare, dashboards show no work to do, and marking on mobile is a 2,600px scroll. |
| **Overall** | **15/24** | The code-only audit scored 17/24. The live pass lowered Copywriting and Experience design. |

### Extra dimensions at a glance

| Dimension | Verdict | Findings |
|---|---|---|
| Shared components and layouts | ⚠ Partial | UX-03, UX-04, UX-08 |
| Design tokens and shadcn/ui | ⚠ Tokens good, primitives missing | UX-03, UX-04, UX-14 |
| Navigation and IA | ✗ Tutor dead ends, weak wayfinding | UX-01, UX-09 |
| Forms, tables, dialogs, dashboards | ⚠ | UX-04, UX-05, UX-06, UX-07, UX-11 |
| Responsive | ✓ No overflow at 320/375/768/1440 on all 34 pages. ⚠ Usability problems | UX-05, UX-09, UX-11 |
| Accessibility and keyboard | ✓ Mostly strong (see below) | UX-13 |
| Light and dark | n/a by contract (05-UI-SPEC:50, "no runtime picker or dark mode") | UX-15 (decision record) |
| Loading, error, empty, success | ⚠ Inconsistent | UX-02, UX-08 |

### What is working (keep these)

- **Shell:** a skip link that works, `main#main-content`, the sticky dark sidebar on desktop and tablet, and a mobile drawer that takes focus and returns it on Escape. Exactly one `aria-current` nav entry per page. The 2px focus ring stays visible on both the dark sidebar and light content (keyboard captures `keyboard__*`).
- **axe-core:** 0 violations on 33 of 34 page/actor combinations. The one exception is UX-13.
- **Reflow:** no horizontal overflow at 320px (WCAG 1.4.10) on any page tested.
- **Forms:** the enrolment form has labels, required markers, `aria-invalid`, inline messages and focus on the first invalid field (`public__enrol-empty-submit__desktop.png`).
- **Themes:** OS dark preference is correctly ignored (`color-scheme: light`; `os-dark__*`). Forced-colours mode keeps the structure and focus (`forced-colors__*`). Reduced motion is honoured.
- **Destructive actions:** leave, publish and reset all go through AlertDialog with focus return.

## Findings (consolidated, app-wide)

Severity: **High** = a broken or misleading journey, or a contract breach visible on many pages. **Medium** = degraded usability or consistency. **Low** = polish or tooling.

| ID | Title | Severity | Pillar / dimension | Code-audit refs |
|---|---|---|---|---|
| UX-01 | Tutors reach Student-only dead ends from their own class page | High | Navigation/IA, Experience | none (live only) |
| UX-02 | Error and invalid-link pages are bare, unbranded or unrecoverable | High | States, Experience | C-04, C-05 |
| UX-03 | Typography contract drift and no shared PageHeader | High | Typography, Consistency | C-01, C-02, C-08 |
| UX-04 | No shared form primitives; native and hand-rolled controls diverge | High | shadcn/Forms, A11y | C-03, C-07, C-14 |
| UX-05 | Marking workspace layout and action hierarchy | High | Forms, Responsive, Experience | C-09, C-12 |
| UX-06 | Dashboards and Progress don't surface work or insight | Medium | Dashboards, IA | none |
| UX-07 | Lists and cards lack status, due dates and hierarchy; tables hand-rolled | Medium | Visuals, Tables | C-06 |
| UX-08 | Empty, error and loading states don't use one pattern | Medium | States, Consistency | C-10, C-13 |
| UX-09 | Wayfinding: breadcrumbs, back links, tablet navigation | Medium | Navigation, Responsive | C-11, C-12 |
| UX-10 | Copy exposes implementation detail | Medium | Copywriting | C-13, C-15 |
| UX-11 | PDF viewer controls are heavy on mobile and duplicated | Medium | Responsive, Consistency | C-07 |
| UX-12 | Public pages (sign-in, enrol, exam, 404) use three different frames | Medium | Consistency, Visuals | C-05 |
| UX-13 | Accessibility residuals: target size, verbose card links | Medium | A11y | C-07, C-14 |
| UX-14 | Design-system guard misses typography and px drift | Low | Tokens/tooling | C-16 |
| UX-15 | Dark mode is unsupported by contract; record the decision | Low | Light/dark | none |

### UX-01: Tutors reach Student-only dead ends from their own class page (High)

**What happens.** A Tutor's class page lists every module item, but several of them only work for Students:
- **Homework.** Opening "UAT narrative: a small challenge" from the module shows the h1 "Homework" and the message "You are not enrolled in a class yet. Your learning work will appear after enrolment", with a link to View profile. The Tutor teaches this class.
- **Materials.** Opening "UAT reading guide" from the module shows "Material unavailable / This material is not available to you" and a **Retry material** button that can never succeed. Tutors also get no Announcements or Materials sections on the class page, which Students do get.
- **Profile.** The Tutor's Profile has a "Learner details / No learner details" panel that tells them to contact their learning centre.

**Pages:** `/classes/[id]` (Tutor), `/homework/[id]` (Tutor), `/materials/[id]` (Tutor), `/profile` (Tutor and Tutor Analyst).
**Evidence:** `tutor-one__homework-id__desktop.png`, `tutor-one__materials-id-q__{desktop,tablet,mobile}.png`, `tutor-one__profile__desktop.png`, `tutor-one__classes-id__desktop.png`.
**Source:** `features/classes/class-detail-view.tsx` (renders the module item links without checking the role); `app/(protected)/homework/[homeworkId]/page.tsx` and `features/writing/writing-view.tsx` (the no-enrolment branch); `features/media/material-service.ts:17,39` (`studentCapabilityEligible` gate); `features/profile/profile-view.tsx`.
**Remediation.**
1. Make the module item list role-aware. Each item type resolves to a destination the viewer can open: for Tutors, homework goes to the marking queue filtered to that homework, a test goes to preview/insights, and a material goes to a Tutor-readable view, or the item is shown as non-link text with a label.
2. Never show the "not enrolled" empty state to a viewer who has a tutor membership. Show "This page is for Students. Open marking for this homework" instead.
3. Replace "Learner details" for non-Students with a role summary: Tutor, the classes taught, and the identity provider.
4. Raise a contract gap if Tutors need `GET /materials/{id}` (authorisation stays server-side; this is not a UI-only fix).

### UX-02: Error and invalid-link pages are bare, unbranded or unrecoverable (High)

**What happens.**
- **Unknown URL.** Any unknown URL renders Next's default "404 | This page could not be found." It has white UA styling, no brand, no `main` landmark and no way back (`public__does-not-exist__*.png`).
- **Invalid exam link.** `/exam/[token]` with a bad token renders a single serif heading, "This link is not valid or has expired", on an empty page. There is no explanation, no brand, no contact or next step, and the gutter differs from every other page (`public__exam-not-a-real-token__*.png`).
- **Material without context.** `/materials/[id]` opened without `classId`, for example from a shared or bookmarked URL, says "This material is not available to you" and offers **Retry material**. A retry cannot fix a missing query parameter (`student-one__materials-id__desktop.png`). `/announcements/[id]` does the same.
- **Missing boundaries.** There is no `global-error.tsx`, no root `not-found.tsx`, and no error or loading boundary for `/exam`, `/sign-in` or `/enrol` (C-04).

**Source:** `app/` (missing `not-found.tsx` and `global-error.tsx`), `app/exam/[token]/page.tsx:19`, `app/(protected)/materials/[materialId]/page.tsx`, `app/(protected)/announcements/[announcementId]/page.tsx`.
**Remediation.**
- Add a branded root not-found and global-error, built on the sign-in card frame (UX-12).
- Give the exam invalid, expired, used and closed states a body line, the centre contact line and a "Go to sign in" action.
- When required context is missing, show "Open this from your class" with a link to `/classes`, and offer Retry only for transient errors (`unavailable`, `rate-limited`).

### UX-03: Typography contract drift and no shared PageHeader (High)

**What happens.** In the BProton theme, the Marking h1 is sans 24px/600 ("Marking", "UAT narrative: a small challenge"). Every other h1 uses the 28px condensed serif (compare `tutor-one__marking__desktop.png` with `tutor-one__classes__desktop.png`). About 30 uses of weight 600 and 19 Tailwind `text-2xl`/`text-xl`/`text-sm` sizes break the four-size, two-weight contract (05-UI-SPEC:195). Definition-list labels are bold on Online tests but regular on class cards (`student-one__tests__desktop.png` against `student-one__classes__desktop.png`). `globals.css` adds a fifth size, 12px (C-08).
**Pages:** `/marking`, `/marking/[id]`, `/tests/*`, `/practice/*`, `/progress/*`, writing feedback, sign-in and enrol notes.
**Source:** the files listed under C-01, C-02 and C-08 in `CODE-AUDIT.md`; `app/globals.css`.
**Remediation.**
1. Create one `PageHeader` component (eyebrow or breadcrumb, h1 in `.lms-page-title`, a lead line, an actions slot) and use it on every route.
2. Create a `DescriptionList` (`dl`) component with one label style (`lms-metadata`, weight 400, muted) and one value style.
3. Replace `font-semibold` with `font-medium`, and replace Tailwind sizes with the `lms-*` aliases.

### UX-04: No shared form primitives; native and hand-rolled controls diverge (High)

**What happens.** Progress filters use UA-styled `<select>` and date inputs that show "dd/mm/yyyy" placeholders, and the "Filter own progress" label is jammed under the mastery link (`student-one__progress__desktop.png`). Marking rubric tiers are 13px native radios inside bordered boxes. The feedback and correction textareas have a UA resize handle and no padding (`tutor-one__marking-id__desktop.png`). The PDF page input is about 38px tall (`student-one__materials-id-q__mobile.png`). Only enrolment has a consistent 44px control style. `src/components/ui` has no Input, Label, Textarea, Select, RadioGroup, Checkbox, Field or Form message (C-03). `aria-invalid`/`aria-describedby` are missing on the marking class select, the practice fieldset and the test-player input (C-14).
**Source:** `progress-filters.tsx:15-18`, `marking-workspace.tsx:329-330,367`, `pdf-viewer.tsx:108`, `practice-session.tsx:51`, `marking-queue.tsx:103`, `globals.css .lms-enrol-input`.
**Remediation.**
1. Add the shadcn Input, Textarea, Label, Select (or a styled native select), RadioGroup and Checkbox, plus a `Field` wrapper that handles label, hint, error, `aria-describedby` and `aria-invalid`. Size them to `--lms-control-height` (44px).
2. Migrate every form: enrolment, progress filters, writing editor, marking, practice, test player and the PDF page input.
3. Make rubric tiers selectable cards: a RadioGroup with the whole tile as the target.

### UX-05: Marking workspace layout and action hierarchy (High)

**What happens.**
- **Desktop.** Two equal columns. The essay card stretches to match the form column, leaving about 1,200px of empty card. The essay scrolls away while the Tutor fills in the rubric.
- **Action placement.** **Save marking** sits inside the right card, while **Review and publish** and **Reset marking** sit outside, under both columns. Publish is a grey disabled pill, and the reason it is disabled ("Choose one tier for each criterion…") is 100px away.
- **AI suggestions** sit below everything, detached from the feedback field they feed.
- **Status copy.** A paragraph of status text ("No marking saved yet. Unsaved marking is kept only on this page… Browser departure warnings are best effort.") comes before the content.
- **Mobile.** The page is 2,578px of single column. Both textareas are about 250px tall, there is no sticky action bar, and Return to marking is at the very bottom (`tutor-one__marking-id__mobile.png`).

**Source:** `features/marking/marking-workspace.tsx` (425 lines, 22 lines over 220 characters, C-09), `app/(protected)/marking/[submissionId]/page.tsx`.
**Remediation.**
1. On desktop, make the essay column sticky with its own scroll, and keep the form column scrollable.
2. Add one sticky action bar (Save, Review and publish, Reset; Publish shows its blocking reason inline and stays focusable with `aria-disabled`).
3. Show AI suggestions as an inline panel next to Feedback.
4. Reduce the status block to one status line with an icon, and move the "unsaved changes" warning into the action bar.
5. On mobile, use Essay / Marking / AI tabs or a segmented control, auto-growing textareas with a smaller minimum height, and the sticky bar.
6. Format the file and split it into subcomponents first, so the work stays reviewable.

### UX-06: Dashboards and Progress don't surface work or insight (Medium)

**What happens.**
- **Student dashboard.** "Welcome back" plus class cards, which repeats My Classes. Nothing shows homework due, open tests, feedback newly published or new announcements (`student-one__dashboard__*.png`).
- **Tutor dashboard.** The same layout. It does not show the "1 awaiting publish" count that the Marking page knows (`tutor-one__dashboard__desktop.png`).
- **Marking stat tiles** (Submitted, Awaiting publish, Published) cannot be clicked to filter. The class context is plain grey text with no visible way to switch class.
- **Progress.** The "Score trend" is a table, not a chart. Empty tables render their headers with no rows. "Subject: Subject name unavailable; level: Level name unavailable" is shown as data.

**Source:** `features/dashboard/dashboard-view.tsx`, `dashboard-service.ts`, `features/progress/progress-view.tsx`, `progress-charts.tsx`, `progress-results.tsx`, `app/(protected)/marking/page.tsx`.
**Remediation.**
1. Student dashboard: a "Next up" list (homework due, open tests, newly published feedback, unread announcements, each with a due date and status) above the classes.
2. Tutor dashboard: a "To mark" tile linking to `/marking`, plus per-class counts.
3. Make the marking tiles filter links, and give the class context a proper label and switcher.
4. Progress: show an accessible line or bar chart backed by the existing table as its text alternative, use one empty state instead of empty tables, and hide fields that are unavailable.

If any of these need new data, keep it within existing endpoints or record a contract gap.

### UX-07: Lists and cards lack status, due dates and hierarchy; tables hand-rolled (Medium)

**What happens.**
- **Homework list.** Shows a title and "Open homework" only: no class, due date or status such as Not started, Submitted or Feedback ready (`student-one__homework__tablet.png`).
- **Online tests.** Each card shows six label/value pairs, four of them "Not provided". Duration is shown raw as "600 seconds". There is no attempt status or score.
- **Class cards and class detail.** Show "Schedule: Not provided", "Start date: Not provided" and so on. Module items are bare links with no type icon or status, so a test, a PDF and a writing task all look the same (`student-one__classes-id__desktop.png`).
- **Tables.** Each one is built by hand (C-06).

**Remediation.**
1. Define list-item patterns with title, type icon, class, due date, a status Badge and one primary action.
2. Hide empty fields instead of printing "Not provided" (keep one "Schedule to be confirmed" where it matters).
3. Format durations ("10 min").
4. Add shadcn Table and Badge, plus a shared `ScrollableTable` region.

### UX-08: Empty, error and loading states don't use one pattern (Medium)

**What happens.** At least four renderings exist for the same kind of state:
- **StatePanel card:** Homework for a Tutor, Material unavailable.
- **Bare h2 plus link:** Practice, "Practice is not available yet." with a trailing full stop and a "Choose another subject" link when there are no subjects (`student-one__practice__desktop.png`).
- **Bare `p role=alert`:** Announcement unavailable.
- **Text links plus a duplicate button:** the empty marking queue shows "Refresh marking queue" and "View my classes" as unstyled 20px text links, then a second "Refresh marking queue" button (`tutor-analyst__marking__desktop.png`). axe flags `target-size` here.

On "Material unavailable", the Retry button stretches to the full alert width, and "View my classes" touches the alert border. Loading strings mix a trailing ellipsis with none (C-13). Several detail routes stream a bare `<p role="status">Loading material…</p>` instead of the skeleton.
**Source:** `features/shell/state-panel.tsx`, `features/practice/practice-view.tsx:9`, `features/progress/progress-view.tsx:8`, `announcements/[announcementId]/page.tsx:13`, `features/tests/test-view.tsx:10`, `insights-view.tsx:68`, `video-viewer.tsx:51`, `app/(protected)/marking/page.tsx:15,31`, `features/marking/marking-queue.tsx`.
**Remediation.** Make StatePanel the only state component, with variants `empty | error | refused | expired | rate-limited | loading`, an icon, a title, a body, one primary action and an optional secondary link. Use a content-shaped Skeleton for every Suspense fallback. Add an "Unavailable section" variant for blocks inside a page. Normalise the copy rules: no full stop in titles, ellipsis on loading strings.

### UX-09: Wayfinding: breadcrumbs, back links, tablet navigation (Medium)

**What happens.**
- **Breadcrumbs** appear only on class detail. Other detail pages use "Back to homework" or "Return to class" at the top, while marking puts "Return to marking" at the very bottom of a 2,000px page (a raw `<a>`, C-12).
- **Online tests** has its own nav entry, but class-scoped tests are also reached through My Classes. The nav active state switches between them depending on the URL (`isCurrentRoute`).
- **Tablet.** At 768px the full 256px dark sidebar stays open and takes a third of the width (`*__tablet.png`).
- **Tutors** have no route to Online tests, preview or insights except through a class page.

**Remediation.**
1. Put breadcrumbs (or one consistent top back-link) in `PageHeader` on every detail route.
2. Collapse the sidebar to an icon rail or the drawer below 1024px.
3. Document the IA: which entries are hubs (My Classes) and which are cross-class lists (Homework, Online tests).
4. Consider a Tutor "Tests" list as a follow-up only if it is in scope.

### UX-10: Copy exposes implementation detail (Medium)

**Examples:**
- **Progress:** "Dates include the whole UTC day: from 00:00:00.000 through 23:59:59.999, inclusive."; "come from the first 25 authorized question sets… Selectors without metadata are unavailable."; "Names are not supplied with this evidence. Rows follow the returned order".
- **Marking:** "Browser departure warnings are best effort."; "Saved state: Not provided".
- **Profile:** "Session name"; "Identity details are managed by Keycloak."
- **Homework detail:** "View writing submission 1".
- **Sign-in:** "Access is granted by your organisation's authorization service, never by navigation alone." This is a security principle, not user copy.

C-13 and C-15 (punctuation, class-detail failure copy) are still open.

**Remediation.**
1. Run a copy pass against a short voice guide: Students are the audience, plain words, no system names, times in the viewer's local timezone with "(UTC)" only where it matters.
2. Move the caveats into a single "About this data" disclosure.
3. Turn "Saved state" into a status Badge (Draft saved, Not started, Published).

### UX-11: PDF viewer controls are heavy on mobile and duplicated (Medium)

**What happens.** At 375px the viewer shows seven full-size pill buttons across three rows: Previous, Next, a page input, Go to page, Zoom out, Zoom in, Fit width. These come before the document, which renders at an unreadable fit-width scale. Below it, "Page text" repeats the whole document. There are two near-identical recovery buttons ("Reload PDF" and "Refresh material") and two links ("Open PDF (opens in a new tab)", "Download PDF") (`student-one__materials-id-q__mobile.png`).
**Source:** `features/media/pdf-viewer.tsx`, `material-refresh.tsx`.
**Remediation.**
1. Use a compact toolbar: an icon-button group with tooltips and labels, and a page indicator in the form "1 / 3".
2. Move zoom into an overflow menu on small screens.
3. Collapse "Page text" into a disclosure.
4. Merge the two refresh actions.
5. Make Open and Download secondary buttons in the toolbar.

### UX-12: Public pages (sign-in, enrol, exam, 404) use three different frames (Medium)

**What happens.**
- **Sign-in:** a centred card with no header, and the logo plus product eyebrow inside the card.
- **Enrol:** a white header bar with the BProton logo but no "IdamBox LMS", above a card.
- **Exam:** no frame at all, with a one-off `max-w-5xl p-4` container.
- **404:** the Next default.

None of these pages has the skip link that protected pages have.

**Source:** `app/sign-in/page.tsx`, `app/(public)/layout.tsx`, `app/exam/[token]/page.tsx`.
**Remediation.** One `PublicFrame` layout (lockup with the product name, a card width option for the exam player, the footer note) used by sign-in, enrol, exam, not-found and global-error.

### UX-13: Accessibility residuals (Medium)

**Findings:**
- **Target size.** axe `target-size` (serious) on the empty marking queue: the inline links inside `div[role=status]` render at about 20px (`tutor-analyst__marking__desktop.png`).
- **Verbose card links.** Class cards wrap all their metadata inside the link, so the accessible name is "LMS Development Class A Subject / level English Grade 3 Period…". Keyboard tab order confirms it. In forced-colours mode every metadata line turns link-blue (`forced-colors__classes__desktop.png`, `extra-results.json → tabOrderDesktop`).
- **Controls without a minimum height** (C-07), and missing `aria-describedby` (C-14).

**Checked and passed:** focus visible on all interactive elements, logical tab order, drawer focus management, 320px reflow, no unlabelled controls found, colour contrast (axe).
**Remediation.**
1. Fix the hit areas through UX-04 and UX-08.
2. Make class cards use a single title link, with a stretched pseudo-element for the click area and the metadata outside the accessible name.
3. Add a Playwright and axe gate across the route inventory at all three viewports. It can reuse `e2e/route-inventory.ts`.

### UX-14: Design-system guard misses typography and px drift (Low)

`scripts/lms/check-semantic-styles.mjs` (via `packages/eslint-config/semantic-styles.mjs`) catches colour literals only. It does not catch `font-semibold`/`font-bold`, Tailwind sizes outside the alias set, arbitrary `[..px]` values, or px font sizes in `globals.css` (C-16). **Remediation:** extend the rule with an allowlist for weights and sizes and a check on px values in CSS, so UX-03 cannot regress.

### UX-15: Dark mode is unsupported by contract; record the decision (Low)

Both themes are compiled light-only (`color-scheme: light`), and the OS dark preference is ignored without visual breakage (`os-dark__dashboard__desktop.png`). This matches 05-UI-SPEC:50, so it is **not a defect**. Because the design-tokens package already defines dark values for CSRM, the next milestone should decide explicitly between keeping the light-only theme (record an ADR) and adding `prefers-color-scheme` support as a separate, later phase. The backlog lists it as optional.

## Prior review status

From 09-UI-REVIEW, two items are still open: the class-detail failure copy and the sign-in status styling. Both are folded into UX-08 and UX-10. All 05 items remain fixed.

## Files in this audit

- `UI-REVIEW.md`: this report
- `CODE-AUDIT.md`: the code-level six-pillar audit (C-01…C-16)
- `LMS-UI-IMPROVEMENT-BACKLOG.md`: the prioritised backlog and milestone brief for `/gsd-new-milestone --ws lms`
- `screenshots/`: 126 captures
- `crawl-results.json`, `recap-results.json`, `extra-results.json`: raw measurements
