# LMS video upload to Vimeo

Quick task 261119-cxl. An administrator attaches a video file to an LMS Class Recording or Homework Video in the Strapi admin; a background job uploads it to Vimeo, and Students and Tutors then play it through the existing playback routes. Records: `docs/contract-gaps/lms-endpoint-scope-media.md` (amendment 2026-11-19). Code: `apps/backend/src/lms/media/vimeo-upload.ts`, `apps/backend/src/lms/media/video-upload.ts`, `apps/backend/src/middlewares/lms-video-upload-body.ts`.

## Vimeo account and token

- The plan must allow API uploads and API access to video files (direct MP4 links). Playback reads the `files` links; a plan without them returns 503 from playback for every video.
- Create a personal access token with the scopes `public`, `private`, `video_files`, `upload`, `edit` and `delete`.

## Settings

Set in the backend's process environment (never in a committed file):

| Variable | Default | Meaning |
| --- | --- | --- |
| `LMS_VIDEO_PROVIDER_ENABLED` | `false` | Turns on upload and playback. |
| `LMS_VIMEO_ACCESS_TOKEN` | empty | The token above. Server-only. |
| `LMS_VIMEO_PRIVACY_VIEW` | `disable` | `disable` (not viewable on vimeo.com) or `unlisted`. |

LMS itself must be on (`IDAMBOX_APP_LMS_ENABLED=true`). With the provider off, saves still set PENDING and enqueue; the jobs wait without using attempts until the provider is configured.

## Flow and statuses

1. The admin uploads the video to the Media Library and attaches it as the record's video file, then saves. The record becomes **PENDING** and one `lms/video-upload` job is queued. The save makes no Vimeo request.
2. The job creates the Vimeo upload (**UPLOADING**). The Vimeo id is kept only in the next job's payload; the upload link is never stored.
3. Following jobs send the bytes. When all bytes are in, the record becomes **READY** with the Vimeo id, upload date, and the thumbnail and duration when Vimeo reports them. The staging Media Library file is removed.
4. On a failure Vimeo or storage will not get past (refusal, non-video file, size, stalled upload), or after the last runner attempt, the record becomes **FAILED** and keeps its video file. A partial Vimeo video is deleted.

**Retry:** set the status of a FAILED record back to PENDING and save. A new upload starts from the start.

## Replacement and deletion

- Attaching a different file to a READY record uploads the new video. The old Vimeo video is deleted only after the new one is READY.
- Deleting a record schedules deletion of its Vimeo video (`lms/video-delete`). An id still used by any recording or homework-video record is never deleted. Deletion is best effort: a refused token logs a code and stops.

## Size and the upload route

- One video of up to 500 MiB (524,288,000 bytes) per upload. The larger limit applies only to an authenticated admin Media Library upload (`POST /upload`, `/upload/files` or `/upload/files/:id/replace`) with LMS on, and any file above 50 MiB in it must be a video. Every other request keeps the global 50 MiB per file and 250 MiB total.
- The job streams the file from private storage (local directory, or a signed S3 range read) in 8 MiB chunks; it never loads the whole file.

## Slicing and attempt time

Each job runs for at most `min(IDAMBOX_JOB_ATTEMPT_MS, 300000)` ms (30 s by default). The upload stops before a chunk could outlive its attempt and continues in a follow-up job from the offset Vimeo reports, so other jobs run in between. Three follow-up jobs in a row with no progress end FAILED. At the default, an 8 MiB chunk needs roughly 3 Mbit/s of upload bandwidth. For slower links or fewer slices, raise `IDAMBOX_JOB_ATTEMPT_MS` (up to 300000) together with `IDAMBOX_JOB_LEASE_MS` of at least attemptMs + attemptMs/4 (and at least attemptMs + 1000); see `docs/migration/lms/JOB-RUNNER.md`.

## Privacy

Videos are created with view `disable`, embed `private`, no download, no add-to-collection and no comments. LMS playback uses only the API's MP4 links and refuses embeds, so no embed or domain whitelist is configured. If the account plan refuses `disable`, set `LMS_VIMEO_PRIVACY_VIEW=unlisted`.

## After READY

Vimeo transcodes after the upload completes. Until the MP4 files exist, playback answers 503; retry after a few minutes. The thumbnail and duration may be empty for a video finalized before Vimeo reported them.

## Live check (not yet run against real Vimeo)

1. With the settings above and LMS on, attach a small MP4 to a Class Recording in the admin and save: the record shows PENDING.
2. Wait for READY (the backend log shows `lms.video-upload outcome=ready`).
3. Sign in as a Student of that class and play the recording.
4. Attach a different MP4, wait for READY, and confirm the old video is gone from the Vimeo account.
5. Delete the record and confirm its video is gone from the Vimeo account.

## Secrets

Nothing logs the token, the upload link, storage keys or file names. Log lines carry only the outcome, slice number and a closed code, for example `lms.video-upload outcome=failed slice=0 code=VIMEO_REJECTED`.
