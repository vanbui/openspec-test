---
phase: 261119-cxl-implement-the-vimeo-video-upload-functio
plan: 01
subsystem: lms-media
status: complete
tags: [lms, vimeo, tus, jobs, media-library, body-limit]
requires: [lms playback (src/lms/media/playback.ts), platform job runner, private storage]
provides: [lms/video-upload job, lms/video-delete job, save trigger, openPrivateLocalStream, openSignedRangeStream, global::lms-video-upload-body, config lms.videoProvider]
affects: [apps/backend boot path (index.ts register and bootstrap), config/middlewares.ts]
tech-stack:
  added: []
  patterns: [attempt-bounded continuation jobs, tus resume from HEAD offset, route-scoped body parser with empty replay hand-off]
key-files:
  created:
    - apps/backend/config/lms.ts
    - apps/backend/src/lms/media/vimeo-upload.ts
    - apps/backend/src/lms/media/video-upload.ts
    - apps/backend/src/middlewares/lms-video-upload-body.ts
    - apps/backend/tests/lms-video-upload.unit.test.ts
    - apps/backend/tests/platform-storage-stream.unit.test.ts
    - apps/backend/tests/lms-video-upload-body.unit.test.ts
    - docs/migration/lms/VIDEO-UPLOAD.md
  modified:
    - apps/backend/src/platform/files/private-local-provider.ts
    - apps/backend/src/platform/files/send-stored-file.ts
    - apps/backend/src/index.ts
    - apps/backend/config/middlewares.ts
    - apps/backend/.env.example
    - docs/contract-gaps/lms-endpoint-scope-media.md
decisions:
  - "Document Service middlewares run in registration order (first registered is outermost), so the video trigger registered right after registerLmsModel sits inside the LMS rules middleware and its LmsDomainError becomes a ValidationError there; no translation in the trigger."
  - "The real strapi::body leaves ctx.request.files untouched on the empty replay, so lms-authoring-body-restore.ts needed no change."
  - "The global strapi::body limits stay 52_428_800 / 262_144_000; only an LMS-on, authenticated POST /upload above 50 MiB uses a dedicated 500 MiB parser."
  - "Vimeo statuses outside the plan's permanent list (for example 404 on a state read) are transient, as planned; the final attempt then ends FAILED."
metrics:
  duration: "about 26 minutes"
  completed: 2026-11-19
estimate:
  tokens: 150000
  tasks: 3
actuals:
  tokens: 29758
  tasks: 3
  commits: 3
plan_head_before: b97ec91592edac5d6c651edd93bf80511fd981e3
plan_head_after: 6114a6fb4a176919a615e64020da6d1d225e0fce
---

# Quick task 261119-cxl Plan 01: Vimeo video upload for LMS recordings and homework videos Summary

When an admin attaches a video to an LMS Class Recording or Homework Video, the record is set to PENDING and an lms/video-upload job is queued in the same transaction. The job streams the file from private storage (local disk or a signed S3 range read) to Vimeo using fetch and tus. It works in attempt-bounded slices that resume from Vimeo's HEAD offset. The record ends READY with the staging file removed, or FAILED with the file kept. Replaced and deleted videos are removed from Vimeo through lms/video-delete. A route-scoped 500 MiB parser applies only to the admin Media Library upload. No new dependency, schema or API operation.

## Commits

| Task | Commit | What |
| --- | --- | --- |
| 1 (tracer) | 85b71664 | config `lms.videoProvider`, Vimeo client, save trigger, slice 0/1 job, `openPrivateLocalStream`, wiring, test |
| 2 | 83c4f7e7 | slicing and stalls, 409 re-HEAD, permanent/transient/final-attempt failure, retry, stale cleanup, replacement delete after READY, record delete, `lms/video-delete`, `openSignedRangeStream`, S3 source |
| 3 | 6114a6fb | `global::lms-video-upload-body`, middleware entry, `.env.example`, contract-gap amendment, operator note |

## What the plan asked to record

- **Document middleware order:** confirmed in the installed `@strapi/core` 5.51.0 `dist/services/document-service/middlewares/middleware-manager.js`. `use` pushes onto an array and `run` calls `middlewares[index++]`, so the first one registered is the outermost. `registerVideoUploadTrigger` runs right after `registerLmsModel` in `register()`, so the LMS rules middleware wraps the trigger and turns `LMS_VIDEO_UPLOAD_UNAVAILABLE` into a ValidationError. The trigger does no translation of its own.
- **`ctx.request.files` restoring:** not needed. On the empty, untyped replay, koa-body (6.0.1) matches no body type and patches nothing, so the dedicated parser's files and fields reach the route. The 60 MiB body test proves this. `lms-authoring-body-restore.ts` was not changed.
- **Why route-scoped (D-02):** `strapi::body` has one global formidable configuration and no per-route limit. The CSRM ADMIN-04 and IAM tests pin 52_428_800 / 262_144_000. The global limits are therefore unchanged, and only the LMS-gated admin route gets the larger parser. The same reason is in the middleware's header comment.
- **Exact test counts:**
  - Task 1 verify: `lms-video-upload.unit` 4/4.
  - Task 2 verify: `lms-video-upload.unit` plus `platform-storage-stream.unit`, 21/21 (17 + 4).
  - Task 3 verify: `lms-video-upload-body.unit`, `administration.unit`, `iam-scim-boundary.unit`, `iam-scim-seed-defaults.unit` and `lms-endpoints-media.integration` (boots Strapi), 56/56. The media integration test creates recordings and homework videos with a `videoFile` through the real trigger and enqueue.
  - Final re-run at HEAD: `lms-video-upload.unit`, `platform-storage-stream.unit` and `platform-storage-provider.unit` (regression for the factored signed-URL check), 28/28.
  - Both `tsc` compiles (sources, tests) pass.
