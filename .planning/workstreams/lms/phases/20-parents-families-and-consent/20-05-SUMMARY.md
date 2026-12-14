# 20-05 Summary: Strapi admin families, learner history, retention

- Actions `admin::lms.families.manage` and `admin::lms.learner-history.read` (LMS-gated, listed in the admin features); admin routes under `/admin/lms`: learner search, family, link by email, revoke, paper consent (note required), history (paginated, filtered by event type).
- Content-manager read hook: opening a learner profile or an approved enrolment in the admin panel records `LEARNER_RECORD_OPENED` (CentreStaff, admin id).
- Retention: `purgeExpiredAccessEvents` removes only `LEARNER_RECORD_OPENED` older than 24 calendar months; runs at boot and daily while LMS is enabled; policy in `docs/privacy/lms-retention.md`.

Not built: the Strapi admin React page for UI20-15 (the routes are in place; staff can use them through the admin API, and the content manager shows links and consents read-only). Recorded as open in `20-VERIFICATION.md`.

Tests: `lms-family-admin.integration`, `lms-admin-extensions.integration`.
