# Phase 2 coverage

How each area was reviewed: **read** means in full, **searched** means pattern searches with each hit read, **sampled** means some files read and the rest not.

## Plan 02-01: authentication, sessions and the route gate

| Area | How | Notes |
|---|---|---|
| `apps/backend/config` | read | |
| `apps/backend/src/policies` | read | |
| `apps/backend/src/platform`: gate, grants, cache, strategy, application config, grant invalidation | read | `register-role-invariants.ts`, `jobs/`, `files/` and `mailer/` not read in this plan |
| `apps/backend/src/keycloak` | read | |
| `apps/backend/src/iam` | read | `database-invariants.ts`, `source-lock.ts`, `discovery.ts`, `errors.ts`, `config.ts` and `source-activity.ts` not read |
| `apps/backend/src/middlewares` | read | except `lms-authoring-body-restore` |
| `packages/web-auth` | read | |
| Sign-in, session and proxy code of both web applications | read | |

### Route inventory

Taken by loading the compiled route files; no source file was newer than the build.

| Group | Routes | Guard |
|---|---|---|
| CSRM, explicit | 215 | Keycloak strategy, application flag, `csrm-authorization` with an operation |
| CSRM request, core router | 5 | the same |
| LMS, signed in | 110 | Keycloak strategy, application flag, `idambox-function-api`, `lms-record-scope` |
| LMS, public | 4 | `auth: false`, application flag; limits traced in 02-03 |
| LMS, exam | 5 | `auth: false`, application flag, `lms-exam-token` |
| SCIM, registered from code | 21 | `auth: false`, `scim-source-bearer` with an operation |
| LMS authoring and OMR, registered from code as admin routes | traced in 02-03 | admin session and a named permission |
| Core routers of 14 other types | 0 | `only: []` |

- Every policy operation equals its route's method and path. There are no mismatches.
- `GET /v1/me/access` is the one route that pairs the shared application flag with the CSRM policy. This is by design: its query names the application.
- 104 of the explicit CSRM routes declare no record-scope flag, so their services must check the record. Plan 02-02 traces them.

### Leads closed without a finding

| Lead | Why |
|---|---|
| Spoofed `X-Forwarded-For` against the SCIM limiter | Caddy 2.10.2 replaces the caller's forwarding headers; confirmed in a local container |
| `/SCIM/v2` in another case skips the SCIM boundary | the route policy needs the boundary's context, and refuses without it |
| `/ADMIN` or `//admin` skips the console gate | both answer 401; confirmed in a local container |
| A source takes over a manually created user | needs the source's token and the exact document id, refuses protected users, and is the recorded correlation design |

## Plan 02-02: backend, CSRM

| Area | How | Notes |
|---|---|---|
| Controllers of all CSRM types | read or sampled | every handler listed beside its scope check; assessment, request, notes, attachments, evidence, risk, saved-view, proposal and notification controllers read, the rest sampled |
| Record-read rules: `released-assessment-read`, `assessment-participation`, `risk-people-repository`, `owner-risk-read` | read | |
| Contest points | read | except the raise act, which was searched |
| Notes, attachments and treatment evidence services | read | except the AI-inclusion writes, which were searched |
| Request workflow | read | |
| Assessment, questionnaire, control and risk workflows | sampled | release, field writes, answer save, submit and reversal read |
| Saved views | read | shared-view governance searched |
| Administration, configuration, insights, reports, access review | sampled | scope assertions and query building read |
| `src/csrm/files`, `spreadsheets`, `exports` | sampled | screening, archive bounds, the neutraliser and the download headers read |
| AI path: prompt data, data policy, provider client, release | read | context loaders and proposal decisions sampled |
| Email and reminders | searched | |
| Raw SQL, body spread, process and code execution | searched | each hit read |

### The 104 routes with no scope flag

| Routes | Where the record is checked |
|---|---|
| Assessment detail, risks, rounds, responses, acceptance, history, contest points | the shared participant read rule, or the analyst scope, in the handler or its service |
| My risks, treatment acts, decision reviews, evidence | the viewer's part on the released risk, read again inside the lock for writes |
| Notes and attachments | one readers rule, answered with the same 404 for a missing request, and read again inside the lock |
| Risk, control, proposal, import and table operations | the analyst scope in the handler |
| Questionnaire and assessment jobs, AI runs | the policy admits a human Security Analyst only |
| Saved views | the owner, in the service |
| Field suggestions | the caller's own requests, or the analyst read |
| People search | 20 active people at most, name and id only, each search logged |

### Leads closed without a finding

