---
phase: 261119-cxl-implement-the-vimeo-video-upload-functio
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - apps/backend/config/lms.ts
  - apps/backend/config/middlewares.ts
  - apps/backend/.env.example
  - apps/backend/src/platform/files/private-local-provider.ts
  - apps/backend/src/platform/files/send-stored-file.ts
  - apps/backend/src/lms/media/vimeo-upload.ts
  - apps/backend/src/lms/media/video-upload.ts
  - apps/backend/src/middlewares/lms-video-upload-body.ts
  - apps/backend/src/middlewares/lms-authoring-body-restore.ts
  - apps/backend/src/index.ts
  - apps/backend/tests/lms-video-upload.unit.test.ts
  - apps/backend/tests/platform-storage-stream.unit.test.ts
  - apps/backend/tests/lms-video-upload-body.unit.test.ts
  - docs/contract-gaps/lms-endpoint-scope-media.md
  - docs/migration/lms/VIDEO-UPLOAD.md
autonomous: true
requirements: [QUICK-261119-cxl]

estimate:
  tokens: 150000
  raw_tokens: 150000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "D-01: An admin attaches a video to an LMS Class Recording or Homework Video in the Strapi admin and saves. The record is PENDING at once. The save makes no Vimeo request and reads no stored bytes. One lms/video-upload job is enqueued, deduplicated by content type, documentId and file id."
    - "D-01, D-02, D-03: The job streams the stored private file to Vimeo by tus with fetch, with no SDK and without holding the whole file in memory. The record ends READY with videoProviderId, uploadDate, and videoThumbnailUrl/videoDuration when Vimeo reports them. The staging videoFile is cleared and the upload file is removed."
    - "D-03: An upload longer than one job attempt continues in follow-up slices. Each slice resumes from the offset Vimeo reports (HEAD), so no slice outlives its attempt and other jobs still run in between."
    - "D-01: A failed upload leaves uploadStatus FAILED with videoFile still attached. If the admin sets PENDING and saves, the upload is retried."
    - "D-01: A replacement deletes the old Vimeo video only after the new one is READY. Deleting the record deletes its Vimeo video best-effort through an lms/video-delete job, and never while another record still references that id."
    - "D-02: With LMS on, the admin Media Library (POST /upload) accepts one video of up to 500 MiB. Every other request keeps the existing 52_428_800 per-file and 262_144_000 total parser limits."
    - "D-04: The Vimeo token comes only from server config lms.videoProvider (env-driven, disabled by default) and is sent only to https://api.vimeo.com. Tokens, tus upload links and storage keys never appear in logs, error messages, job payloads or records."
  artifacts:
    - path: apps/backend/config/lms.ts
      provides: "lms.videoProvider { enabled, accessToken, privacyView } from LMS_VIDEO_PROVIDER_ENABLED, LMS_VIMEO_ACCESS_TOKEN, LMS_VIMEO_PRIVACY_VIEW"
    - path: apps/backend/src/lms/media/vimeo-upload.ts
      provides: "fetch-only Vimeo client: create (tus), uploadState, offset (HEAD), patch, details, remove; VIDEO_UPLOAD_MAX_BYTES"
    - path: apps/backend/src/lms/media/video-upload.ts
      provides: "payload schemas, dedupe keys, registerVideoUploadTrigger, createVideoUploadHandler, createVideoDeleteHandler"
    - path: apps/backend/src/platform/files/private-local-provider.ts
      provides: "openPrivateLocalStream: ranged streaming read of a Media Library file"
    - path: apps/backend/src/platform/files/send-stored-file.ts
      provides: "openSignedRangeStream: ranged streaming read through a signed S3 URL"
    - path: apps/backend/src/middlewares/lms-video-upload-body.ts
      provides: "route-scoped 500 MiB multipart parser for the admin Media Library video upload"
    - path: docs/migration/lms/VIDEO-UPLOAD.md
      provides: "operator note: plan, scopes, env vars, flow, retry, limits, live check"
  key_links:
    - from: apps/backend/src/index.ts
      to: apps/backend/src/lms/media/video-upload.ts
      via: "composeProductionJobs([... createVideoUploadHandler(strapi), createVideoDeleteHandler(strapi)]) and registerVideoUploadTrigger(strapi) after registerLmsModel(strapi)"
    - from: apps/backend/src/lms/media/video-upload.ts
      to: apps/backend/src/lms/media/vimeo-upload.ts
      via: "createVimeoUploadClient(strapi.config.get('lms.videoProvider'), transport)"
    - from: apps/backend/src/lms/media/video-upload.ts
      to: apps/backend/src/platform/files/private-local-provider.ts
      via: "openPrivateLocalStream (local) / openSignedRangeStream in send-stored-file.ts (s3)"
    - from: apps/backend/config/middlewares.ts
      to: apps/backend/src/middlewares/lms-video-upload-body.ts
      via: "'global::lms-video-upload-body' before strapi::body; restored by global::lms-authoring-body-restore"
    - from: apps/backend/config/lms.ts
      to: apps/backend/src/lms/media/playback.ts
      via: "same lms.videoProvider key the existing playback reads"
---

<objective>
An admin can attach a video file (up to 500 MiB) to an LMS Class Recording or Homework Video in the Strapi admin, and a background LMS job uploads it to Vimeo and makes it playable through the existing playback route. Replacing the video and deleting the record clean up Vimeo. Implements locked decisions D-01 (flow), D-02 (500 MiB with streaming reads), D-03 (fetch and tus, no SDK; privacy) and D-04 (server-only credentials through config).

