---
phase: 16-student-clarity
plan: "13"
requirements: [STU-24, STU-25]
status: complete
---

# 16-13 summary: all announcements with safe authored links

`apps/lms` only, on the existing announcement list and detail operations. No backend, contract, shared package (`packages/math-markdown` is untouched), dependency or token change.

## What changed

- **`/announcements` (new, `announcements-view.tsx`).** Admission first: an ineligible reader, a malformed query, or a class filter outside the complete enrolled classes is the uniform 404, revealing no label or count. The class filter (a GET form with "All your classes", shown when there is more than one class) and every row's class come only from the complete classes read. All your classes merges each class's complete announcement inventory (a notice shared by two classes keeps its first admitted class), orders by window start, then title and id, and pages locally; a class filter uses the server's own pagination. Rows are a WorkList with title, verified class and "Read announcement: {title}"; Previous page / Next page keep the filter. C9 and C12 empties; a failed read shows "We couldn't load announcements. Please try again." with Retry announcements and no stale rows. No dates, audience, diagnostics, refresh control or unread claim.
- **Body links (`announcement-body.ts`, new and pure; `AnnouncementBody`).** The plain body becomes text and link segments rendered as React elements: bare `http(s)` URLs and `[label](https://…)` links become same-tab links with their label; `mailto:`, `javascript:`, `data:`, protocol-relative, relative and credentialed URLs stay readable text; trailing punctuation stays outside a link; very long URLs (over 2,048 characters) stay text; line breaks are kept. No `dangerouslySetInnerHTML`, no preview fetch.
- **Detail.** Breadcrumb Announcements › verified class (from the admitted class context, never a URL label). Audience, From/Until and the successful Refresh announcement control are gone; the error recovery and the refusal masking (`AnnouncementContent`) are unchanged. The full body stays open at every width; an empty body reads "This announcement has no message." with View announcements.
- **Class section.** Rows lose their window dates and gain "View all announcements" through the verified class filter.
- **Navigation and returns.** `/announcements` marks My Classes current; `returnTo` admits `/announcements` with only a class id and a page.

## Deviations

- **No `phase16-announcement-fixtures.ts`.** The shared stand-in gained a `links` body scenario.
- **`announcement-refresh.tsx` is unchanged.** It remains the error-recovery control; only the successful-state use was removed.
- **Image failure copy is unchanged.** `PrivateImage` is the shared private-media component; changing its wording to C26 belongs with its other consumers. Its failure stays local to the image.
- **Out-of-range pages and a class revoked mid-list** are decided inside the list's Suspense boundary, so they render the uniform boundary without a document 404 status; the class filter itself is decided before streaming.

## Validation

See `16-WEB-EVIDENCE.md`, section "Plans 16-10, 16-12 and 16-13".