| Lead | Why |
|---|---|
| The unused picker pagination check removed in Phase 1 | one shared predicate picks both the grant and the handler, and each handler validates its own query |
| Interpolated SQL | every interpolated name or direction is a server constant or a parsed enum; values are bound |
| Request bodies spread into writes | each is parsed by a field allowlist first |
| Spreadsheet formula injection | every text cell passes one neutraliser |
| AI output releasing an assessment | release needs the assigned human analyst, an open acceptance round and a valid decision on every risk |

## Plan 02-03: backend, LMS

| Area | How | Notes |
|---|---|---|
| Record scope: policy, operation table, predicates, membership, filters | read | every operation has a branch rule, and an unknown one is refused |
| Response projections | read | except the last few curriculum types; answer keys and draft marks are withheld until submission or release |
| Public reads and forms, the limiter | read | each public route claims its budget before it reads or writes |
| Exam links: tokens, admission, files | read | |
| Enrolment: pending, family, approval, password setup | read | trials, successors and contacts searched |
| Attempts: start, save, submit, detail | sampled | the admission, lock and ownership steps read |
| Family and Tutor reads | sampled | Parent admission, child reads, guardian links and the Tutor's student page read |
| Practice, progress, writing reads and marking | searched | each ownership check located |
| Administration | sampled | the actor check, Tutor and Parent role writes read; every admin controller or service located beside its actor check |
| Imports and exports | sampled | size, row and cell limits, preview ownership and formula escaping read |
| DOCX and scanned-sheet PDF parsing | sampled | archive reader, XML limits and PDF limits read; the document grammar searched |
| Programmatic admin routes | read | 9 for online tests, 3 for offline exams; each checks the flag, the session and one exact permission |
| Files, playback, video provider | read | the upload job sampled |
| Writing feedback | sampled | provider, prompts and the consent check read |
| Raw SQL, body spread, process and network calls | searched | each hit read |

### Public routes and their limits

| Route | Limit |
|---|---|
| Public campuses and classes | per address |
| Enrolment and family enrolment | per address and per contact, after the closed schema |
| Exam session, start, save, submit, file | per link and per address |

### Leads closed without a finding

| Lead | Why |
|---|---|
| Request bodies spread into writes | each is parsed by a closed schema or built from stored rows first |
| Compressed or entity-expanding uploads | entry, total and element limits apply, and document types are refused |
| A meeting link that runs script | the schema accepts `https://` only, and the web checks it again |
| Server-side request to a chosen address | the video call uses a fixed host and a numeric id; stored files use signed storage addresses |
| A public form that claims someone else's email | approval is an administrator's act, a learner is never joined to an existing account, and the guardian link covers only the new learner |

## Plan 02-04: web applications and shared packages

| Area | How | Notes |
|---|---|---|
| Both `proxy.ts` files, both `next.config.ts` files, CSRM's CSP builder and body gate, the LMS CSP | read | |
| Route handlers | read | only `/api/auth/[...nextauth]` in each application |
| Server Actions: 46 files (27 CSRM, 19 LMS) and CSRM sign-in | sampled | sign-in, sign-out, enrolment, exam, private-file, playback and time-zone actions read; the rest searched for a session or service call and a schema. Strapi authorises every call |
| HTML sinks | searched | one, `safe-math.tsx`, read with the renderer that feeds it |
| Redirects, `NEXT_PUBLIC_` values, raw `fetch`, browser storage, secrets in client files | searched | each hit read, except that storage hits were judged from the matching line |
| LMS `(protected)` pages | sampled | the layout and the people page read; the others scanned |
| `packages/strapi-client`, `packages/math-markdown`, `packages/online-test-grading` | read | |
| `packages/design-tokens`, `eslint-config`, `typescript-config` | not reviewed | no runtime input |
| Feature components of both applications | searched | not read one by one |

### Leads closed without a finding

| Lead | Why |
|---|---|
| Stored script through mathematics or Markdown | the only HTML sink takes the renderer's own output: HTML escaped, KaTeX `trust: false`, sizes bounded |
| Open redirect after sign-in | targets pass one validator or are fixed |
| The LMS protected path list omits `/admin` and `/children` | both sit under the layout that checks the session, and Strapi authorises each read |
| A session's online link that runs script | the request schema, the write service and the model each accept `https://` only, and the web checks it again |
| Style injection through `'unsafe-inline'` | accepted as R-08-05; image, font and connection sources admit no foreign origin |

## Plan 02-05: containers, cloud demo, CI, scripts and secrets