Purpose: playback (`apps/backend/src/lms/media/playback.ts`) already serves READY videos, but nothing fills `videoProviderId`. This adds the missing provider upload flow without new dependencies, schema changes or new API operations.
Output: Vimeo client, job handlers and trigger, streaming storage reads, a route-scoped upload body limit, config and env wiring, tests, a contract-gap amendment and an operator note.

Decision map (from the quick-task brief, numbered in order): D-01 = flow (save enqueues; job uploads, writes READY or FAILED; replacement and deletion clean up). D-02 = 500 MiB limit, scoped to the video upload path, with streaming reads. D-03 = no `vimeo` SDK; fetch and tus; privacy and embed choice. D-04 = credentials through `lms.videoProvider` config from env, disabled by default, never logged.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@AGENTS.md
@.planning/PROJECT.md
@.planning/workstreams/lms/STATE.md

Read before coding. Each is the pattern a task copies:
@apps/backend/src/lms/media/video-provider.ts
@apps/backend/src/lms/media/playback.ts
@apps/backend/src/lms/writing/feedback-handler.ts
@apps/backend/src/lms/writing/feedback-payload.ts
@apps/backend/src/platform/jobs/registry.ts
@apps/backend/src/platform/jobs/runner.ts
@apps/backend/src/platform/files/private-local-provider.ts
@apps/backend/src/middlewares/lms-authoring-body.ts

Reference implementation, for behaviour only. Do not copy its SDK, console logging or temp-file staging:
/Users/vanbui/src/test/src-test/edalas-dylan/apps/backend/src/services/vimeo-upload.ts
/Users/vanbui/src/test/src-test/edalas-dylan/apps/backend/src/subscribers/vimeo-lifecycle.ts

Facts the planner verified (2026-11-19, Strapi 5.51, Node 24):
- Both content types have `draftAndPublish: false`, private `videoFile` media (videos), `videoProviderId`, `videoEmbedUrl`, `videoThumbnailUrl`, `videoDuration`, `uploadDate`, and `uploadStatus` PENDING|UPLOADING|READY|FAILED. UIDs `LMS_CLASS_RECORDING_UID` and `LMS_HOMEWORK_VIDEO_UID` are exported from `apps/backend/src/lms/model/content.ts`. No schema change is made.
- Admin Media Library files keep the upload plugin's own key form (`PLUGIN_KEY_PATTERN` in `apps/backend/src/platform/files/private-local-provider.ts`), not the `lms/` namespace. Local files live under the private storage directory (`readPrivateStorageConfig`, falling back to `PRIVATE_DEFAULT_LOCAL_DIR` as in `apps/backend/src/platform/files/register-storage.ts`). On S3 the files are read through the configured upload provider's `getSignedUrl`. `createPrivateFileStorage(...).read` buffers the whole file and refuses non-`lms/` keys, so it cannot serve this path.
- The admin Media Library upload is `POST /upload` (`@strapi/upload` admin route `path: '/'`, handler `admin-upload.upload`), and the admin fetch client sends `Authorization: Bearer`.
- `apps/backend/tests/administration.unit.test.ts` and `apps/backend/tests/iam-scim-boundary.unit.test.ts` pin the global `strapi::body` limits (52_428_800 per file, 262_144_000 total) for CSRM ADMIN-04 and IAM. The global limit therefore must not change. Precedents for a dedicated, route-scoped parser: `strapi.middleware("strapi::body")(...)` in `apps/backend/src/middlewares/scim-boundary.ts`, and the empty-replay plus restore hand-off in `apps/backend/src/middlewares/lms-authoring-body.ts`.
- Job runner: an attempt lasts `min(IDAMBOX_JOB_ATTEMPT_MS (default 30000), handler.attemptMs)` and `defineJobHandler` caps `attemptMs` at 300000. Claiming increments `attempts`, so `job.attempts >= job.maxAttempts` marks the final attempt. Enqueue goes through `productionJobsFor(strapi)` and `createJobRunner(strapi, readJobRunnerConfig(), registry).enqueue(input, trx)`, as in `apps/backend/src/lms/writing/feedback-intent.ts`. Job types are unique across applications. The IAM type is `keycloak-sync`.
- No file in `apps/backend/config` sets `lms.videoProvider`, so playback is disabled today.

Validation scope: targeted. This plan runs the compiled test files it adds or affects, plus one Strapi-booting integration test as a boot regression. The full backend suite is not run (`.planning/PROJECT.md`, "The shared backend").
</context>

<tasks>

<task type="tracer">
  <name>Task 1: End-to-end slice: admin saves a video, the job uploads it to Vimeo by tus, and the record becomes READY (local storage, single attempt)</name>
  <files>apps/backend/config/lms.ts, apps/backend/src/platform/files/private-local-provider.ts, apps/backend/src/lms/media/vimeo-upload.ts, apps/backend/src/lms/media/video-upload.ts, apps/backend/src/index.ts, apps/backend/tests/lms-video-upload.unit.test.ts</files>
  <action>
Wire one path through every layer. This task covers local storage and an upload that finishes inside one attempt. Task 2 in this plan adds slicing, S3, failure, retry, replacement and deletion.

1. Config (D-04). Create `apps/backend/config/lms.ts`, typed like `apps/backend/config/middlewares.ts` (`Core.Config.Shared.ConfigParams`). Its default export returns `videoProvider: { enabled: env.bool("LMS_VIDEO_PROVIDER_ENABLED", false), accessToken: env("LMS_VIMEO_ACCESS_TOKEN", ""), privacyView: env("LMS_VIMEO_PRIVACY_VIEW", "disable") }`. Existing playback already reads this key (`playback.ts`), so one token now enables both upload and playback. Do not modify `video-provider.ts`.

