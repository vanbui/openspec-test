# IdamBox LMS voice guide

This guide covers the words that Students and Tutors read in `apps/lms`: page titles, labels, statuses, empty and error states, and help text. It applies to both themes. JDL and domain terms stay as they are: Student, Tutor, Writing homework, Online test, Knowledge point, Class and Module.

## Who we're writing for

Students and Tutors at a learning centre, often on a phone. They want to know what to do next, and they shouldn't have to learn how the system works to do it.

## Rules

1. **Use plain words.** Say what the person can do, not how the software does it. Write "Your name and email come from your organisation's sign-in", not "Identity details are managed by Keycloak".
2. **Leave out system names and implementation terms.** Copy never names a product, vendor, protocol or internal mechanism (Keycloak, Strapi, token, API, cache, selector, "best effort", "authorized"). It also avoids raw limits ("the first 25 sets") and machine formats (`2026-11-20 10:00:00.000 UTC`).
3. **Show times in the viewer's local time.** Render dates with `LocalTime` (`src/components/page/local-time.tsx`), which formats `en-AU` medium date plus short time. Write "UTC" only where it changes the meaning, for example a date filter the server applies by UTC day, and explain it once in "About this data".
4. **Show status as a Badge.** Use the shared `Badge` with a text label: Not started, Draft, Submitted, Feedback ready, Open, Closed, Draft marks, Not marked, Published. Status is never shown by colour alone, and there is no "Saved state:" label.
5. **Give each failure a next step.** One sentence says what happened and one action fixes it. For example, "We couldn't load your classes. Please try again." with Retry classes. Don't put a Retry and a Refresh side by side.
6. **Point the reader to the right place.** When a page isn't meant for the reader, tell them where to go ("This page is for Students. Return to your class."). Don't explain why the server refused.
7. **Format text consistently:**
   - Headings and buttons use sentence case, with no trailing full stop.
   - Loading text ends with an ellipsis: "Loading homework…".
   - Durations read "10 min" or "1 h 30 min".
   - Use "you" and "your" for the reader, and contractions where they read naturally ("you're all caught up").
8. **Keep caveats short and in one place.** Notes about data quality go in a single "About this data" disclosure, written in plain words.

## Checks

`apps/lms/src/lib/copy-guard.test.ts` fails if a banned term appears in rendered copy under `apps/lms/src`. The banned terms are Keycloak, "best effort", "authorization service", "Saved state", "Session name" and "first 25". Code comments and identifiers are ignored. Add a term there when this guide bans a new one.