| Area | How | Notes |
|---|---|---|
| Compose files, Dockerfiles, entrypoint, both Caddyfiles, `clamd.conf`, nginx stub | read | edge rules tested in a local Caddy container with the committed file |
| `docker/showcase` and `infra/demo` scripts, Terraform, user data | read | the running Demo was not contacted |
| midPoint image and shell scripts | read | |
| midPoint objects | searched | for secrets only; placeholders found |
| `.github/workflows`, `.github/actions` | read | |
| `scripts/` | sampled | two setup scripts read in part; `scripts/lms` searched |
| `docker/midpoint/e2e`, application scripts | searched | |
| Secrets in tracked files | searched | cloud, Git host, chat and API key patterns, tokens, private keys, and assigned values in configuration files |
| Secrets in Git history | not reviewed | no scanner is installed |

### Leads closed without a finding

| Lead | Why |
|---|---|
| Five strings shaped like API keys | three are made-up values in `infra/demo/tests/environment.test.mjs`. The two in `apps/backend/.env.example` (lines 137 and 141) are the first few characters of a real key with the rest masked, so they can't be used. Revoking that key is already an open operator follow-up in the `demo` workstream's `STATE.md` |
| Tracked `.env`, key or state files | only examples are tracked |
| Local client secrets and fixture passwords in the committed realm | the showcase and Demo render replaces them, and stops if a local value survives |
| Literal passwords in `docs/iam-early-research/midpoint-docker-compose.yaml` | a research file that nothing runs |
| No resource limits in the Compose files | a reliability choice for single-host stacks; noted for Phase 3 |

## Plan 02-06: dependencies and images

| Area | How | Notes |
|---|---|---|
| `pnpm-lock.yaml` | scanned | `pnpm audit`, every advisory listed in the audit record |
| Critical advisories | read | each checked for use in IdamBox's code |
| High advisories in production code | read | `next`, `sharp`, `zod`, `undici`, `nodemailer`; some from the summary only |
| Other high, all moderate and low | sampled | judged from the dependency path |
| Overrides and the Phase 8 accepted advisories | read | |
| Image, provider and action versions | searched | against release lists and published advisories; the gaps are under "Not Verified" in the audit record |
| Operating system packages in the images | not reviewed | no image scanner is installed |

## Plan 02-07: second reading and accepted risks

### Second reading

| Finding | Control looked for | Result |
|---|---|---|
| High, first Strapi administrator (CWE-288) | a check on the registration route, an administrator created by a script, an edge rule | stands. The route is `auth: false` with a rate limit, and no script or runbook step creates one |
| Medium, multipart bodies (CWE-400) | an earlier body limit, an edge limit | stands. `global::csrm-multipart-cleanup` removes the files only after the request, and no edge file sets a limit |
| Medium, password guessing (CWE-307) | a setting in the realm, the render step or provisioning | stands. Nothing in `docker/`, `infra/` or the backend sets either one |

### Accepted risks

| Record | Holds? | Note |
|---|---|---|
| R-08-01, R-08-03 | yes | registration is closed at every start; the development session keeps its build check |
| R-08-02 | yes | its trigger has fired: people no longer sign in through the shared API token (ADR 0004, amended). The row should be rewritten |
| R-08-04 | **in part** | the web's limits and headers hold. The Demo is the first deployment, and its edge also publishes the backend, which the row does not cover. See the Medium CWE-400 finding |
| R-08-05 to R-08-09 | yes | read in the policy builder and the proxy |
| R-08-10, R-08-11 | yes | no Compose file lists a cross-origin caller |
| R-08-13 | yes | still needs a retention policy. The LMS sends exam tokens in a header, so this log does not hold them |
| R-08-21 to R-08-23 | yes | their triggers can be met now |
| R-08-36, R-08-50 | yes | every stack runs one backend process |
| R-08-37 | out of date | it says no PostgreSQL driver is installed. One is, and later records describe PostgreSQL runs |
| R-08-39 | **no** | the `sharp` override now holds a vulnerable version. See the audit record, item 8 |
| R-08-43, R-08-45, R-08-46 | yes | the Demo bucket keeps old versions for 30 days and never expires current files |
| R-08-44 | **in part** | it relies on trusted super admins. The High finding lets a stranger become one |
| R-08-47 to R-08-49 | yes | by search: hidden types, and no query-layer write to users or roles |
| ADR 0003 | superseded | by ADR 0004 |
| ADR 0004, 0005, 0007 | yes | token checks, the single provisioning interface and the 60-second grant delay read in 02-01 |

The other rows are closed, or concern accessibility, performance, print, contract wording or tests.

## Not reviewed

- Git history, the operating system packages in the images, and the running Demo.
- Feature components and most Server Actions of both web applications were searched, not read.
- Parts of the LMS administration, practice and progress code, and of the CSRM workflows, were sampled.
- No attack was tried against a running stack. The probes were the edge rules in a local container and the XML library's timing.
