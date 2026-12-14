---
phase: 18-role-navigation-and-dashboards
reviewed: 2026-11-27T14:19:14Z
depth: standard
files_reviewed: 23
files_reviewed_list:
  - apps/lms/src/features/access/route-registry.ts
  - apps/lms/src/components/shell/mobile-navigation.tsx
  - apps/lms/src/components/shell/account-menu.tsx
  - apps/lms/src/components/shell/app-shell.tsx
  - apps/lms/src/app/(protected)/layout.tsx
  - apps/lms/src/features/classes/class-schedule.ts
  - apps/lms/src/features/classes/classes-service.ts
  - apps/lms/src/features/classes/class-card.tsx
  - apps/lms/src/features/classes/classes-view.tsx
  - apps/lms/src/features/dashboard/dashboard-service.ts
  - apps/lms/src/features/dashboard/dashboard-view.tsx
  - apps/lms/src/features/dashboard/dashboard-model.ts
  - apps/lms/src/features/dashboard/next-up.ts
  - apps/lms/src/app/(protected)/dashboard/page.tsx
  - apps/lms/src/features/work/results-model.ts
  - apps/lms/src/app/(protected)/results/page.tsx
  - apps/lms/src/features/tutor/roster-model.ts
  - apps/lms/src/features/tutor/roster-service.ts
  - apps/lms/src/app/(protected)/students/page.tsx
  - apps/lms/src/app/(protected)/teaching/tests/page.tsx
  - apps/lms/src/lib/auth/return-to.ts
  - apps/lms/src/lib/auth/proxy-refresh.ts
  - apps/lms/src/components/ui/breadcrumb.tsx
findings:
  critical: 0
  warning: 8
  info: 5
  total: 13
  necessity: 1
status: issues_found
---

# Phase 18: Code Review Report

**Reviewed:** 2026-11-27T14:19:14Z
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

## Summary

Reviewed the Phase 18 change set (`git diff a2e230fc -- apps/lms`, committed 18-01 and the uncommitted, untracked 18-02 to 18-04 work). Nothing here breaks authorisation or privacy. Every new page checks its own capability and answers 404 when refused, and the gradebook reads leave out classes that Strapi refuses. No feedback, essay text or writing mark enters a Home or Results model. `validatedReturnTo` accepts only bounded keys for `/results`, `/students` and `/teaching/tests`, and the shared validator still blocks protocol-relative and encoded bypasses. The current-route marker gives exactly one owner per path. The main problems are reads that stop part-way but look complete: the first 25 classes only, a missing `submittedAt`, and counts taken from an incomplete inventory. Two more: a person with both roles gets their classes mixed between the Tutor and Student sections, and Today ignores a class's own dates. Test files were not reviewed for content.

## Warnings

### WR-01: Home and the Tutor lists read only the first 25 classes, and most sections do not say so
**File:** `apps/lms/src/features/dashboard/dashboard-service.ts:38,70,85`; `dashboard-view.tsx:30-46,154`; `teaching/tests/page.tsx:19-23`; `roster-service.ts:32,36`
**Issue:** `getClasses(1, HOME_CLASS_LIMIT)` is the only class read for Your classes, Next class, Today, News and the By class tiles. Only Follow-up shows `truncated`. P18-20 asks for "Showing your first 25 classes". Past classes also use up those 25 places, because `past` is filtered after the read. Scenario: a Tutor has 20 past-term classes and 10 current ones. Home shows 5 current classes and the Today, News and By class sections look complete. Follow-up still says "No one needs following up." (line 154 checks only `failedClasses`). `/teaching/tests` gets the same truncated rosters, shows no notice, and may say "No tests yet".
**Fix:** Have `getDashboard` and `getNews` return `truncated: (pagination?.total ?? 0) > HOME_CLASS_LIMIT`. Show "Showing your first 25 classes." in Your classes, Today, Next class and News. Add `!rosters.truncated` to every empty-state claim (dashboard-view.tsx:154, students/page.tsx:39, teaching/tests/page.tsx:23), and show the truncation line on `/teaching/tests`.

