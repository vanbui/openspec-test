---
status: pending
phase: 20-oversight-registers-and-post-release-tracking
source: [20-VERIFICATION.md]
started: "2026-12-03"
updated: "2026-12-03"
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-15
  gap_snapshot: "pending::scenarios=4"
---

# Phase 20 human verification

Phase 20's verification found no gap and supports all seven roadmap criteria, with the final gate green at `434ee158` (`20-VERIFICATION.md`, 173/175). These four checks cannot be automated here. The worker records them as residuals for the operator's UAT; the pilot rules on accepting them. No response below is recorded as a pass.

## Current Test

[awaiting the operator]

## Tests

### 1. A captured reminder in Outlook and Gmail

expected: Open a captured reminder (`apps/backend/.tmp/mail`) in Outlook and in Gmail. It renders as plain text. The subject is `CSRM: treatment due {date} - {risk number}`. The body holds no title, statement, rating or name, and carries one whole link to `/app/my-risks/{id}#treatment`, which opens CSRM after sign-in.
result: pending
reason: "Not run: no mail client in this environment. SC5 proves the capture file's subject, body and link (post-release-tracking.spec.ts P20_SC5, E2E-07)."

### 2. NVDA (and VoiceOver) on the tracking panel

expected: Using NVDA with Chrome on Windows (and VoiceOver on macOS), act on a tracked treatment. The status line is announced once per act, and the dialogs and sheets return focus to the control that opened them.
result: pending
reason: "Not run: no screen reader here. The live region and the focus return are proven in unit tests (WT-08) and in Chromium."

### 3. Production email through the shared mailer's `resend` provider

expected: On a staging stack with the `resend` provider configured, a reminder sends once and its delivery records `sent`. With the provider unset, boot logs one `MAIL_CAPTURE_NOT_ALLOWED` warning and deliveries record `skipped (not-configured)`. Showcase stacks keep `stub` (RC2-B1; S3-U-3).
result: pending
reason: "Not run: this needs a provider account and real credentials, which the brief forbids. The send path is proven with the stub transport and the email tests."

### 4. PostgreSQL (R-08-37)

expected: Run the reminder, email, treatment and queue suites on PostgreSQL before a PostgreSQL deployment. They cover the `ON CONFLICT (reminder_key)` claim, the email compare-and-set, the dialect-forked exemption-date SQL, the correlated subqueries and the lock order.
result: pending
reason: "Not run: the harness is SQLite only. The checklist is in R-08-37 (BA-06)."

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