2. Streaming local read (D-02). In `apps/backend/src/platform/files/private-local-provider.ts`, add the export `openPrivateLocalStream(directory, file: { hash, ext }, options: { start: number; maxBytes: number })`, which resolves to `{ size, body }`:
   - Locate the file with the existing `storedName` key refusal and the root join.
   - Open read-only, `stat` the handle, require `isFile()` and `size <= maxBytes`, and require `0 <= start <= size`.
   - Return `handle.createReadStream({ start, highWaterMark: 1_048_576, autoClose: true })`. Never allocate a whole-file Buffer.
   - On failure, throw `PrivateStorageError` (import from `./namespace`): `STORAGE_FILE_MISSING` for ENOENT, `STORAGE_KEY_INVALID` for a refused key, `STORAGE_READ_FAILED` otherwise. No path or key may appear in the error.
   - Leave the existing provider methods unchanged.

3. Vimeo client (D-03, D-04). Create `apps/backend/src/lms/media/vimeo-upload.ts` with the following.
   - Constants: `VIDEO_UPLOAD_MAX_BYTES = 524_288_000`, `VIDEO_UPLOAD_CHUNK_BYTES = 8_388_608`, `VIMEO_API_ORIGIN = "https://api.vimeo.com"`, `VIMEO_API_TIMEOUT_MS = 10_000`.
   - Type `VideoUploadConfiguration = VideoProviderConfiguration & { privacyView?: "disable" | "unlisted" }`.
   - `videoUploadConfigured(config)`: requires `enabled === true`, a non-blank token with no CR/LF (the same rule as `createVideoProvider`), and `privacyView` absent, `disable` or `unlisted`.
   - `VimeoUploadError extends Error` with a closed `code` and a `permanent` flag. Codes: `VIMEO_UNAVAILABLE`, `VIMEO_REJECTED` (permanent: 400, 401, 403, 413 or 422 from the API), `VIMEO_FAILED` (transient: network, timeout, 408, 429, 5xx), `VIMEO_RESPONSE_INVALID`, `VIMEO_UPLOAD_LINK_INVALID`, `VIMEO_OFFSET_CONFLICT`. The message is the code only.

   `createVimeoUploadClient(config, transport = globalThis.fetch)` returns:
   - `create({ name, size, description? }, signal)`: POST `${VIMEO_API_ORIGIN}/me/videos?fields=uri,upload.upload_link` with a JSON body.
     - Body: `upload: { approach: "tus", size: String(size) }`, `name` (title, at most 128 characters), an optional `description`, and `privacy: { view, embed: "private", download: false, add: false, comments: "nobody" }`.
     - `view` is the configured `privacyView`, `disable` by default.
     - Why D-03 chooses `disable` with no embedding: LMS playback uses only the API `files` MP4 links, and `safeVideoUrl` refuses embeds. The reference's embed whitelist, domain whitelisting and embed button settings are therefore not applied: embedding is off, and those settings cannot affect direct-MP4 playback. `LMS_VIMEO_PRIVACY_VIEW=unlisted` is the documented fallback.
     - Parse `uri` exactly against `^/videos/([0-9]{1,20})$`. Return `{ providerId, uploadLink }`.
   - `uploadState(providerId, signal)`: GET `/videos/{id}?fields=upload.status,upload.upload_link`, returning `{ status, uploadLink? }`. Later slices re-fetch the link from here, so it is never persisted.
   - `offset(uploadLink, signal)`: HEAD with `Tus-Resumable: 1.0.0`. Require 200 and a decimal `Upload-Offset`.
   - `patch(uploadLink, offset, chunk, signal)`: PATCH with `Tus-Resumable: 1.0.0`, `Upload-Offset`, `Content-Type: application/offset+octet-stream` and the chunk as the body. Require 204 and a returned `Upload-Offset` equal to `offset + chunk.byteLength`. A 409 is `VIMEO_OFFSET_CONFLICT`.
   - `details(providerId, signal)`: GET `?fields=duration,pictures.sizes.link`. Take the largest picture link that passes `safeVideoUrl` (import it from `video-provider.ts`), and a duration that is a safe non-negative integer.

   Rules for every client call:
   - Accept header `application/vnd.vimeo.*+json;version=3.4` and `redirect: "error"`.
   - API calls use `AbortSignal.any([signal, AbortSignal.timeout(VIMEO_API_TIMEOUT_MS)])`. PATCH uses the attempt signal only.
   - Read JSON bodies with a 256 KiB bound: copy the bounded reader pattern of `video-provider.ts` and use `VIDEO_RESPONSE_MAX_BYTES`.
   - The Bearer token is sent only to URLs on `VIMEO_API_ORIGIN`. HEAD and PATCH to the tus host carry no authorization header.
   - An upload link must be https with no userinfo or port, a hostname of `vimeo.com` or ending in `.vimeo.com`, and at most 2048 characters. Otherwise throw `VIMEO_UPLOAD_LINK_INVALID`.
   - Errors never include a URL, token, link, status text or response body.