### WR-02: A person with both roles sees taught classes in Next class and studied classes in Today
**File:** `apps/lms/src/features/dashboard/dashboard-view.tsx:50-56,110-113`; `dashboard/page.tsx:38,41`
**Issue:** `/v1/lms/classes` returns every class the person teaches and every class they are enrolled in (`getToMark` line 91 relies on this by dropping refused counts). `TodayView` and `NextClassView` filter on the weekday only. Scenario: a Tutor enrolled in a Saturday class sees it under Today ("Here's your teaching day"). Their own Next class can be a class they teach.
**Fix:** Pass a role-scoped class set into each section. For Today, use the classes `getToMark` or `getTutorRosters` kept (counts or gradebook not refused). For Next class, leave out those classes when `role.tutor && role.student`, or show both and label each class with the role.

### WR-03: Today ignores the class's own start and end dates
**File:** `apps/lms/src/features/dashboard/dashboard-view.tsx:112-113`
**Issue:** `TodayView` uses `parseWeekday(...) === today` and never calls `nextOccurrence`. `isPastTerm` uses the period end first (`class-schedule.ts:41`), so a class that has not started yet, or ended before its term ended, still counts as current. Scenario: a Monday class starting next month is listed under Today every Monday until it starts. Next class handles this correctly through `nextOccurrence`, so the two sections disagree.
**Fix:** Use `nextOccurrence(weekday, item.dates ?? {}, now) === centreDate(now)` as the Today rule.

### WR-04: Results and Came back leave out submitted tests whose `submittedAt` is null
**File:** `apps/lms/src/features/work/results-model.ts:33-34`
**Issue:** `ownTestStateSchema` allows `submittedAt: instant.nullable()` (test-schema.ts:23). `selectResults` skips any SUBMITTED test without a parseable time and does not mark the inventory incomplete. Scenario: a Student's only submitted test has a null `submittedAt`. `/results` shows "No results yet", which breaks P18-10 ("every result reachable from Home"). The To do and test list still show it as Submitted.
**Fix:** Keep these results. Sort them last and show "Submitted" with no date (for example `date.value` optional and `at: -Infinity`). Alternatively return a `missingDates` flag and show the partial-state notice.

### WR-05: Home shows counts and lists from an incomplete inventory without saying so
**File:** `apps/lms/src/features/dashboard/dashboard-view.tsx:78,93-94`
**Issue:** When the inventory is incomplete, Due this week still shows "{n} more due later". P18-09 says it should "claim no total". Came back shows its notice only when `recent.length === 0`. When the read is partial but some results came back, it lists them as if the list were complete.
**Fix:** Show line 78 only when `inventory.complete`. Otherwise show "More due later on To do." In Came back, show the "Some results couldn't be loaded" line whenever `!inventory.complete`, next to the list.

### WR-06: Tutor-only users hear loading announcements for Student sections that never render
**File:** `apps/lms/src/app/(protected)/dashboard/page.tsx:42-44`
**Issue:** The Due this week, results and news `Streamed` boundaries always render. `LoadingState` has a `role="status"` live region (states.tsx:63). Scenario: a Tutor using a screen reader hears "Loading work due this week…", "Loading results…" and "Loading news…". Then all three sections disappear (they return null), and the skeletons cause a layout shift.
**Fix:** Wrap the three sections in `role.student && …`, or a Student-work flag from `getDashboard` computed with `hasStudentWork` and the announcement eligibility.

### WR-07: Tutor Tests labels every row "Online test", including offline tests
**File:** `apps/lms/src/app/(protected)/teaching/tests/page.tsx:28`
**Issue:** `WorkListItem` builds the details line from `[workKinds[kind].label, context]` (work-list.tsx:52). With `kind: 'test'` (label "Online test") and `context: 'Offline test'`, an offline row reads "Online test · Offline test" and an online row reads "Online test · Online test". Screen-reader users get conflicting information.
**Fix:** Drop the kind words from `context` and use `context` for the due or class line only. Alternatively add an `offline-test` WorkKind labelled "Offline test".

### WR-08: My classes lists past classes after current ones on each page only, not across pages
**File:** `apps/lms/src/features/classes/classes-view.tsx:18`
**Issue:** The split into current and past classes runs on one server page of 25. Scenario: with 30 classes, page 1 ends with past-term classes and page 2 starts with current ones, so P18-13's "lists them after current ones" fails. The partition also changes the order on each page with no notice.
**Fix:** Ask Strapi for the order (for example `sort` by `academicPeriod.endDate:desc`, if the contract allows it). If it cannot, record that past classes are moved last within each page only, so verification does not overstate what was built.

