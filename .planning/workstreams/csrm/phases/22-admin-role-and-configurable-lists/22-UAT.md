---
status: partial
phase: 22-admin-role-and-configurable-lists
source: [22-01-SUMMARY.md, 22-02-SUMMARY.md, 22-03-SUMMARY.md, 22-04-SUMMARY.md, 22-05-SUMMARY.md, 22-06-SUMMARY.md, 22-07-SUMMARY.md, 22-08-SUMMARY.md, 22-09-SUMMARY.md, 22-10-SUMMARY.md, 22-11-SUMMARY.md, 22-12-SUMMARY.md, 22-13-SUMMARY.md, 22-14-SUMMARY.md, 22-15-SUMMARY.md, 22-16-SUMMARY.md, 22-17-SUMMARY.md, 22-18-SUMMARY.md, 22-19-SUMMARY.md, 22-20-SUMMARY.md, 22-21-SUMMARY.md, 22-22-SUMMARY.md, 22-23-SUMMARY.md, 22-24-SUMMARY.md, 22-25-SUMMARY.md, 22-26-SUMMARY.md, 22-29-SUMMARY.md, 22-30-SUMMARY.md, 22-VERIFICATION.md]
started: 2026-12-13T12:53:16Z
updated: 2026-12-13T12:57:11.511Z
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-15
  gap_snapshot: "partial::scenarios=16"
---

# Phase 22 UAT (MVP mode)

User story: «As a user with the Admin role, I want to own reference data and product configuration, separate from analysts' assessment work, so that registers, lists and scales are governed.»

Order follows MVP framing: the cold start, then the user-flow walk-through (tests 2 to 9), then the deferred technical checks (tests 10 to 16, the operator items from `22-VERIFICATION.md`), then the coverage check (test 17). If a user-flow step fails, the later steps are not run.

Pre-UAT notes:
- All 28 SUMMARYs are legacy (no `coverage:` block, no `commits:` claim), so the tests come from the prose and the verification report. Commit-claim reconciliation: WARNING only (no measured claim to check).
- verify:pre gate `api-coverage.verify-pre`: passed (COVERAGE.md declares no external API integration).
- UI checkpoints: 0 auto-verified, 16 queued for manual review (the dev servers were not running when this file was created).
- Behaviour-unverified and outside this UAT: 22-12 truths 1 (C-W7 `sinceBefore`) and 2 (ruling 19). They waited on the LMS fixture timeout (P22-E6). Closed 2026-12-14: both tests pass (`22-VERIFICATION.md`, addendum).

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: Stop any running Strapi and web servers and clear ephemeral state (apps/backend/.tmp test DBs, caches). Start Strapi and the web app from scratch. Strapi boots with no errors, the Phase 22 tables and seeds complete, and http://localhost:3000 loads the development sign-in page.
result: pass

### 2. Sign in as the Admin
expected: On the development sign-in page, "Continue as Admin" is the last of seven buttons. Clicking it signs you in as Avery Quinn. The sidebar shows the Admin's screens (Configuration, Change log, Role holders, Divisions, Shared views and the Risk Types, Controls, Systems and Assets lists) and no analyst work (no review queue, no assessments to work).
result: [pending]

### 3. The Admin manages reference data
expected: As the Admin, open /app/admin/risk-types. Add a Risk Type, edit it, then retire it. Each save confirms, and the retired type stays in the list marked retired. The Controls, Systems and Assets lists (/app/admin/controls, /app/admin/information-systems, /app/admin/information-assets) offer the same add and edit actions, and an Information Asset has an owner field.
result: [pending]

### 4. A Security Analyst reads but cannot change reference data
expected: Sign in as Security Analyst and open /app/admin/risk-types. The list reads and exports, but there is no add, edit or retire control. When the analyst adds a risk to an assessment, the Risk Type you retired in test 3 is not offered.
result: [pending]

### 5. The Admin changes a setting with a reason
expected: As the Admin, open /app/admin/configuration, then the risk scale. Change High's review period from 6 months to 3 months. A confirmation asks for a reason and states what the change affects. After you enter a reason and click "Apply change", the page shows 3 months and the last change line names you.
result: [pending]

### 6. The Admin changes the risk appetite and its authority
expected: As the Admin, open the risk appetite setting and change which rating needs an executive approver (or which ratings are exceptions). The confirmation states that an open acceptance round keeps the authority it opened under, and the next submission uses the new one. Applying it saves and shows the new values.
result: [pending]

### 7. The division list feeds the request form
expected: As the Admin, open /app/admin/divisions and add a business unit under a division. Sign in as Requestor and raise a new request. The new business unit is offered in the division and business unit picker. Requests raised before the change still show what they recorded.
result: [pending]

### 8. Every change is recorded and the role holders are reviewable
expected: As the Admin, open /app/admin/change-log. Every change from tests 3 to 7 is listed with who made it, when, and the old and new values in plain words (for example "High: review within: 6 months → 3 months"). Open /app/admin/role-holders: it lists who holds which CSRM role, and Export downloads the list for an access review.
result: [pending]

### 9. Admin screens show a permission state to everyone else
expected: Sign in as Security Analyst (then as Requestor) and type /app/admin/configuration, /app/admin/change-log and /app/admin/role-holders into the address bar. Each shows a permission state instead of the screen's data, and the Admin entries are absent from the sidebar.
result: [pending]

### 10. Admin edits survive a restart
expected: After tests 3 to 7, restart Strapi only. Sign in as the Admin again. Your Risk Type, the new business unit and the changed settings all keep your values; nothing is reset to the seed.
result: [pending]

### 11. A role granted in the Strapi admin panel is recorded
expected: In Strapi's admin panel, grant a CSRM role to a user. As the Admin, open the change log. There is one role-change row naming "Identity platform · {operator}" with the before and after roles. Its Subject link opens Role holders filtered to that person ("Everyone in the review", with a removable Person chip).
result: [pending]

### 12. The configuration types are hidden in the Content Manager
expected: In Strapi's admin panel, open the Content Manager. The setting, change, division and business unit types are not listed.
result: [pending]

### 13. NVDA announces Move up once
expected: With NVDA and Chrome, open /app/admin/divisions and press Move up on a business unit. NVDA makes one announcement of the new position, and focus stays on the button.
result: [pending]

### 14. The pilot reads the risk appetite confirmation
expected: The pilot reads the confirmation from test 6 and agrees that it states correctly that an open acceptance round keeps its authority.
result: [pending]

### 15. The assessment draft starts without AI
expected: As Bob (Security Analyst), on a request whose draft run failed (or after the Admin lowers the AI data policy ceiling so generation is refused), start the assessment draft without AI, at 1440 and at 375 wide. The confirmation names the reason given. The risks page opens empty with "Add the first risk", and the header reads "Started without AI by Bob Doe · {instant}".
result: [pending]

### 16. The residual review line when no rating is an exception
expected: As the Admin, set an appetite that makes no rating an exception. As an analyst, open the residual review sheet on an exempted risk and pick a new rating. The line "This review takes {risk} to {rating}, so its time-limited exception ends." reads correctly beside the other residual review lines.
result: [pending]

### 17. Coverage: registers, lists and scales are governed
expected: Looking back over tests 2 to 9: only the Admin could change reference data and configuration, analysts kept read access, the product used the Admin's values, and every change appeared in the change log with who, when, and old and new values.
result: [pending]

## Summary

total: 17
passed: 1
issues: 0
pending: 16
skipped: 0
blocked: 0

## Gaps

[none yet]