4. Job and trigger (D-01). Create `apps/backend/src/lms/media/video-upload.ts`.

   Constants and payload:
   - `VIDEO_UPLOAD_JOB = { application: "lms", type: "video-upload", payloadVersion: 1 }` (frozen) and `VIDEO_UPLOAD_ATTEMPT_MS = 300_000`.
   - Target map: `class-recording` to `LMS_CLASS_RECORDING_UID`, `homework-video` to `LMS_HOMEWORK_VIDEO_UID`.
   - zod `strictObject` payload: `target` (enum), `documentId` (`^[a-z0-9]{24}$`), `fileId` (integer 1..2_147_483_647), `previousProviderId` (`^[0-9]{1,20}$` or null), optional `providerId` (same pattern), `slice` (integer 0..10_000), `stalls` (integer 0..3), optional `retry` (`^[a-f0-9]{16}$`).
   - The parser object refuses with `JOB_PAYLOAD_SCHEMA_INVALID`, exactly as `writingFeedbackPayloadParser` does.

   `videoUploadDedupeKey(payload)`:
   - Slice 0: `video-upload:{target}:{documentId}:{fileId}`, plus `:retry:{retry}` when `retry` is present. This is the D-01 dedupe on content type, documentId and file id.
   - Slice 1 or later: `video-upload:{target}:{documentId}:{fileId}:{providerId}:{slice}`.

   `registerVideoUploadTrigger(strapi, deps?: { enqueue? })` registers `strapi.documents.use` for the two UIDs, actions create and update. It wraps the write in `strapi.db.transaction(async ({ trx }) => ...)`:
   - For an update, read the row before the write with `db.query(uid).findOne({ where: { documentId }, populate: { videoFile: true } })`.
   - `await next()`, then re-read the row by the result's documentId.
   - If the row after the write has a `videoFile` id different from the row before it, do two things in the same transaction. First, set `uploadStatus: "PENDING"` with `db.query(uid).update` (not the Document Service, to avoid re-entry). Second, enqueue a slice-0 payload. Its `previousProviderId` is the earlier row's `videoProviderId` if that matches the digit pattern, otherwise null.
   - The save makes no Vimeo call and reads no storage (D-01).
   - Default enqueue: `productionJobsFor(strapi)` registry, then `createJobRunner(strapi, readJobRunnerConfig(), registry).enqueue(input, trx)`. If that is unavailable, throw `LmsDomainError("LMS_VIDEO_UPLOAD_UNAVAILABLE", ...)` so the save rolls back.

   `createVideoUploadHandler(strapi, environment = process.env, deps: { transport?, openFile?, enqueue?, chunkBytes?, now? })` uses `defineJobHandler`:
   - `attemptMs` is `VIDEO_UPLOAD_ATTEMPT_MS`. Eligibility is `isApplicationEnabled("lms", environment)` and `videoUploadConfigured` of the config, read once from `strapi.config.get("lms.videoProvider")`.
   - First, require `job.application`, `type` and `dedupeKey` to match the payload; otherwise throw `LMS_VIDEO_UPLOAD_JOB_MISMATCH`.
   - Load the record with its `videoFile` populated. If the record is missing, its `videoFile` id differs from `fileId`, or its status is not PENDING or UPLOADING, return without writing. Task 2 adds the partial-upload cleanup.
   - Require the file's mime type to start with `video/`.
   - Default `openFile`, local branch: the directory comes from `readPrivateStorageConfig(process.env, { appRoot, publicDirectory })` when its kind is local, otherwise from `PRIVATE_DEFAULT_LOCAL_DIR` under the app root, as in `register-storage.ts`. Require `plugin::upload.provider` to be `local` and the file row's `provider` to match. Then call `openPrivateLocalStream(dir, file, { start, maxBytes: VIDEO_UPLOAD_MAX_BYTES })`.

   Slice 0:
   - Open at 0 to learn the byte size, then destroy the stream. Require a size from 1 to `VIDEO_UPLOAD_MAX_BYTES`.
   - Call `create` with the record's title and description.
   - Write `uploadStatus: "UPLOADING"` with `strapi.documents(uid).update({ documentId, data })`.
   - Enqueue slice 1 carrying `providerId`, then return. The Vimeo id is persisted in the continuation payload before any byte moves, so a retry never creates a second Vimeo video.

   Slice 1 or later:
   - Call `uploadState`. If `complete`, finalize.
   - Otherwise call `offset`, open the stream at that offset, fill buffers of `deps.chunkBytes ?? VIDEO_UPLOAD_CHUNK_BYTES` from the stream, and `patch` them in sequence until the offset equals the size. Then finalize.

   Finalize:
   - Call `details`. If it fails, leave thumbnail and duration absent.
   - In a transaction, re-read the row. Only if it still has this `fileId` and is UPLOADING, write with the Document Service: `videoProviderId`, `videoThumbnailUrl` (or null), `videoDuration` (or null), `uploadDate` (now, as an ISO string), `uploadStatus: "READY"`, `videoFile: null`.
   - Leave `videoEmbedUrl` untouched; playback never uses embeds.
   - After the commit, remove the staging file through `strapi.plugin("upload").service("upload").remove(fileRow)`. This is best-effort: a failure logs a code only.

   Logging: one info line per attempt, of the form `lms.video-upload outcome=<...> slice=<n>` plus a code. Never log a token, link, hash, file name or provider metadata.

5. Wiring. In `apps/backend/src/index.ts`:
   - Add `createVideoUploadHandler(strapi)` to the `composeProductionJobs` list.
   - Call `registerVideoUploadTrigger(strapi)` in `register()` immediately after `registerLmsModel(strapi)`, so the LMS rules middleware wraps it and turns `LmsDomainError` into a ValidationError.
   - Confirm in the installed `@strapi/core` document-service middleware manager that middlewares run in registration order (first registered is outermost) and record the result in the SUMMARY. If the order is the reverse, translate errors in the trigger itself using the same `validationError` path.

