---
phase: quick-261106-cc6
plan: 01
status: complete
workstream: csrm
commits:
  fix: 13c12f6e
---

# Quick 261106-cc6: fix the intermittent C-W3 NotificationTrigger unit test

The C-W3 test ("renders at once and opens its panel while the count is still pending") now waits for the loaded
panel before it asserts on the list read. Only the test changed. The component was already correct.

## Cause

The test found the panel with `findByRole('dialog', { name: 'Notifications' })` and asserted at once that
`listNotificationsAction` had been called. Two different dialogs carry that role and name:

- the **pending frame** (`NotificationPanelPending`), which shows after 300 ms while the panel's code is still being
  imported, with the panel's id;
- the **loaded panel** (`NotificationPanelFrame`), whose `NotificationPanel` reads the latest list in its mount effect.

C-W3 is the first test in the file that opens the panel, so it pays the cold `next/dynamic` import. When that import
took longer than 300 ms (more often under parallel load), `findByRole` matched the pending frame. At that point the
control was already expanded and named the controlled id (the same id), but the panel had not mounted, so the list
action had 0 calls.

**Diagnosis.** A temporary probe logged the matched dialog's class whenever the list action had not been called. Run
alone with `-t "C-W3"` (so nothing warmed the module), it failed 5 of 5 times, and each failing run had matched
`notification-panel notification-panel-pending`. The probe was removed before the fix.

**Product or test?** The product is correct. A Student who opens the panel always gets the list loaded: when the
panel's code arrives, Suspense replaces the pending frame with the panel, and the panel's mount effect calls
`listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })`. If the code cannot load, the load boundary shows
the error state with Try again. Only the test's timing was wrong.

## Fix

`apps/csrm/src/components/shell/notification-trigger.test.tsx`: after the click, the test waits for the observable
outcome. It uses `vi.waitFor` on the list call (no sleep, no longer timeout), then finds the dialog, checks it is not
the pending frame, and checks the control is expanded and controls that dialog. C-W3's intent is kept: the summary
promise never settles, the trigger renders at once with the name `Notifications`, and the panel opens while the count
is still pending.

## Verification

| Check | Result |
| --- | --- |
| `-t "C-W3"` alone (cold import), before the fix | 5 of 5 failed (probe run) |
| `-t "C-W3"` alone, after the fix | 5 of 5 passed |
| `vitest run src/components/shell/notification-trigger.test.tsx`, 20 times | 20 of 20 passed |
| `pnpm --dir apps/csrm test --maxWorkers=6`, run 1 (alongside a backend `tsc` build) | 257 files, 6,777 tests passed |
| `pnpm --dir apps/csrm test --maxWorkers=6`, run 2 | 257 files, 6,777 tests passed |
| `pnpm --dir apps/csrm typecheck` | passed |
