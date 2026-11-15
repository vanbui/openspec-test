# EdBright Portal source inventory and target dispositions

Surveyed on 2026-10-20. Paths are relative to the LMS source root (`$LMS_SOURCE`). Decision IDs (D-nn) refer to [MIGRATION-BRIEF.md](MIGRATION-BRIEF.md). `gsd-map-codebase` refreshes this file in Phase 0 of the runbook.

## Stack delta

| Concern | Source | Target |
|---|---|---|
| Package manager | yarn 1.22.22 workspaces (plus a stale `package-lock.json`) | pnpm 11.24.0 (root `packageManager`) |
| Node | 22.x (`.nvmrc` 22.23.2, `.tool-versions` 22.19.0) | `>=24.19.0 <25` |
| Turborepo | ^2.5.6 | 2.11.3 |
| Next.js / React | 15.5.2 / 19.1.0 | 16.3.6 / 19.2.4 (aligned with `apps/csrm`) |
| Strapi | 5.23.6 | 5.51.0 (shared `apps/backend`) |
| Auth | Better Auth 1.6.23 (`ba_*` tables), with Auth0 leftovers | Keycloak OIDC via Auth.js (`packages/web-auth`), Strapi verifying the access token (ADR 0004) |
| Web → API | 38 BFF handlers using raw `fetch`, `qs` and a static `STRAPI_API_TOKEN` | `packages/strapi-client` (openapi-fetch, user token), RSC and server actions |
| Data fetching | React Query on 25 of 30 client pages | Server Components; React Query only inside interactive pieces |
| Styling | Tailwind v4 and shadcn (new-york), about 1,068 raw palette classes | Semantic tokens from `packages/design-tokens`, `edbright` and `bproton` themes |
| Validation | zod 3, used in only 1 file | zod 4 shared schemas (as in CSRM) |
| Media | GCS (`@strapi-community/...google-cloud-storage`), with private proxies | Strapi upload: local in development, private S3 in production |
| Queue | pg-boss 12 plus a Cloud Run Job drain | Platform job runner (`idambox-job`, ADR 0008) |
| LLM | `openai` ^6.7, `gpt-4o-mini` hard-coded | The monorepo's `openai` 7.15 through CSRM's provider layer |
| Tests | Vitest 4 (445 files), no E2E | Vitest (`apps/lms`), `node:test` (backend), Playwright E2E |
| Size | web about 81k LOC (46k test); backend about 145k LOC (84k test) | Expected to shrink: BFF removed, Better Auth removed, curated tests |

## Web pages (`apps/web/src/app`)

| Source route | Audience | Target (`apps/lms/app`) | Notes |
|---|---|---|---|
| `(public)/`, `/contact`, `/programs` | public | **dropped** (D-23) | `/` redirects to sign-in or the dashboard |
| `(public)/register`, `/enrollment` | public | `(public)/enrol` | Public, rate-limited `POST /api/v1/lms/enrolments` |
| `(auth)/login`, `forgot-password`, `reset-password`, `verify-email` | public | **Keycloak** (D-17) | `sign-in` page as in CSRM |
| `(auth)/impersonate` | admin | **dropped** (D-17) | Contract gap |
| `(protected)/dashboard` | both | `(app)/dashboard` | RSC |
| `(protected)/my-classes`, `my-classes/[documentId]` | both | `(app)/classes`, `(app)/classes/[classId]` | Record scope: the user's enrolled or tutored classes |
| `(protected)/announcement/[documentId]` | both | `(app)/announcements/[announcementId]` | |
| `(protected)/pdf/[documentId]`, `video/[videoId]` | both | `(app)/materials/[materialId]`, `(app)/recordings/[recordingId]` | Client viewer pieces |
| `(protected)/profile` | both | `(app)/profile` | Learner profile; identity fields are read-only (owned by Keycloak) |
| `(protected)/progress`, `kp-mastery` | Student | `(app)/progress`, `(app)/progress/mastery` | Charts as client pieces |
| `(protected)/homework`, `homework/[documentId]` | Student | `(app)/homework`, `(app)/homework/[homeworkId]` | Marks only once released (D-14) |
| `(protected)/practice`, `practice/[subjectId]` | Student | `(app)/practice`, `(app)/practice/[subjectId]` | Client piece |
| `(protected)/online-tests/[documentId]` (+ `/result`, `/analysis`) | Student | `(app)/tests/[testId]` (+ `/result`, `/analysis`) | Player is a client piece |
| `(protected)/submissions` | Tutor | `(app)/marking` | |
| `(protected)/submissions/[documentId]` | both | `(app)/submissions/[submissionId]` | Student sees their own; Tutor sees their classes' |
| `(protected)/submissions/mark/[submissionId]` | Tutor | `(app)/marking/[submissionId]` | AI-assist, publish |
| `exam-entry`, `exam/[documentId]` | exam-link holder | `exam/[token]` | Exam-attempt token, not a session (D-17) |