6. Test. Create `apps/backend/tests/lms-video-upload.unit.test.ts` with node:test and no network.
   - Fakes:
     - Strapi: captures `documents.use`; `documents(uid).update` writes to in-memory rows; in-memory `db.query(uid).findOne/update`; `db.transaction(cb)` calls `cb({ trx: {} })`; a spy on `plugin("upload").service("upload").remove`; `config.get`; and a log spy.
     - Vimeo transport that records every request and implements the tus semantics, accumulating the PATCH bytes.
   - A temp directory holds a 20-byte `.mp4` under a key in the plugin form. Use `chunkBytes` 8.
   - Flow:
     - Invoke the captured middleware for an update that attaches the file. The row becomes PENDING, exactly one job is captured with the slice-0 key and `previousProviderId`, and the transport sees zero calls during the save.
     - Run the handler, through `prepare` with a fake job context (attempts 1, maxAttempts 10, leaseOwner, far deadline), for slice 0. The POST body has approach tus, size `"20"`, view `disable` and embed `private`. The row is UPLOADING and the slice-1 job is captured.
     - Run slice 1. A HEAD is followed by PATCHes at offsets 0, 8 and 16, and the accumulated bytes equal the file. The row is READY with providerId, thumbnail, duration, uploadDate and `videoFile` null. `remove` is called once.
   - Security assertions: the authorization header appears only on api.vimeo.com requests. No log line or thrown message contains the token, the upload link or the file hash. The captured job payloads contain neither the token nor the link.
   - Further cases:
     - A payload with an extra key is refused with `JOB_PAYLOAD_SCHEMA_INVALID`.
     - The handler is ineligible when `lms.videoProvider.enabled` is false.
     - `openPrivateLocalStream` with `start` 12 yields the last 8 bytes, refuses a size above `maxBytes`, and refuses a key with a path separator.
  </action>
  <verify>
    <automated>pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-video-upload.unit.test.js</automated>
    <automated>grep -c "createVideoUploadHandler" apps/backend/src/index.ts  [HEAD=0 EXPECT>=1]</automated>
  </verify>
  <done>
- The compiled `lms-video-upload.unit.test.js` passes.
- In that test, a save with a new file yields PENDING and one job with no Vimeo call. The slice-0 and slice-1 job runs then move exactly the file's bytes by tus and leave the record READY with the staging file removed.
- The token appears only on api.vimeo.com requests and never in logs or payloads.
- `index.ts` registers the handler and the trigger.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Long, failed, retried, replaced and deleted videos: slices, resume, S3 range reads, FAILED and cleanup jobs</name>
  <files>apps/backend/src/platform/files/send-stored-file.ts, apps/backend/src/lms/media/vimeo-upload.ts, apps/backend/src/lms/media/video-upload.ts, apps/backend/src/index.ts, apps/backend/tests/lms-video-upload.unit.test.ts, apps/backend/tests/platform-storage-stream.unit.test.ts</files>
  <behavior>
    - Deadline: with a deadline that leaves time for only one 8-byte chunk, slice 1 PATCHes one chunk and enqueues slice 2 with stalls 0. Slice 2 resumes at the HEAD offset, with the stream opened at that offset, and finishes READY.
    - Stall: three consecutive slices with no offset progress, then a fourth, give FAILED with code `VIMEO_UPLOAD_STALLED`, and the job returns without throwing.
    - A PATCH 409 is followed by one re-HEAD, and the upload continues from the reported offset.
    - Permanent error: a 401 on create gives FAILED. `videoFile` and `videoProviderId` are unchanged, the handler returns normally, and there is no retry.
    - Transient error: a 503 on a non-final attempt makes the handler throw and leaves the record UPLOADING. On the final attempt (attempts equals maxAttempts), the record becomes FAILED, an `lms/video-delete` job is enqueued for the partial providerId, and the handler throws.
    - Retry: if the admin saves with the same file, where the earlier status is FAILED and the new status is PENDING, a new slice-0 job is enqueued whose dedupe key ends in `:retry:` plus 16 hex characters. A save with the same file while the status is PENDING enqueues nothing.
    - Stale job: if the file was replaced or removed while the job ran, the record is not written, and a `video-delete` job is enqueued for the job's partial providerId.
    - Replacement: the `video-delete` job for `previousProviderId` is enqueued in the same transaction as the READY write, and never earlier.
    - Record delete: deleting a record with `videoProviderId` enqueues a `video-delete` job. If no jobs registry exists, the delete still succeeds and one sanitized warning is logged.
    - Delete handler: a 204 or 404 from Vimeo completes the job. A providerId still referenced by any row of either content type gives no DELETE call. A 5xx throws. A 401 logs a code and returns.
    - S3: `openSignedRangeStream` parses a 206 with `Content-Range: bytes 8-19/20`, accepts a 200 only when start is 0, and refuses a total above maxBytes, a mismatched range start, an http URL or a URL without `X-Amz-Signature`. It consumes the body lazily.
  </behavior>
  <action>
1. Signed range stream (D-02). In `apps/backend/src/platform/files/send-stored-file.ts`, add `openSignedRangeStream({ url, start, maxBytes, http, signal })`, resolving to `{ size, body, cancel }`.
   - Factor the existing signed-URL checks of `createSignedPrivateReader` (X-Amz-Signature present, https) into one internal helper that both functions use. Do not change `createSignedPrivateReader`'s behaviour.
   - GET with `range: bytes={start}-` and `redirect: "error"`.
   - Accept a 206 whose `Content-Range` start equals `start` and whose total is at most `maxBytes`. Accept a 200 only when start is 0 and `Content-Length` is at most `maxBytes`.
   - Return the response body as the async iterable. Never buffer it.
   - Any other response cancels the body and throws `PrivateStorageError("STORAGE_READ_FAILED")`.

2. S3 branch of the default `openFile` in `apps/backend/src/lms/media/video-upload.ts`. When `plugin::upload.provider` is `aws-s3` and private storage is of kind s3:
   - Get the URL from `strapi.plugin("upload").provider.getSignedUrl(fileRow)`. This is the Media Library's own configured provider and root, unlike the `lms/`-namespace signer in `file-owners.ts`.
   - Then call `openSignedRangeStream` with `http: fetch`.
   - Any other provider setup throws the transient code `LMS_VIDEO_SOURCE_UNAVAILABLE`.

