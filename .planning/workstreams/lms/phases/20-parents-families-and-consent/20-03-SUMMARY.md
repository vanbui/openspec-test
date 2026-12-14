# 20-03 Summary: family reads, consents, AI consent check, access events

- Routes `lms-guardian-link/routes/family.ts` (eight operations behind app-enabled, function-api and record-scope) and `controllers/family.ts`.
- `src/lms/family/admission.ts` re-checks the Parent branch, the Parent Role and the ACTIVE link per request.
- `reads.ts`: children; child sessions (online link always null), work (own state, no text), results (released marks and published feedback only, submitted test scores), attendance (shared `attendancePage`, no Tutor note), progress (`childProgress`, the child's own aggregates). Each child read builds the child's Student scope from the child's membership.
- `consents.ts`: `recordConsent` (one transaction, trusted write, `CONSENT_RECORDED` with old and new value), GET and PUT with per-kind revisions (409 `CONSENT_CHANGED`).
- AI consent: `lockWritingFeedbackContext` refuses `consent-missing`, so the request answers 409 `AI_CONSENT_REQUIRED` and a queued job is cancelled before any provider call; the Tutor submission read carries `aiConsent`.
- Access events: `LEARNER_RECORD_OPENED`, deduplicated per actor, learner, resource and centre-time hour, on every child read, the Tutor Student page and the Tutor submission read.

Tests: `lms-family-endpoints.integration` (linked, other family, unknown, malformed, Student and Tutor tokens, CSRM token, Tutor operations refused to a Parent, consents with conflict and history, AI refusal and recovery, access events, revoked link).