## BFF route handlers → Strapi operations (all handlers removed, D-10)

| Source handler (`apps/web/src/app/api`) | Target operation (provisional; Phase 4 fixes the contract) |
|---|---|
| `auth/[...all]` | removed (Keycloak, Auth.js `/api/auth/*` from `packages/web-auth`) |
| `me`, `strapi/lmsuser/me` | `GET /api/v1/current_user/effective_access` (platform), `GET /api/v1/lms/me/profile` |
| `image-proxy`, `pdf-proxy`, `video-proxy`, `image-grant/refresh` | `GET /api/v1/lms/files/{fileId}` private delivery (CSRM attachment pattern); Vimeo via the provider |
| `strapi/announcements`, `strapi/announcements/[documentId]` | `GET /api/v1/lms/announcements`, `GET /api/v1/lms/announcements/{id}` |
| `strapi/available-campuses`, `strapi/available-classes` | `GET /api/v1/lms/public/campuses`, `GET /api/v1/lms/public/classes` (public, for enrolment) |
| `strapi/classes`, `strapi/classes/[documentId]` | `GET /api/v1/lms/classes`, `GET /api/v1/lms/classes/{id}` |
| `strapi/enrolment` | `POST /api/v1/lms/enrolments` (public, rate-limited) |
| `strapi/kp-mastery` | `GET /api/v1/lms/progress/mastery` |
| `strapi/materials`, `strapi/materials/[documentId]` | `GET /api/v1/lms/materials`, `GET /api/v1/lms/materials/{id}` |
| `strapi/online-tests` | `GET /api/v1/lms/online_tests` |
| `strapi/online-tests/[id]/start`, `attempt`, `submit` | `POST /api/v1/lms/online_tests/{id}/attempts`, `PUT .../attempts/{attemptId}`, `POST .../attempts/{attemptId}/submit` |
| `strapi/online-tests/[id]/result`, `preview` | `GET /api/v1/lms/online_tests/{id}/result`, `GET .../preview` (Tutor) |
| `strapi/online-tests/[id]/score-stats`, `kp-cohort` | `GET /api/v1/lms/online_tests/{id}/score_stats`, `GET .../kp_cohort` (Tutor) |
| `strapi/question-sets` | `GET /api/v1/lms/question_sets` |
| `strapi/question-sets/by-subject/[subjectId]/practice`, `practice-submit` | `GET /api/v1/lms/practice/{subjectId}`, `POST /api/v1/lms/practice/{subjectId}/attempts` |
| `strapi/score-trend`, `strapi/subject-level-score-stats` | `GET /api/v1/lms/progress/score_trend`, `GET /api/v1/lms/progress/subject_level_stats` |
| `strapi/writing-homework`, `strapi/writing-homework/[documentId]` | `GET /api/v1/lms/writing_homeworks`, `GET .../{id}` |
| `strapi/writing-homework-feed` | `GET /api/v1/lms/writing_homeworks/feed` |
| `strapi/writing-homework-submissions` (+ `[submissionId]`) | `GET/POST /api/v1/lms/writing_submissions`, `GET/PUT .../{id}` (field-level release gate) |
| `strapi/writing-homework-submissions/counts` | `GET /api/v1/lms/writing_submissions/counts` (Tutor) |
| `strapi/writing-homework-submissions/[id]/generate-ai` | `POST /api/v1/lms/writing_submissions/{id}/ai_feedback_jobs` (Tutor; enqueues an `idambox-job`) |
| `strapi/writing-homework-submissions/[id]/reset` | `POST /api/v1/lms/writing_submissions/{id}/reset` (Tutor) |
| — (new) | `POST /api/v1/lms/writing_submissions/{id}/publish` (Tutor; the only path that releases a mark) |

## Backend custom endpoints and services (`apps/backend/src`)