3. Slices (D-03).
   - Before each PATCH, require `deadline - now()` to be at least `max(5_000, 1.5 × the previous chunk's duration)`.
   - If there is not enough time, cancel the stream and enqueue `slice + 1`. Set `stalls` to 0 if the offset advanced in this slice, otherwise to `stalls + 1`. If that would exceed 3, fail permanently with `VIMEO_UPLOAD_STALLED`.
   - On a 409 from PATCH, re-HEAD once and reopen the stream at the reported offset. A second conflict in the same slice is transient.
   - The runner caps an attempt at `min(IDAMBOX_JOB_ATTEMPT_MS, VIDEO_UPLOAD_ATTEMPT_MS)` (default 30 s). A 500 MiB upload therefore moves in slices interleaved with other jobs, and no runner setting changes.

4. Failure (D-01).
   - Permanent failures are `VimeoUploadError.permanent`, a non-`video/` mime type, a size of 0 or above `VIDEO_UPLOAD_MAX_BYTES`, a provider mismatch, or a stall. On one, call `markFailed` and return normally.
   - Transient errors are rethrown. On the final attempt (`job.attempts >= job.maxAttempts`), call `markFailed` first, then rethrow.
   - `markFailed` runs in a transaction. It re-reads the row; if the row still has this `fileId` and is PENDING or UPLOADING, it writes `uploadStatus: "FAILED"` through the Document Service. `videoFile` and `videoProviderId` are left untouched, so the file is retained for a retry. It then enqueues `video-delete` for `payload.providerId` when one is present.

5. Retry. The trigger also enqueues when the file is unchanged, the earlier status is FAILED and the new status is PENDING (the admin sets PENDING and saves). That payload carries `retry` (16 random hex characters) and `previousProviderId` from the earlier row.

6. Stale and replacement.
   - The stale guard enqueues `video-delete` for `payload.providerId` when one is present.
   - Finalize enqueues `video-delete` for `previousProviderId`, when it is set and differs from `providerId`, inside the READY-write transaction. The old video is thus deleted only after the new one is READY (D-01).

7. Deletion (D-01).
   - Client: add `remove(providerId, signal)` to `vimeo-upload.ts`, a DELETE to `/videos/{id}`. A 204 returns `deleted`, a 404 returns `missing`, a 401 or 403 is permanent, anything else is transient.
   - Job: `VIDEO_DELETE_JOB = { application: "lms", type: "video-delete", payloadVersion: 1 }`. The payload is a strict `{ providerId }` and the dedupe key is `video-delete:{providerId}`.
   - Handler: `createVideoDeleteHandler(strapi, environment, deps)`, with the same eligibility as upload. It first skips the call if any row of either content type has this `videoProviderId` (a clone, or a still-current video). A permanent error logs its code and returns; a transient error throws, so the runner retries best-effort.
   - Register it in the `composeProductionJobs` list in `apps/backend/src/index.ts`.
   - Trigger: handle action `delete`. Read the row before `next()`. After it, enqueue `video-delete` in the same transaction when the row's `videoProviderId` is valid. If the registry is unavailable, log one sanitized warning and let the delete proceed.

8. Tests.
   - Extend `apps/backend/tests/lms-video-upload.unit.test.ts` with every behaviour above. Use an injected `now` and a short deadline for the slice cases, and order-recording fakes to prove the READY write comes before the replacement delete.
   - Create `apps/backend/tests/platform-storage-stream.unit.test.ts` for `openSignedRangeStream` (fake `http`) and for `openPrivateLocalStream`: a missing file gives `STORAGE_FILE_MISSING`, and the start offset is honoured.
  </action>
  <verify>
    <automated>pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-video-upload.unit.test.js .tmp/tests-dist/tests/platform-storage-stream.unit.test.js</automated>
    <automated>grep -c "createVideoDeleteHandler" apps/backend/src/index.ts  [HEAD=0 EXPECT>=1]</automated>
  </verify>
  <done>
- Both compiled test files pass, covering slicing and resume, stall, conflict, permanent, transient and final-attempt failures, retry, stale-job cleanup, delete after READY on replacement, the record-delete job, the delete handler's reference check, and S3 range parsing and refusals.
- `index.ts` registers both handlers.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Admins can upload a video of up to 500 MiB to the Media Library while every other request keeps its limits; operator docs and contract-gap amendment</name>
  <files>apps/backend/src/middlewares/lms-video-upload-body.ts, apps/backend/config/middlewares.ts, apps/backend/tests/lms-video-upload-body.unit.test.ts, apps/backend/.env.example, docs/contract-gaps/lms-endpoint-scope-media.md, docs/migration/lms/VIDEO-UPLOAD.md</files>
  <behavior>
    - LMS on, POST /upload with a Bearer header and one 62_914_560-byte `video/mp4` part plus a `fileInfo` field: the route sees one file of that size with mimetype video/mp4, and the field. The temp file is gone after the response.
    - The same request with LMS off gets 413 from the unchanged global parser.
    - LMS on, a 60 MiB `application/pdf` part to /upload: 413.
    - Declared Content-Length above 525_336_576 on /upload: 413 without reading the body.
    - A 60 MiB video to any other path, for example `/api/v1/csrm/attachments`: 413, as before.
    - No Authorization header: 413, as before.
    - A 1 KiB upload to /upload is parsed by `strapi::body` exactly as before; the dedicated parser is not used.
  </behavior>
  <action>
