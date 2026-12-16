# Platform Phase 1: Unused Schema Elements

**Status: Part A APPROVED, Part B REJECTED for now, by operator vanbui on 2026-12-16.** Written the same day by the platform workstream, plan 01-08 (decisions D-05 to D-07).

Operator approval: `Part A: approved  Part B: rejected for now  Date: 2026-12-16`

The two operations in Part B stay served, granted and documented. LMS v3.0 may take the question up again.

## Why approval is needed

Removing an attribute from a content type is one-way. At the next start Strapi drops the column, and whatever it held is gone. `apps/backend/database/migrations/` is empty, so nothing would copy the values first.

## Part A: three attributes nothing uses

| # | Element | Column dropped | Evidence that nothing uses it |
|---|---|---|---|
| S-1 | `csrm-question.reviewComment` | `csrm_questions.review_comment` | No backend module reads or writes it, and neither web app names it outside generated types. `docs/references/csrm-questions.seed.json` holds only `null`. Two tests send it to prove that it is refused. |
| S-2 | `lms-homework-video.videoEmbedUrl` | `lms_homework_videos.video_embed_url` | No backend module reads or writes it. Playback uses the provider id, and `lms-video-upload.unit.test.ts` asserts that playback never uses embeds. |
| S-3 | `lms-class-recording.videoEmbedUrl` | `lms_class_recordings.video_embed_url` | As S-2 |

**A person could still have filled these in.** The Strapi content manager shows all three fields, so an administrator may have typed values into a kept database. Before approving for such a database, run:

```sql
SELECT count(*) FROM csrm_questions WHERE review_comment IS NOT NULL AND review_comment <> '';
SELECT count(*) FROM lms_homework_videos WHERE video_embed_url IS NOT NULL AND video_embed_url <> '';
SELECT count(*) FROM lms_class_recordings WHERE video_embed_url IS NOT NULL AND video_embed_url <> '';
```

### What the drop does, as tested

On 2026-12-16 a disposable copy of the backend was started on SQLite with the core and CSRM seeds and one row holding a value in each column. The three attributes were then removed and the backend started again.

| | Before | After |
|---|---|---|
| Tables | 300 | 300 |
| Columns | 2,116 | 2,113 |
| Rows, all tables | 6,169 | 6,169 |

Exactly the three columns went, and their values with them. No table or join table was dropped: none of the three is a relation. The test used SQLite. It has not been repeated on PostgreSQL.

### What changes with it

- The three `schema.json` files and `apps/backend/types/generated/contentTypes.d.ts`.
- `docs/references/idambox-datamodel.jdl`: `reviewComment` on the question, and `videoEmbedUrl` on the homework video and the class recording.
- `docs/references/specification.json`: the generated Strapi CRUD entries that list the fields. They are documented but not served. Both web apps regenerate their API types from it.
- `docs/references/csrm-questions.seed.json` and its copy in `docs/example-risk-questions/`: the `null` values.
- Test fixtures that set `videoEmbedUrl`: `tests/helpers/lms-endpoint-runtime.ts`, `lms-domain-content`, `lms-endpoints-media` and `lms-record-scope`. The tests that send `reviewComment` to prove it is refused stay.

## Part B: two LMS reads that nothing calls

Each is served and granted. Neither web app, `packages/`, `docker/`, `infra/`, the scripts nor any browser test calls them. Van decides these as the LMS owner, and removal changes the published contract and the role-function catalogue.

| # | Operation | What the LMS uses instead |
|---|---|---|
| R-2 | `GET /api/v1/lms/writing_homeworks/feed` | The collection, `GET /api/v1/lms/writing_homeworks` |
| R-3 | `GET /api/v1/lms/modules/{moduleId}` | The collection, `GET /api/v1/lms/modules` |

Removal would take out each operation's route, controller action, scope descriptor, specification entry, inventory row, FunctionAPI and grants, and the tests that only exercise it. No column is affected, and reverting the commit undoes it.

**Recommendation:** approve Part A. Reject Part B for now if LMS v3.0 may use either read.

## Who is affected

| Workstream | Effect |
|---|---|
| csrm | S-1: one field leaves the question model. No screen or served response changes. |
| lms | S-2 and S-3: one field leaves two models. No screen or served response changes. Part B removes two operations. |
| iam | None for Part A. Part B removes two FunctionAPIs and their grants from the seed. |
| demo | The Demo environment drops the three columns when it next starts on the new build. Run the three counts there first. A reset database is unaffected. |

A Shared platform notice goes into each affected `STATE.md` before the change lands.

## If it is rejected

The elements stay and are recorded as kept. The rest of the phase does not depend on them.