| Source | Disposition |
|---|---|
| `api/onlinetestanswer`: kp-mastery, kp-cohort, combined-mastery | Port to `api/lms-online-test-answer` (domain code in `src/lms/mastery/`) |
| `api/onlinetestsubmission`: score-stats, score-trend, subject-level-score-stats, attempt-reset, event-capture | Port; event-capture writes to `lms-event-log` |
| `api/questionset/routes/materialize.ts` | Port (spaced-repetition materialise) |
| `api/writinghomeworksubmission`: generate-ai, reset-submission, event-capture | Port; generate-ai enqueues a platform job |
| `api/online-test-authoring` (DOCX import, reconcile, stats; `admin-or-editor` policy) | Keep for Strapi admin (D-18) |
| `api/offline-exam-import` (OMR, VLM recogniser) | Keep for Strapi admin (D-18); LLM through the provider layer |
| `admin/pages/*`, `math-markdown` custom field | Keep, registered when LMS is enabled (D-18) |
| `lib/better-auth/*`, `services/auth0-user.ts`, `services/better-auth-user.ts`, `extensions/users-permissions` | **Removed** (D-16, D-17) |
| `services/ai-job-queue.ts` (pg-boss), `services/cloud-run-job-trigger.ts`, `scripts/worker-drain*.ts` | **Replaced** by the platform job runner (D-13) |
| `services/openai.ts` (767 lines) | Rewritten on the CSRM provider layer (D-14) |
| `services/email` (Resend) | Platform mailer (D-19) |
| `services/telegram*` | Dropped (D-19) |
| `services/vimeo-upload`, `subscribers/vimeo-*`, `classrecording`, `homeworkvideo` | Port behind a `VideoProvider` interface |
| `services/docx-test-import` (saxon-js, OMML) | Port with the admin authoring pages (D-18) |
| `subscribers/lmsuser.ts` (Auth0 and Better Auth sync) | Removed; provisioning through IdamBox User (ADR 0002) |
| `documents/*` document middlewares | Port `required-relation-middleware` and `effective-relation` where still needed; re-check each against Strapi 5.51 |
| 16 `lifecycles.ts` files | Port as `lms-*` lifecycles; move logic into `src/lms/` services |
| `bootstrap/ensure-indexes.ts` (1,342 lines) | Port only indexes a known query needs, Postgres only (D-24) |
| `database/migrations/*` (43) | Dropped (D-24) |
| `scripts/seed-reference-data`, `seed-knowledge-point-model`, `load-kp-catalogue`, `kp-catalogue/` | Port as `bootstrap/seed-lms-*.ts` behind `IDAMBOX_SEED_LMS` |
| `scripts/backfill-ba-users`, `required-*-drift`, `boot-schema-guard` | Dropped, except `boot-schema-guard`, which is re-assessed against the CSRM boot guards |

## Packages

| Source | Target |
|---|---|
| `@repo/math-markdown` | `packages/math-markdown` → `@idambox/math-markdown` |
| `@repo/online-test-grading` | `packages/online-test-grading` → `@idambox/online-test-grading` |
| `@repo/media-storage` (GCS) | Dropped; Strapi upload provider (D-19) |
| `@repo/observability` (GCP OTLP) | Dropped (D-19) |
| `@repo/ui` (stub, unused) | Dropped |
| `@repo/eslint-config`, `@repo/typescript-config` | Use the monorepo's existing configuration |

## Environment variables

| Source | Target |
|---|---|
| `AUTH0_*`, `BETTER_AUTH_*`, `STRAPI_API_TOKEN` (web) | Removed. Web: the Keycloak variables from `packages/web-auth` (as `apps/csrm`). Backend: `KEYCLOAK_TOKEN_CLIENT_IDS` |
| `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `USE_GCS_UPLOAD` | Removed. `LMS_MEDIA_STORAGE=local\|s3` plus the S3 variables, mirroring `CSRM_ATTACHMENT_STORAGE` (or one shared platform variable, decided in Phase 2) |
| `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`, `DOCX_IMPORT_*_MODEL` | `LMS_AI_*` settings read through the provider layer (the `config/ai.ts` pattern) |
| `AI_MARKING_JOB_*` | Removed (no Cloud Run) |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_PROVIDER` | Platform mailer settings |
| `VIMEO_*` | Kept (`LMS_VIMEO_*`) |
| `FRONTEND_URL` | `LMS_PUBLIC_URL` |
| (new) | `IDAMBOX_APP_LMS_ENABLED`, `IDAMBOX_SEED_LMS`, `IDAMBOX_LMS_THEME` |
