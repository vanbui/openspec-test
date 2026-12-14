---
phase: 15-fix-what-is-there-gap-closure
plan: P2-02
requirements: [STU-10]
status: complete
---

# 15-P2-02 summary: writing autosave and the leave guard

## What changed

- **Autosave** (`features/writing/writing-editor.tsx`). A draft saves 1 second after typing stops, and at least every 5 seconds while typing continues. One request runs at a time: edits made during a save are queued and saved as soon as it settles. The status shows "Unsaved changes", "Saving…", "Saved" or "We couldn't save your writing. Try again.", and "Saved" appears only when the server acknowledged the exact current text. An older acknowledgement never clears newer edits. Opening an empty homework creates nothing; an edit back to empty on an existing draft is saved. After a failure, a recovery choice or a refused, expired or replaced session, automatic saving stops until the Student retries ("Retry save"). Unmounting cancels the timers. Submitting still saves the latest text, then submits once, serialised behind any running save.
- **Leaving asks first.** While anything is unsaved or still saving, the editor holds:
  - links (sidebar, drawer, brand, breadcrumbs, editor and external links), through a capture-phase click guard (`features/writing/departure.ts` decides which links leave);
  - forms outside the editor, which includes sign-out, held before the action runs;
  - router pushes and browser Back/Forward, through the Navigation API `navigate` event;
  - reload and close, through `beforeunload` with the browser's own wording.
  The dialog "Leave your writing?" / "Your latest changes are not saved yet." offers Keep writing (default focus), Save and leave, and Leave without saving. Save and leave waits for every running or queued save and leaves only when the newest revision is acknowledged; a failure keeps the Student and the text on the page. Clean or submitted writing leaves freely.
- **Copy.** "Your writing saves by itself as you type." replaces the old save-before-leaving warning. The word count stays; the character count appears only from 90,000 characters. The submitted state says "Your Tutor is checking your writing." The submit dialog says "We will save and send your writing. You can't change it after this."

## Deviations

- The plan proposed a shell-level departure coordinator and a `popstate` fallback. The guard lives in the editor instead, on the marking workspace's pattern (click capture, Navigation API, `beforeunload`), plus a form-submit guard for sign-out. **Limitation:** in a browser without the Navigation API, an in-app Back or Forward is not held. Cross-document exits there still get the native prompt. Every browser in the supported set has the API; the E2E proves Back in Chromium.
- An expired session with a reload target still clears the text and reloads (fail closed for identity), now marked as an authorised departure.

## Validation (targeted)

| Check | Result |
|---|---|
| LMS typecheck | Clean |
| `vitest run src/features/writing` | `writing-editor.test.tsx` 16/16 (autosave timing at 999/1000 ms, 5 s while typing, queued newer edit, stale acknowledgement, empty open versus edit-to-empty, failure stops autosave until retry, unmount, link hold, Keep writing focus, Save and leave failure and success, sign-out form hold); `departure.test.ts` 11/11 |
| E2E, EdBright, desktop and mobile: `writing.spec.ts`, `writing-submit.spec.ts`, `student-journey.spec.ts` | First run 72 passed, 8 failed: stale copy, autosave timing in two older tests, and three test-setup faults in the new departure tests. Fixed. Rerun of `writing` + `writing-submit`: 72 passed and the 2 Back cases failed on test mechanics (`page.goBack` waits for a navigation that is held); with `history.back()` the Back cases passed 2/2 |

New E2E journeys: autosave without a click; link departure with Keep writing, then Save and leave, checking the server's stored text; browser Back held, then Leave without saving.

**Not run here:** BProton (Part 2 union at the end); axe at all four widths on the editor and dialog (Part 2 union); backend, CSRM, real-backend and performance suites (not reached).
