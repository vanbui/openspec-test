# Phase 14 code review

**Scope:** `git diff 88fa0423..HEAD` under `apps/lms`, plus `docs/guides/lms-voice-guide.md` and `docs/adr/0012-lms-stays-light-only.md`. There are no backend, contract, CSRM or shared-package changes.
**Result:** clean, with the notes below. Seven issues were found and fixed during review and the targeted run (F-1 to F-7).

## Fixed during review

- **F-1: two refresh actions in the PDF failure state.** A failed or cancelled load showed both Retry PDF and Reload material. Reload material now renders only when the document is ready (`pdf-viewer.tsx`), so the viewer never offers more than one refresh action (P14-03).
- **F-2: class card focus ring moved off the link.** The first stretched-link rules put the outline on `::after`, so the focused element had no outline of its own. `accessibility.spec.ts`, the keyboard visible-focus check, caught it. The outline now stays on the title link.
- **F-3: a shadowed name.** In `HomeworkDetailView` the new boolean prop `submission` was shadowed by the `submission` row in the list's `map`. The code was correct, but it was easy to misread. The prop is now `onSubmissionPage`.

- **F-4: a breadcrumb inside an open test attempt.** Leaving through a link would skip the player's save-then-leave flow ("Return to assigned tests"). On a phone the sticky top bar also partly covered the link, and axe reported `target-size` (`student-accessibility`, the player cells). The open player now has no breadcrumb. The test introduction keeps it.
- **F-5: the exam-link player showed a signed-in link.** The public exam page reuses the shared player, so the "Online tests" crumb appeared on a page that must carry no signed-in links (D-17). `exam-link.spec.ts` (`noSignedInLinks`) caught it. F-4 removed the crumb from the shared player, so the exam page has none.

The gate also found an issue before review: the Practice subject and pagination links were bare `<Link>`s, 21px tall. They now use `lms-inline-link`, and the Online tests pagination links get the same fix.

## Security and release rules

- No authorisation path changed. Breadcrumbs and the drawer are navigation only (D-25). Every page still makes its own server-side read, and the breadcrumb trail is built from route parameters already validated by each page's schema (`classId` in `materialQuerySchema` and `announcementDetailQuerySchema`).
- The PDF viewer's "Reload material" re-runs `router.refresh()`, which re-reads the material through Strapi, and re-requests the file through `loadPrivatePdf`. A refusal from either path still calls `refuse()`, which clears the content, as the existing `private-media` refusal scenarios assert. Open and Download still appear only once the file has loaded and the page has text.
- No marking or release code changed. The marking breadcrumb remains a full-page `<a>`, so the unsaved-marking departure guard still runs (C-12; `tutor-marking` departure test).

## Notes (accepted, no change)

- **R-01:** `LocalTime` renders the labelled UTC text on the server and the viewer's local time after hydration (the P13-10 pattern). The date briefly reads "… UTC" before hydration, and it is never unlabelled.
- **R-02:** the class crumb reads "Class", not the class name, because the content reads do not return it (P14-02).
- **R-03:** the online-test introduction rows and the exam-link "Link valid until" row are still labelled UTC strings (14-CONTEXT P14-04, "Left as UTC"). Both sit behind shared schema helpers, so a follow-up should change those helpers' row type.
- **R-04:** the standalone-link target rule uses a selector list inside `:not()` (Selectors Level 4). It is supported by every browser LMS targets. In an older engine the rule is dropped, and links fall back to their inline size.
- **R-05:** the copy guard (`src/lib/copy-guard.test.ts`) scans string literals and JSX text with regular expressions. It is a tripwire for the banned terms, not a parser. It matches "Keycloak" case-sensitively, because the lowercase `'keycloak'` is the sign-in provider id.
- **R-06 → fixed (F-6, F-7).** Two drawer focus problems appeared once the drawer served 768–1023px. **F-6:** the route could render before the drawer's close animation ended. The pathname effect then cleared `pendingNavigation` first, so `onCloseAutoFocus` returned focus to the Menu trigger. A `closedForNavigation` flag now keeps focus off the trigger. **F-7:** a streamed route's h1 may not exist when focus moves. `focusHeading` now focuses `main`, then moves focus to the h1 when it arrives (a 5-second observer), unless the user has moved focus. `navigation-polish` SC1 (768px) and `shell` pass twice in a row in EdBright.
- **R-07 (existing, not from this phase):** `video-playback.spec.ts:29` ("native controls…") is intermittent at its keyboard seek step (`ArrowRight` → `currentTime > 0`). Run on the pre-phase source (88fa0423, EdBright), it failed 2 of 4 (both mobile cases). On this phase's code it failed 2 of 4 and then 1 of 2. The page around the player changed in this phase (the breadcrumb, and the upload date as `LocalTime`), but the `<video>` element and its handlers did not. Owner: a media follow-up.