- **Plan verification 2 and 3:** `git diff --quiet b97ec915 -- apps/backend/package.json pnpm-lock.yaml apps/csrm` and `git diff --quiet b97ec915 -- apps/backend/src/api docs/references/specification.json` both clean.

## Not run (follow-ups)

- The full backend suite (validation is targeted per `.planning/PROJECT.md`). Deferred to the next LMS gate.
- The CSRM performance re-run, which boot-path changes usually trigger (`index.ts` registrations, a new middleware-list entry). Deferred to the next LMS gate.
- PostgreSQL. The enqueue-in-save-transaction path ran only on SQLite (the media integration boot).
- The `lms-writing-feedback-boot` tests, which replicate the composed handler list. They were not run; they do not read `index.ts`.
- **Operator live check, pending:** no real Vimeo upload has been run. Steps are in `docs/migration/lms/VIDEO-UPLOAD.md`, "Live check": attach a small MP4, wait for READY, play it as a Student, replace it, delete it. The admin UI flow in a browser was also not exercised.

## Deviations from Plan

### Auto-fixed and added items

1. **[Process] TDD order for Tasks 2 and 3.** The implementation was written before its tests, and there is no separate RED commit. To compensate, I ran mutation checks against the compiled module:
   - Each of these mutations was caught by a failing test: stall limit, replacement delete, final-attempt FAILED, staging removal, and the file-change trigger.
   - The 1.5x previous-chunk rule survived at first, because the 5 s floor dominated in the deadline test. I added the test "a slow chunk widens the window", and it now fails under that mutation.
2. **[Rule 2 - Correctness] Staging file removal guard.** `upload.remove` is skipped while any recording or homework-video row still references the file, so a shared Media Library file is never removed from under another record.
3. **[Rule 2 - Correctness] Permanent storage failures.** `STORAGE_FILE_MISSING` and `STORAGE_KEY_INVALID` end FAILED at once instead of using up all ten attempts.
   - A Vimeo `upload.status` of `error` is also permanent.
   - The file row's recorded size is pre-checked against 500 MiB before any Vimeo call.
4. **[Rule 1 - UX correctness] Save response status.** The save response object gets `uploadStatus: "PENDING"` when the trigger changes the status, so the admin sees the new status without reloading.
5. **[Rule 2 - Security] Non-video refusal cleanup.** When the large parser refuses a non-video part, it removes every parsed temporary file itself. That refusal happens before `csrm-multipart-cleanup` could run.
6. **[Rule 1] Stale after create.** In slice 0, if the row changed between the Vimeo create and the UPLOADING write, the new video is deleted (same transaction as the check).

## Known limitations (not stubs)

- **Delete deduplication.** The `video-delete` dedupe key is per provider id, as planned. If a delete was skipped because another row still referenced the id, a later delete for that id is deduplicated against the completed job and does not run. Only clones share ids.
- **Document Service `clone`** of a record with a staged file does not enqueue an upload. The trigger covers create, update and delete only.
- **Slow uplinks.** At the default 30 s attempt, an 8 MiB chunk needs about 3 Mbit/s of upload bandwidth. The operator note documents raising `IDAMBOX_JOB_ATTEMPT_MS` together with `IDAMBOX_JOB_LEASE_MS`.

## Threat model

Every `mitigate` row (T-cxl-01 to T-cxl-10, T-cxl-SC) has a test or check:

- Token only on api.vimeo.com, and none in logs, payloads or errors.
- Upload-link host allow-list.
- The large parser's gate conditions.
- Bounded JSON reads and ranged streams.
- `redirect: "error"`.
- Stale re-checks.
- Privacy `disable` with embed `private`.
- The reference check in the delete handler.
- Signed-URL refusals.
- No dependency change.

No new surface beyond the threat model.

## Self-Check: PASSED

- All 8 created files exist.
- Commits 85b71664, 83c4f7e7 and 6114a6fb are ancestors of HEAD.
- `git rev-list --count b97ec915..HEAD` = 3.