## Info

### IN-01: A session that expires on Home or Results returns the user to To do
**File:** `apps/lms/src/features/dashboard/dashboard-service.ts:51-55`; `results/page.tsx:16`
**Issue:** `getWorkInventory` redirects with `returnTo=%2Ftodo` (work-service.ts:35). After signing in again from `/dashboard` or `/results`, the user lands on To do.
**Fix:** Pass `returnTo` through, as `getTutorRosters(returnTo)` already does.

### IN-02: When the class list fails, the Tutor sees "We couldn't check 1 of your classes"
**File:** `apps/lms/src/features/tutor/roster-service.ts:34`
**Issue:** If the class list itself fails, the code sets `failedClasses: 1`, so the message gives a class count that is not real.
**Fix:** Add a `classListFailed` flag and show "We couldn't load your classes."

### IN-03: The Students name filter goes through the server in the URL
**File:** `apps/lms/src/app/(protected)/students/page.tsx:20,25`
**Issue:** P18-21 asks for a client-side filter. The GET form puts the typed Student name (`?q=`) into the URL, browser history, the Referer header and server logs. `validatedReturnTo` already drops `q`, so a session that expires mid-filter loses it.
**Fix:** Filter in a small client component over the server-rendered rows. Keep the GET form only as the no-script fallback, or accept the trade-off and record it.

### IN-04: `isCurrentRoute` no longer has a caller
**Category:** necessity
**File:** `apps/lms/src/features/access/route-registry.ts:107-110`
**Issue:** Navigation now uses `currentHref`. A repository search shows no non-test caller of `isCurrentRoute`.
**Fix:** Remove it, or keep it only if a test needs it and say so in its comment.

### IN-05: Results imports a view helper from the dashboard, and some code still looks up capabilities by array position
**File:** `apps/lms/src/app/(protected)/results/page.tsx:8`; `dashboard-service.ts:35,37,84`
**Issue:** `resultItem` is exported from `dashboard-view.tsx` and imported into Results. `routeRegistry[0]` and `routeRegistry[1]` silently grant the wrong capability if someone reorders the registry. `capabilityOf(href)` already exists for this.
**Fix:** Move `resultItem` into `features/work/` (for example a `results-view.tsx`). Use `capabilityOf('/dashboard')` and `capabilityOf('/classes')`, exported from route-registry.

---

_Reviewed: 2026-11-27T14:19:14Z_
_Reviewer: gsd-code-reviewer_
_Depth: standard_

## Resolution (2026-11-28, before the phase commit)

| Finding | Outcome |
|---|---|
| WR-01 | Fixed in part: Follow-up, Students and Tests make no empty claim when the 25-class read is truncated, and Tests says "Showing tests in 25 of your classes." Home still reads one page of 25 (P18-20); past classes inside that page remain a known limit. |
| WR-02 | Fixed: Today lists only classes whose gradebook Strapi admits to the caller; Next class leaves those out for a person with both roles. |
| WR-03 | Fixed: Today requires the class's own dates to include today (`nextOccurrence(...) === today`). |
| WR-04 | Fixed: a submitted test without a time is listed after dated results with no date line, and stays off Came back. |
| WR-05 | Fixed: "{n} more due later" only with a complete inventory; Came back adds a partial notice when it has some results but the inventory is incomplete. |
| WR-06 | Fixed: Student sections stream only for an enrolled Student. |
| WR-07 | Fixed: Tutor Tests rows no longer repeat the kind; offline tests carry the note "Offline test: no preview or insights." |
| WR-08 | Not changed: My classes orders current before past within the page the server returns; recorded as a limit (the list is server-paged in authored order). |
| IN-01, IN-02, IN-04, IN-05 | Not changed (cosmetic or no behaviour impact); IN-02 copy noted for a later polish. |
| IN-03 | Not changed: the name filter is a GET form by decision (UI18-17, revised at execution), so it works without script; the name is never kept in a return URL (`return-to.ts` admits only `followUp`). |