1. Middleware (D-02). Create `apps/backend/src/middlewares/lms-video-upload-body.ts`, a factory `(config, { strapi })`.
   - Once, at construction, build `strapi.middleware("strapi::body")({ formLimit: "6mb", formidable: { maxFileSize: VIDEO_UPLOAD_MAX_BYTES, maxTotalFileSize: VIDEO_UPLOAD_MAX_BYTES } }, { strapi })`, as `scim-boundary.ts` does. Import `VIDEO_UPLOAD_MAX_BYTES` from `apps/backend/src/lms/media/vimeo-upload.ts`.
   - A request uses this parser only when all of these hold:
     - `isApplicationEnabled("lms")`;
     - method POST;
     - the path, lowercased with any trailing slash removed, is `/upload`;
     - the content type is `multipart/form-data`;
     - an Authorization header is present;
     - the declared Content-Length is above 52_428_800.
   - Every other request, including one with no declared length, calls `next()` untouched.
   - A declared length above `VIDEO_UPLOAD_MAX_BYTES + 1_048_576` gets a 413 in the same envelope shape `lms-authoring-body.ts` uses, followed by `ctx.req.resume()`.
   - Otherwise, parse with the dedicated parser. Inside its `next`:
     - Every parsed file over 52_428_800 bytes must have a mimetype starting with `video/`, or the response is 413. The parser's own cleanup removes temp files.
     - Hand off to `strapi::body` exactly as `lms-authoring-body.ts` does: an empty, untyped replay request, with `{ body, req }` stashed under the exported `AUTHORING_BODY` symbol so the existing `global::lms-authoring-body-restore` restores it.
     - If the test shows the real parser drops `ctx.request.files` on the replay, add an optional `files` field to the stash and restore it in `apps/backend/src/middlewares/lms-authoring-body-restore.ts`. That file is listed in frontmatter `files_modified` for this case only.
   - Why route-scoped: `strapi::body` has one global formidable configuration and no per-route limit, and CSRM ADMIN-04 and the IAM tests pin the global limits. The global limits are therefore not raised; only this LMS-gated admin route gets the larger parser. Record this reason in the file's header comment and in the SUMMARY.
   - In `apps/backend/config/middlewares.ts`, insert `'global::lms-video-upload-body'` immediately after `'global::lms-authoring-body'`. Leave the `strapi::body` entry unchanged.

2. Test. Create `apps/backend/tests/lms-video-upload-body.unit.test.ts`.
   - Build a Koa app the way `apps/backend/tests/iam-scim-boundary.unit.test.ts` does: the real Strapi body factory from `@strapi/core` `dist/middlewares/body.js`, a fake strapi whose `middleware("strapi::body")` returns that factory, and the chain lms-video-upload-body, then `strapi::body` with the production config, then lms-authoring-body-restore, then an echo route.
   - Toggle `IDAMBOX_APP_LMS_ENABLED` per case and restore it afterwards.
   - Cover every behaviour above.

3. Env documentation (D-04). In `apps/backend/.env.example`, add commented lines to the LMS block:
   - `# LMS_VIDEO_PROVIDER_ENABLED=false`
   - `# LMS_VIMEO_ACCESS_TOKEN=` (the comment lists the scopes: public, private, video_files, upload, edit, delete)
   - `# LMS_VIMEO_PRIVACY_VIEW=disable` (disable or unlisted)
   Each gets a one-line comment. No value is real.

4. Contract-gap amendment. Append a section to `docs/contract-gaps/lms-endpoint-scope-media.md` titled `## Amendment 2026-11-19 (quick task 261119-cxl): Vimeo upload for recordings and homework videos`. Leave the historical Task 2 line in place. The section states:
   - its "No provider upload/import/admin flow" scope is superseded by an admin-only upload flow, which the operator requested in this quick task;
   - there is no OpenAPI operation, schema, content-type field, grant or catalogue change;
   - the affected workstream is lms. csrm and iam are NO_CHANGE. The shared-backend touch points are a route-scoped middleware gated on LMS, the job types `lms/video-upload` and `lms/video-delete`, and `config/lms.ts`;
   - a summary of D-01 to D-04.

5. Operator note. Create `docs/migration/lms/VIDEO-UPLOAD.md`, about 60 lines. Cover:
   - the Vimeo plan with API file access and the token scopes;
   - the env vars;
   - the flow and statuses (PENDING, UPLOADING, READY, FAILED);
   - retrying by setting PENDING and saving;
   - replacement and deletion behaviour;
   - the 500 MiB limit and the only route it applies to;
   - slicing, and the optional raise of `IDAMBOX_JOB_ATTEMPT_MS`, which requires `IDAMBOX_JOB_LEASE_MS` of at least attemptMs + attemptMs/4;
   - the privacy choice, with `unlisted` as the fallback;
   - that Vimeo transcodes after READY, so playback returns 503 until the MP4 files exist;
   - a live check: attach a small MP4, wait for READY, play it as a Student, replace it, delete it;
   - that nothing logs secrets.
   Use repo-relative paths only.
  </action>
  <verify>
    <automated>pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-video-upload-body.unit.test.js .tmp/tests-dist/tests/administration.unit.test.js .tmp/tests-dist/tests/iam-scim-boundary.unit.test.js .tmp/tests-dist/tests/iam-scim-seed-defaults.unit.test.js .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js</automated>
    <automated>grep -c "lms-video-upload-body" apps/backend/config/middlewares.ts  [HEAD=0 EXPECT==1]</automated>
    <automated>grep -c "LMS_VIMEO_ACCESS_TOKEN" apps/backend/.env.example  [HEAD=0 EXPECT>=1]</automated>
    <automated>grep -c "261119-cxl" docs/contract-gaps/lms-endpoint-scope-media.md  [HEAD=0 EXPECT>=1]</automated>
    <automated>ls docs/migration/lms | grep -c "^VIDEO-UPLOAD.md$"  [HEAD=0 EXPECT==1]</automated>
  </verify>
  <done>
