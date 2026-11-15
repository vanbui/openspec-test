# 04-05 summary: deliver private files and resolve scoped playback

**Status: COMPLETE 2026-11-07.** Tasks 1-3 are committed with progress observations 11-13. Task 3 was added by amendment 3 (approved at `907a4a4a`, recorded in `5aef91dd`). The once-per-plan backend suite re-run is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. `GET /files/{fileId}` through a complete, authorized upload owner chain | `d2b7e047` | 11 | both type checks; 3/3 media tests; 61 pass / 1 PostgreSQL-gated skip across record-scope, academic and content tests |
| 2. Class-recording and homework-video playback after membership | `8b8f6f26` | 12 | both type checks; 5/5 media tests; 212/212 served-operations and authorization-matrix tests |
| 3. (amendment 3) The class-recording type guard admits exactly the reviewed playback controller and router | `4262fe0e` | 13 | test type check; 14/14 domain-content tests (LMS on and off; 2 PostgreSQL-gated skipped) |

Orchestrator decisions and corrections:

- Task 1, file digest. The shared `readVerifiedStoredFile` needs a persisted SHA-256, which only CSRM attachment records hold; LMS uploads have none, and adding one would be a schema change outside the approved batch. The approved record requires the platform storage port and `sendStoredFile`, so LMS bytes are read through the namespace-bound port within `PRIVATE_READ_MAX_BYTES` and sent with the shared no-store, nosniff, sandbox and attachment headers, without a content-digest check. **Known gap:** no LMS content digest; adding one needs its own contract-gap record.
- Task 1, S3 path. The production S3 read signs the namespaced LMS object key through `createSignedPrivateReader`, which rejects any other key. It is not exercised here (no real S3 calls); a wrong key fails closed with 503.
- Task 1 test fixtures, written without a socket-capable run: the development seed has no modules, so the test creates its class module, and single-answer question fixtures now mark their one option correct.
- Task 2: the default video provider is closed unavailable without explicit server configuration; no configuration is committed. Tests replace the provider and prove refusals make zero provider and storage calls.
- The secret scan matched `url.password` (the code that rejects userinfo URLs) and a `user:password@` test fixture proving that rejection; neither is a credential.

## Once-per-plan backend suite: FAIL

`pnpm --dir apps/backend test` at `6c8e69e9` (macOS): 3,755 tests, 3,715 pass, **4 fail**, 36 skipped, 5,303 s. All four are `lms-domain-content.integration.test.ts`, "video types have no files beyond their content-type schema" and its parent "class content with LMS true/false on SQLite": the Phase 3 guard pins `src/api/lms-class-recording` to its schema, and Task 2 adds the approved `routes/playback.ts` and `controllers/playback.ts` there. No plan covers that test, so amendment 3 (04-05 Task 3) admits exactly those two files. The CSRM authorization matrix passes.

## Backend suite re-run after amendment 3: PASS

`pnpm --dir apps/backend test` at `4ff42163` (macOS): 3,755 tests, 3,719 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,429 s. The CSRM authorization matrix passes unchanged. The four failures above are resolved. The inventory lists 13 served and 32 pending LMS operations.
