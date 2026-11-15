---
phase: 06-student-journeys
plan: "07"
workstream: lms
status: runtime-verification-pending
requirements: ["STU-09"]
---

# 06-07 — Class-targeted announcements and bounded private images

Implemented only 06-07. Changes remain uncommitted. ROADMAP.md, STATE.md and REQUIREMENTS.md are unchanged; no later plan or phase completion was executed. STU-09 remains pending review and runtime verification.

## Behaviour

- Class detail provides contextual announcements, bounded to 25 records per page, using the supported classId filter. Detail requires a validated announcement identifier and classId. There is no global announcement feed or read/unread persistence. Existing Tutor/Student class-union access remains intact; announcement admission additionally requires confirmed Student membership and the existing announcement capability and operation.
- Strict colocated schemas reject unknown response fields, invalid identifiers, repeated/unsupported filters, unknown audience values, malformed attachments, duplicate records and inconsistent pagination. Unknown or stale pages refuse safely instead of claiming an empty list. Missing pagination never implies a total or another page. Server order and supplied dates remain unchanged; absent dates are omitted. Existing class/module schemas already validate identifiers; the service now retains module and parent identifiers in contextual models.
- Server Components render the announcement layout, metadata and body. Content is escaped plain text, including markup, Markdown and URL-looking text; it creates no executable content links. No content HTML sink or automatic external image loading is introduced. The shell registry recognizes announcement details under My Classes, and the return allow-list permits only a bounded contextual detail URL.
- Successful zero-record responses use the contextual empty state. Refusal, missing records, session expiry, malformed responses, rate limits and service failure remain distinct from empty content. Membership-check failure and confirmed no enrolment have separate explanatory copy. Native GET refresh/retry forms reauthorize and replace the whole detail, with explicit submit buttons. Interactive retry controls remain disabled until ready; supplied rate-limit intervals disable retry until they pass.
- The private-file action validates a strict fileId/session-binding input, current Student membership, the current caller binding and file operation. It calls only the existing typed lms/get-file operation with current credentials and arrayBuffer parsing. A response middleware validates status and headers and bounds the stream before binary parsing. Accepted raster MIME types are image/png, image/jpeg and image/webp; unsupported/missing MIME, empty files, invalid or conflicting lengths, and files beyond 26,214,400 bytes are refused. Overflowing streams are cancelled. The inclusive maximum is unit-tested.
- Only Uint8Array bytes and MIME reach the image component. Backend URLs and bearer credentials never become browser props or image URLs. File responses are not memoized or shared across callers; requests remain private/no-store. File metadata downloadUrl is discarded before presentation.
- PrivateImage creates ephemeral Blob URLs. Cleanup revokes them on replacement, unmount, page hiding and possible session-change signals; cancellation invalidates pending results so late responses cannot create a URL. Refusal, expiry, missing files, malformed responses and image decode failures remove the sensitive announcement subtree. Network/service attachment failures preserve safe text with explicit partial-content recovery. Hidden tabs conservatively discard the detail and require a fresh GET to show it again.
- Fixtures retain the existing disjoint Student/Tutor class memberships. New journeys cover two Students, unenrolled and Tutor-only people, an enrolled Tutor, foreign detail URLs, wrong-application credentials, revoked/unavailable membership, malformed content, 429/service failures, zero/one/many pages, absent totals, escaping, private images, the 25 MiB action/Blob handoff, keyboard navigation, accessibility scanning and 320px reflow. Critical journeys have no skip branch.

## Changed files

New feature files:

- `apps/lms/src/features/announcements/announcement-service.ts`
- `apps/lms/src/features/announcements/announcement-service.test.ts`
- `apps/lms/src/features/announcements/class-announcements.tsx`
- `apps/lms/src/features/announcements/announcement-content.tsx`
- `apps/lms/src/features/announcements/announcement-content.test.tsx`
- `apps/lms/src/features/announcements/announcement-refresh.tsx`
- `apps/lms/src/features/announcements/announcement-refresh.test.tsx`
- `apps/lms/src/features/media/private-file-service.ts`
- `apps/lms/src/features/media/private-file-service.test.ts`
- `apps/lms/src/features/media/private-file-actions.ts`
- `apps/lms/src/features/media/private-image.tsx`
- `apps/lms/src/features/media/private-image.test.tsx`
- `apps/lms/src/app/(protected)/announcements/[announcementId]/page.tsx`

Integration and verification:

- `apps/lms/src/app/(protected)/classes/[classId]/page.tsx`
- `apps/lms/src/features/classes/class-detail-view.tsx`
- `apps/lms/src/features/classes/classes-service.ts`
- `apps/lms/src/features/classes/classes-service.test.ts`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/e2e/student-fixtures.ts`
- `apps/lms/e2e/private-image-fixture.ts`
- `apps/lms/e2e/announcements.spec.ts`
- This summary.

## Verification

All commands were run from repository root. Final selections:

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/announcements/announcement-service.test.ts src/features/classes/classes-service.test.ts src/lib/auth/auth.test.ts src/features/media/private-file-service.test.ts` | 4 files, 117 passed, 0 failed, 0 skipped |
| `pnpm --dir apps/lms exec vitest run src/features/announcements src/features/media src/features/classes src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/features/practice/practice-service.test.ts src/features/progress/progress-service.test.ts src/lib/api/server-client.test.ts` | 11 files, 191 passed, 0 failed, 0 skipped; includes the four-file selection above |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed, including TypeScript and semantic-style check; 629 files scanned, 0 violations |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed; browser specifications compile |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

The initial two new service suites failed because their implementation modules did not exist; implementation followed that failing baseline. Final evidence uses the passing counts above, not cumulative rerun totals. Reached regressions cover class services, authorization navigation, safe returns, typed transport and the reference practice/progress services. No package installation or dependency changes occurred.

## Limitations and selection

- No browser journey, real-Strapi admission check, theme rendering, visual inspection, accessibility certification or production build was executed here. Browser compilation is not browser execution. The new full-cap browser proof is authored but unverified; unit byte-cap checks do not establish deployment memory behaviour or action serialization end to end.
- Deterministic fixtures exercise the application boundary; they do not prove Strapi's production audience/date/membership enforcement. The existing backend remains the authority for current class, audience, dates and file ownership. Backend production code, operations, grants and shared schemas were unchanged, so backend product suites were not selected.
- File projection supplies name/MIME/size/downloadUrl but no descriptive alternative text. The interface identifies the attachment and explicitly asks for an accessible version when it contains instructions. It does not claim that every image has an accessible equivalent; content owners must verify that before accessible release.
- The protected-image slice deliberately supports raster images only. PDFs, material routes and later media journeys remain outside this plan. File metadata is validated with the announcement; the reusable private byte service supplies delivery for this slice without adding an API facade.
- The detail conservatively discards sensitive content when hidden or when an authentication-change signal arrives. Returning to it requires Refresh announcement; no periodic background requests or read receipts are introduced. Already-delivered server payloads cannot be recalled; cleanup removes the live sensitive subtree and object URLs.
- Announcement content is plain text. URL-looking strings and Markdown remain text, so unsafe protocols cannot become active content links. Rich content editing or automatic linkification is outside this plan.
- Class announcement pagination is independent of module pagination. Links preserve the authorized class identifier; selecting another announcement page resets the module page to its default. Strict class-detail query validation rejects unsupported or ambiguous filters before loading contextual content.
- No full application, backend, browser or performance suite was selected. The application-only diff does not reach a shared measured performance path. No shared contract/grant/API route change or schema regeneration was needed; the new route is a page consuming existing typed operations.

## Not run here