- The new body test passes.
- The tests pinning the global limits and middleware order (administration, iam-scim-boundary) still pass unchanged, as do the env-example test and the Strapi-booting media integration test, which serves as the boot regression for `config/lms.ts`, the middleware entry, handler registration and the trigger.
- The docs and the amendment exist.
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| admin browser to Strapi `POST /upload` | Multipart bodies of up to 500 MiB are parsed before admin authentication runs |
| job worker to api.vimeo.com | Bearer token with upload, edit and delete scopes |
| job worker to Vimeo tus host | The upload link is a capability URL that Vimeo supplies |
| job worker to private storage (local disk, signed S3 URL) | Range reads of Media Library objects |
| Vimeo responses to LMS records | Provider id, thumbnail URL and duration are written to the DB and later served |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-cxl-01 | Information disclosure | vimeo-upload.ts, video-upload.ts logging | high | mitigate | The token comes only from `lms.videoProvider` and is sent only to `https://api.vimeo.com`, never to the tus host. Errors carry closed codes only. Tests assert no log, error or payload contains the token |
| T-cxl-02 | Information disclosure | tus upload link | medium | mitigate | The link is never persisted or logged and is re-fetched through `uploadState` each slice. Its host is allow-listed to https `*.vimeo.com` with no userinfo or port |
| T-cxl-03 | Denial of service | lms-video-upload-body.ts | high | mitigate | The large parser applies only with LMS on, POST `/upload`, an Authorization header, multipart, and a declared length within 500 MiB + 1 MiB. Any file over 50 MiB must be `video/*`. Every other request keeps the pinned global limits. Temp files are removed by the parser and by `csrm-multipart-cleanup` |
| T-cxl-04 | Denial of service | storage reads and JSON bodies | medium | mitigate | Ranged streams use 8 MiB chunk buffers and never a whole-file Buffer. Vimeo JSON is bounded to 256 KiB. Size is capped at `VIDEO_UPLOAD_MAX_BYTES` |
| T-cxl-05 | Tampering | Vimeo-supplied URLs | medium | mitigate | `redirect: "error"` everywhere. Thumbnails pass `safeVideoUrl`. The upload-link host is allow-listed. The provider id must match `^[0-9]{1,20}$` |
| T-cxl-06 | Tampering | stale or concurrent jobs | medium | mitigate | The finalize and markFailed transactions re-check `fileId` and status before writing. Dedupe keys cover content type, documentId and fileId. An abandoned partial upload is deleted by a job |
| T-cxl-07 | Elevation of privilege | Vimeo video visibility | medium | mitigate | Privacy view `disable` with embed `private` by default. Playback is unchanged: READY plus class membership in `playback.ts` |
| T-cxl-08 | Tampering | video-delete handler | medium | mitigate | Skips the delete while any recording or homework-video row still references the id, which covers clones. Replacement deletes run only after READY |
| T-cxl-09 | Denial of service | job runner | low | mitigate | Uploads move in attempt-bounded slices as continuation jobs, so the IAM and writing jobs interleave. The stall limit is 3 slices |
| T-cxl-10 | Spoofing | signed S3 range URL | low | mitigate | Reuses the X-Amz-Signature and https checks of `createSignedPrivateReader`. Range start and total are validated |
| T-cxl-11 | Repudiation | upload outcomes | low | accept | One sanitized info line per attempt (outcome, slice, code). No audit-event change, because admin actions are already recorded by Strapi |
| T-cxl-SC | Tampering | npm/pnpm installs | high | mitigate | D-03 forbids new dependencies. `apps/backend/package.json` and `pnpm-lock.yaml` must be unchanged (see verification) |
</threat_model>

<verification>
Run from the repository root. Record the base before Task 1 with `BASE=$(git rev-parse HEAD)`.
1. Compile, then run the five compiled test files and the regressions from Task 3's verify command. Then run `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-video-upload.unit.test.js .tmp/tests-dist/tests/platform-storage-stream.unit.test.js`. Everything must pass.
2. `git diff --quiet "$BASE" -- apps/backend/package.json pnpm-lock.yaml apps/csrm`: no dependency change and no CSRM change (D-03 and the brief).
3. `git diff --quiet "$BASE" -- apps/backend/src/api docs/references/specification.json`: no schema, route or contract change.
4. Not run, because validation is targeted: the full backend suite, and the CSRM performance re-run that boot-path changes (`index.ts`, middleware list) usually trigger. List both in the SUMMARY as follow-ups for the next LMS gate.
</verification>

<success_criteria>
- Saving a recording or homework video with a new file sets PENDING and enqueues one job, and makes no remote call (D-01).
- The job uploads by tus with fetch from a streamed private file, in slices when needed, and ends READY with the staging file removed. Failures end FAILED with the file kept, and setting PENDING retries (D-01, D-02, D-03).
- The old Vimeo video is deleted only after the replacement is READY. Record deletion deletes the video best-effort (D-01).
- The admin Media Library accepts a video of up to 500 MiB only with LMS on. The global parser limits are unchanged and their pinning tests pass (D-02).
- Credentials are config-only, disabled by default, documented in `.env.example`, and never logged (D-04).
- No new dependency, schema or API change. The contract-gap amendment and the operator note exist.
</success_criteria>

<output>
Create `.planning/workstreams/lms/quick/261119-cxl-implement-the-vimeo-video-upload-functio/261119-cxl-SUMMARY.md` when done. Record:
- the document-middleware order you confirmed;
- whether `ctx.request.files` needed restoring;
- the exact test counts;
- the deferred full-suite and CSRM performance runs;
- the operator live check that is still pending (a real Vimeo upload has not been run).
</output>
