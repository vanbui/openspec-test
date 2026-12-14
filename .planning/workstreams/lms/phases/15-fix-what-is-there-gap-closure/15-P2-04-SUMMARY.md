---
phase: 15-fix-what-is-there-gap-closure
plan: P2-04
requirements: [QA-06, STU-16]
status: complete
---

# 15-P2-04 summary: refusals answer 404, recordings say why, one link per row, product icon

## What changed

- **Refused pages answer 404 (QA-06, LUAT-002).**
  - The inherited `(protected)/loading.tsx` and `(protected)/tests/loading.tsx` are deleted. A route-level loading boundary commits a 200 before the page can refuse.
  - Every record page decides admission in its blocking path and calls `notFound()` for refused or missing, before anything streams: class, homework, submission, material, announcement, recording, homework video, test introduction, result and analysis, Tutor preview and insights, and the marking workspace. So do role-gated pages: `/marking` without the Marking capability, and `/profile`.
  - A new `(protected)/not-found.tsx` renders, inside the app shell, "Page unavailable" / "This page isn't available." with "Return to your dashboard". The class not-found uses the same words with "View my classes". Neither names the record, owner, class or reason.
  - An ended session keeps sign-in recovery and an outage keeps Retry; neither becomes a 404. `createSubmissionService().read()` gives the submission page a typed outcome (available, not-found, expired, unavailable) in place of `load()`'s catch-all `undefined`.
  - Insights pre-checks the score read on the server so a test outside the Tutor's classes is a 404 (the view still loads its sections).
  - Section-level Suspense inside an admitted page stays.
- **Recordings (STU-16, LUAT-037).** For a member, a 503 or a provider or network failure reads "We couldn't play this recording. Try again later." (or "homework video"), with Retry playback. An admitted video with no playable source reads "This recording isn't ready yet." with "Check recording". A malformed response reads "We couldn't load this video. Try again.". A real refusal, including one found on refresh, erases the player and shows the uniform message. None of these reads as a permission refusal to a member.
- **One link per queue row (LUAT-054).** Each row already exposes one link at any width: the desktop table and the phone list are CSS-hidden at each other's widths, so the finding counted a hidden copy. A tutor-marking E2E now asserts one visible link per row destination.
- **Product icon (LUAT-057).** `public/favicon.ico` is a one-image ICO wrapping the existing IdamBox icon (`lib/theme/bproton-icon.png`, 768×768 PNG). Both themes' metadata point at `/favicon.ico` (`image/x-icon`). No new artwork or dependency.

## Deviations and limits

- **Navigation feel (J6).** Without the inherited loading boundaries, a client navigation keeps the current page on screen until the next page's admission read returns, instead of showing a skeleton. Section skeletons inside admitted pages remain. Not measured against a real backend in this session.
- **Not converted, recorded.** Some refusals inside admitted pages stay 200 by design: the Tutor "opens for Students" guidance on Student-only material and announcement URLs (P10-01, accepted by the operator), and refused optional sections (counts, queues, practice). The list pages (classes, homework, tests, progress, practice) show the reader's own records and have no record to refuse.
- The plan's per-route proof with JavaScript disabled and prefetch payload inspection was narrowed to: direct document status, an HTML `Accept` request, and the absence of the other class's name and content in the HTML.

## Validation (targeted)

| Check | Result |
|---|---|
| LMS typecheck, lint (guard) | Clean |
| `vitest related` on the changed media, submission, test views, shell and layout | 99 passed after updating the video viewer's refusal copy (9/9) |
| New `e2e/refusal-status.spec.ts`: 13 refused or missing routes are 404 with the uniform message and no class-B content; an HTML `Accept` request gets 404; admitted controls are 200; the icon is a valid ICO with an embedded PNG and is linked | 8/8 (4 tests × desktop and mobile) |
| E2E union, EdBright desktop and mobile (refusal-status, writing-release, tutor-marking, video-playback, private-media, content-recovery, announcements, states, student-accessibility, student-journey, writing, writing-submit, online-test-result, tutor-tests, navigation-polish, role-correct-journeys, scope-isolation) | First run: 574 passed, 76 failed, 34 skipped. The failures were specs expecting per-page refusal headings ("Material unavailable", "Result unavailable", …) on pages that now 404, and two homework-detail skeleton checks that no longer apply. Updated so that refusals expect the 404 page and outages, expiry and role guidance keep their own headings. Reruns: 428 passed, 34 failed (over-broad edits, corrected) → 320 passed, 2 failed (revoked announcement) → 14/14. Remaining: `video-playback.spec.ts:29` keyboard seek (pre-existing since Phase 11); `states.spec.ts:188` failed in the long runs and passed 3/3 alone (single-use refresh-token race noted in the spec) |