This environment cannot bind sockets or reach the network. No development server, Strapi process, Playwright process or production build was started. Run these commands on the host from repository root, serially. The browser configuration builds the selected theme in its isolated repository-owned directory and starts the application. Save and restore `apps/lms/next-env.d.ts` around browser runs, following the existing host convention.

Exact task selections and the two-theme standing browser selection:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts --grep targeted
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts
```

Reached regressions for class detail, the shared Student fixture, navigation and safe returns:

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts e2e/progress.spec.ts e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts e2e/progress.spec.ts e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=development LMS_E2E_JOURNEY_FIXTURE=0 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=development LMS_E2E_JOURNEY_FIXTURE=0 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
```

Record actual host counts and any skips before accepting runtime verification. Critical announcement journeys must not skip. The reviewer owns progress updates after verification.

## Orchestrator verification (2026-11-13, macOS host)

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored.

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (33 files) | 448 passed | 448 passed |
| LMS typecheck, browser-test typecheck, LMS lint, CSRM typecheck | clean | clean (CSRM not re-run; nothing it imports changed) |
| `announcements.spec.ts`, edbright, OIDC journey fixture | 36 passed / **8 failed** | **44 passed, 0 failed, 0 skipped** |
| `announcements.spec.ts`, bproton | 36 passed / **8 failed** | **44 passed, 0 failed, 0 skipped** |
| Practice, progress, the three writing specs, `auth.spec.ts`, `shell-journey.spec.ts`, `scope-isolation.spec.ts`, each theme | all passed, 2 skipped (the development-chooser test, not applicable in OIDC mode) | not re-run; later changes touch only the file service, the announcement views and the announcement spec |
| `shell.spec.ts`, development shell fixture | 67 passed, 1 skipped | not re-run |

The eight first-run failures per theme (four tests, two viewports) had these causes:

- Product: a private file with a disallowed type never settled. The service awaited cancellation of the response body, and a teed body settles only when every branch is cancelled, so the refusal hung and the page stayed on "Loading announcement image…". Cancellation is no longer awaited (both the header refusal and the over-cap path). The unit tests did not show this because they use un-teed responses.
- Spec: the capped-image test read the blob URL back with `fetch`, which the page's own `connect-src 'self'` policy forbids. It now proves the browser decoded the 26214400-byte payload and that the file request carried the caller's bearer server-side.
- Spec: wrong-application credentials were expected to redirect to sign-in. The shell's established behaviour is the "Access unavailable" page with no announcement content; the test now asserts that and that the title is absent from the page.
- Spec: one assertion expected the raw ISO date, which review changed (below).

Changes made in review:

- The announcement and its image no longer blank themselves when the tab merely loses visibility; they still clear on page hide, on a session storage change and on a session broadcast. Blanking on every tab switch replaced readable instructions with "not available to you", which was untrue.
- Dates render through the same UTC formatter as class dates instead of raw ISO strings; the machine value stays in `datetime`.
- A class member without Student enrolment (a Tutor on their own class) gets no Announcements section, instead of a notice saying they are not enrolled.
- The return link is a block so it does not sit against the title.

Screenshots of the class page and announcement detail at 375 and 1440 in edbright were reviewed (git-ignored, `apps/lms/.tmp/06-07/`).

Remaining limits:

- The browser evidence uses the deterministic journey fixture. Audience and date admission is enforced by Strapi and covered by the backend's own tests; no browser run against a running Strapi was made for announcements. STU-09 stays Pending until the phase's real-server pass.
- Announcements are read here only by confirmed Students. Tutor reading of announcements belongs to the Tutor phase.
- Bodies render as escaped plain text. The image has a fixed alternative text and a note to ask the tutor for an accessible version, because the contract carries no description.
- A private image travels through a server action as bytes up to the 25 MiB cap; there is no streaming or range support. This is the reviewed G6-01 design and is reused by the later material route.
- Backend tests, CSRM tests, performance specs and full suites were not run: the change set is `apps/lms` only.

Delegated token use for this plan: 3.31M input (3.20M cached), 33K output.
