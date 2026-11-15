# Phase 6: Student journeys — Research

Researched: 2026-11-12
Workstream: lms
Confidence: HIGH for inspected repository contracts and the bounded binary proof; MEDIUM for external library integration; dependency metadata audit must be repeated when registry DNS is available.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked decisions and implementation discretion

## Implementation Decisions

### Carry-forward and execution boundaries

- **P6-01 — Current completion and dated amendments take precedence over historical wording.** Phase 5 is complete per STATE Current Position (2026-11-12), despite stale `in-progress` frontmatter in 05-06/05-07 summaries. The summaries' later completion evidence and Current Position supersede those fields. Membership is now an implemented self-only endpoint, not the proposal described in 05-CONTEXT/UI-SPEC. The development default is already `LMS_DEV_IDENTITY=true` and `lmsAppIsEnabled` is gone. Do not repeat those pending-todo edits. Rationale: build on the actual handoff rather than recreate completed shell work.
- **P6-02 — Preserve the existing visual foundation.** Default EdBright and build-time BProton remain; EdBright uses the approved system sans stack, not the obsolete Linotte wording. The four approved token replacements and empty contrast-exception list are completed work. Reuse shell layout, typography, spacing, controls, focus and semantic chart tokens. A separate Phase 6 UI contract should settle new editor/player/chart/viewer layouts and exact values before their implementation, without reopening shared tokens. Rationale: Phase 5 establishes an accessible visual system; new interactions need specifications, not a second theme system.
- **P6-03 — Approval remains a real barrier.** No content type, field, relation, JDL, shared specification, permission or authentication-contract change is authorized by automatic discussion choices. The gaps below need future `docs/contract-gaps/lms-*.md` records, naming `csrm` and `lms` and `iam` where identity is affected, with exact affected files, compatibility, verification, rollback and attributable operator approval before implementation. Preserve any existing approval-bound Phase 5 files and evidence; do not rewrite old approvals to cover new work. Rationale: a fixed product decision does not approve a new shared implementation contract.

### Entry points, scope and page composition

- **P6-04 — Extend the existing route registry as journeys become available.** Recommended common order: Dashboard, My Classes, Homework, Online tests, Practice, Progress, Profile, then existing account controls. Student destinations require their existing Function/operation plus confirmed `hasStudentEnrolment`; membership failure stays distinct from no enrolment. Keep class-targeted announcements/materials/recordings in class/module context, with direct detail routes. Do not add a role switch, Tutor marking routes or links to unimplemented destinations. Rationale: the shell already distinguishes Student membership from the Student/Tutor class union, and class context makes learning content discoverable.
- **P6-05 — Use inventory routes and current contract identifiers.** Keep `/homework`, `/homework/[homeworkId]`, own `/submissions/[submissionId]`, `/tests/[testId]` with `/result` and `/analysis`, `/practice`, `/practice/[subjectId]`, `/progress`, `/progress/mastery`, `/materials/[materialId]`, `/recordings/[recordingId]` and `/announcements/[announcementId]`. Add `/tests` as the assigned-test list and `/homework-videos/[videoId]` as a distinct homework-video detail route; do not treat a homework-video id as a class-recording id. These are local route choices, not new API operations or entities. Extend safe-return validation and current-route matching only for implemented routes with validated identifiers. Rationale: target documentIds and separate media resources already exist; authenticated deep links must survive re-authentication safely.
- **P6-06 — RSC pages and typed server services surround small interactive pieces.** Extend feature-oriented service/schema/model/view modules and existing result states. Server actions validate input and call the LMS typed server client with the current caller; they do not become a new REST facade. Client islands own editor state, test timer/selections, practice, viewers and charts. If React Query is used, confine it to those islands and invoke authorized server functions; no browser bearer token or app-wide client fetching conversion. Use private/no-store reads, request-local deduplication and identity-isolated client caches cleared on session changes. Rationale: this preserves D-10/D-11 and the working Phase 5 transport/security boundaries.
- **P6-07 — Keep lists bounded and use supported filters only.** Use documented page/pageSize defaults of 25, maximum 100, server ordering/counts, and `classId` only where supported. Class/module detail becomes the contextual launch point for homework, tests, PDF, recordings, homework videos and announcements; retain parent identifiers in validated models rather than discard them in presentation mapping. Do not fetch all pages to emulate missing filters, infer totals from one page or create a global dashboard feed. Rationale: scoped pagination and existing module projections cover discovery without unbounded joins or invented APIs. Test cold-link resolution is separately flagged below.

### Writing, persistence and published feedback

- **P6-08 — Use a plain-text writing editor with explicit Save draft.** Display prompt, safe prompt media, due date when provided and available criteria/rubric alongside a labelled multiline editor and word count. Load an existing own draft through approved responses; do not create an empty submission merely by opening a page. Create on the first explicit save, retain the returned submissionId, and update only `submissionText` while DRAFT. Respect the contract's 100000-character limit and display inline validation. Rationale: this is the source's core authoring behavior and the current contract stores text; rich-text editing and upload workflows are unnecessary.
- **P6-09 — Treat server acknowledgment as the persistence boundary.** Retain unsaved text in the current editor after validation/transport failure; distinguish Editing, Saving, Draft saved and Save failed. Warn before leaving with unsaved changes where the browser permits it. Do not copy the source's homework-id-only localStorage shadow: no persistent browser essay/answer cache by default. Restore acknowledged drafts from Strapi; explain that unsaved edits can be lost on reload/session loss. Disable duplicate in-flight creates and reconcile ambiguous create outcomes from own scoped data before another create; do not assume one submission per homework unless the actual model guarantees it. Rationale: this avoids cross-person text recovery and false saved claims without inventing storage or idempotency contracts.
- **P6-10 — Submission is an explicit, confirmed transition.** Confirm that submission ends editing. Save the latest text successfully first, then invoke the dedicated submission submit operation; do not combine lifecycle fields into a generic update. Serialize save/submit, block double clicks and show success only after acknowledgment or a reconciled already-submitted response. Submitted text is read-only. Show supported timestamps, not an inferred grading status. Display due dates as information and follow server availability/refusal; do not invent a late-submission policy. Rationale: Phase 4 deliberately separates draft text writes from idempotent DRAFT → SUBMITTED.
- **P6-11 — Published feedback is read-only and freshly authorized.** Before release show submitted text and a neutral “Feedback is not available yet” state, with no score placeholder, hidden feedback DOM or preloaded advisory data. After release show only the reviewed fields supplied by the Student released projection: tutor feedback/correction/rubric, finalScore and releasedAt. Zero is a valid score; null is unavailable. Never display `aiDraft*`, even after publish. Revisit/explicit refresh obtains current scoped data, so reset or revoked membership does not leave an authorized-looking cached mark. No background polling or automatic publication. Rationale: Strapi owns the release gate; hiding fields in the UI cannot supply it.

### Online-test player and recovery

- **P6-12 — Start/resume is explicit; viewing never starts an attempt.** Show available test metadata/instructions before Start; start through the existing operation and resume the same owned IN_PROGRESS attempt. Submitted work goes to result; no retakes, pause-time entitlement, exam-token flow, Tutor preview or OMR entry. Preserve single/multiple selection, question/passages/media grouping, navigation and answered/unanswered indicators without exposing correctness. Rationale: the target's one-attempt invariant and frozen definitions replace source session/lease behavior.
- **P6-13 — Timer follows the existing continuous server deadline.** Derive remaining time from supplied duration, startedAt and server-persisted elapsed values; recompute after backgrounding/resume rather than decrementing a counter as the authority. Leaving/reloading does not pause or replenish time. Show a visible timer without second-by-second live announcements; announce meaningful warning/expiry states. At expiry freeze editing and attempt submission of the last server-accepted answers. A refused save cannot extend the deadline. Rationale: current backend code measures elapsed wall time from startedAt; the source's heartbeat, pause, lease and active-time semantics are not target contracts.
- **P6-14 — Serialize autosave and make loss visible.** Recommended debounce is one second after a selection change, with a final flush on explicit navigation/submit when feasible. Send a complete current answer snapshot because the save service replaces saved answers, including empty selections for cleared answers. Allow only one save in flight, coalesce newer changes, and never let an old response overwrite new local selections. Render Saving, Saved and Unsaved changes/Retry; do not silently discard a failure. Network loss retains in-memory selections and timer, with bounded retry of the same desired snapshot, no offline-completion promise and no automatic deadline extension. Rationale: this fits the actual replacement contract and prevents overlapping saves from losing selections.
- **P6-15 — Flush, acknowledge, then submit; result is server-owned.** Manual submit confirms unanswered questions, cancels pending debounce, waits for the latest save acknowledgment and then calls submit. A failed flush keeps the player open with recovery; a successful submit invalidates attempt state and navigates to result. At expiry submit accepted answers, explicitly warning if the latest local edits were not saved. Retry/reconcile ambiguous submit outcomes through result/start semantics; never infer success from a timer or transport timeout. Result and analysis use only the own submitted result plus authorized question definitions, and display server score/correctness/explanations. Rationale: `submit-result.ts` grades persisted answers; the optional `answers` property in the request schema is not applied by that implementation (gap G6-03).
- **P6-16 — Preserve refresh and expiry behavior during mutations.** Do not blindly replay writes after an authentication redirect. Reconcile state after re-authentication and restore the safe journey return; apply the existing server-action reload and single-flight refresh protections. Test fast navigation, pending saves, expiry during save, refresh while submitting, double submit, two tabs and returning after time expires. No cross-tab lease/version protocol is promised by the existing contract; stronger conflict prevention requires a reviewed gap. Rationale: the source's superseded-session/player code cannot be copied into a target with different persistence contracts.

### Practice and progress

- **P6-17 — Practice uses owned sets and server-scheduled due items.** Discover subjects from authorized question-set data, enter `/practice/[subjectId]`, and use the existing due-item response in its order. One question at a time with accessible single/multiple choices, explicit Check answer, acknowledged correctness, Next and a session completion summary. Retry a practice write with the same contract `requestId` and identical answer body; allocate a new id only for a deliberate new attempt. Do not advance on failure or compute mastery locally. Offer the existing idempotent materialize operation from an owned submitted test's result; do not materialize on GET or page mount. Rationale: Phase 4 already provides replay safety and the 7/14/30/60/90-day, wrong-reset, resolved-at-streak-2 rules.
- **P6-18 — Progress presents the caller's actual aggregates.** `/progress` shows score trend and subject-level statistics; `/progress/mastery` shows KP mastery with correct/total evidence. Use only supported subjectId/levelId/from/to filters, sourced from authorized metadata, with validated date ranges and explicit time-zone copy. Default to the available unfiltered own history. Scores are already percentages; mastery is a 0..1 ratio. Do not regrade, double-normalize, fabricate a streak, substitute zero for null, or imply a full KP curriculum denominator. Provide a readable data table/text alternative and non-colour-only chart labels, including keyboard access. Empty history, missing labels, partial service failure and zero evidence are separate states. Rationale: the current aggregates deliberately return narrow metrics; labels and metadata gaps must not be fabricated.

### Learning content and inclusive behavior

- **P6-19 — Private PDFs and images keep admission in Strapi.** Material detail shows supplied metadata and an accessible PDF viewer with page/zoom controls, keyboard access, loading/error state and safe download/open fallback only when an authorized delivery mechanism exists. Render protected images in prompts/questions/passages/options/announcements through that same reviewed mechanism. Do not put a bearer token in a URL/browser prop, make private uploads public, revive the source proxies or fetch a private URL unauthenticated. No persisted annotation, document editing, watermark, print restriction or read-receipt workflow is added. Rationale: metadata alone does not make browser media requests authenticated; G6-01 is a prerequisite for this journey and image-bearing tests.
- **P6-20 — Playback consumes the provider's approved media result.** Class-recording and homework-video services remain distinct; both client viewers consume scoped playback metadata with normal controls, keyboard support, no autoplay and meaningful unavailable/retry behavior. Refresh expired playback through its scoped service. Do not reconstruct public embed URLs from stored provider ids or expose provider credentials. Use local deterministic media/provider fixtures for tests. Check caption/transcript support against actual supplied media and record a missing accessibility prerequisite rather than invent content. Rationale: the target provider returns allowlisted progressive media, not the source iframe/SDK contract.
- **P6-21 — Announcements stay scoped and safe.** Class detail offers bounded targeted announcements and their detail links; retain the API's audience/date decisions and order. Body text is text by default; use a vetted safe renderer only for retained structured content. Reuse a narrowly ported `@idambox/math-markdown` package for mathematical test/passage content if required, with reviewed sanitization, link/media handling and semantic styling; it does not currently exist in the target workspace. No raw unsanitized HTML or source palette classes. No read/unread persistence or new notification subsystem. Rationale: preserve learning content without restoring source infrastructure or XSS paths.
- **P6-22 — Responsive and accessible interaction parity is required.** Both themes at 375×812 and 1440×900, plus 320px reflow and 200% zoom, retain the shell's landmarks, heading/focus behavior, mobile drawer and semantic states. Player question navigation collapses without losing passage/context or covering focused controls. Editors have real labels; save feedback uses restrained live regions; confirmation dialogs support Escape/focus return. Charts have equivalent text/table content, PDFs retain accessible alternatives and video controls work from the keyboard. Check reduced motion, long text, forced colours and all loading/empty/error/refusal states. Rationale: these workflows must be usable beyond their populated desktop state.

### Verification and implementation discretion

- **P6-23 — Include the amended standing gate in every future plan's verification.** Each plan lists its changed/reached surfaces and exact selected tests, including unchanged CSRM authorization behavior. Apply `SingleAgentPrompt.md` “Validation scope” and `PHASES.md`'s 2026-11-11 gate, which supersede full-suite wording in older contexts/UI-SPEC and ROADMAP shorthand. Run LMS typecheck/lint and related unit/E2E specs for changed journeys, and CSRM typecheck as the standing gate specifies. Run backend build prerequisites and selected backend tests only for reached backend code; authorization-matrix tests when routes/policies/middleware/grants/catalogue/permissions change; served-operations and every application's API check for route/spec changes; package tests and reached consumer tests for package changes; measured CSRM performance specs only when the changed shared path reaches them. Require approved gap evidence for content-type/shared-contract changes. No blanket full backend/CSRM E2E/performance run per plan. Full suites remain Phase 9/milestone-close work or an explicit operator ruling. Rationale: the gate protects every affected surface while the dated validation amendment controls test scope.
- **P6-24 — Curate tests at the journey boundary.** Port useful grading, timer, selection serialization, grouping, spaced-repetition, mastery and rubric/display fixtures; do not duplicate already-covered backend algorithms in JSX tests or copy obsolete BFF/auth test harnesses. Add meaningful E2E for draft/save/submit, release absence/presence/reset, assigned test resume/autosave/expiry/result, idempotent practice retry, progress and private media/announcements. Use two Students in different classes, an unenrolled person, Tutor without Student membership, enrolled Tutor and dual-application person. Exercise foreign URLs and direct server actions, revoked membership, malformed input, refusal, 429, invalid responses and service failures. Assert that prerelease/answer-key data is absent from server payloads and browser output. Fixture-only passes do not prove real Strapi admission; use existing isolated backend/OIDC techniques without live provider calls. Rationale: D-20 requires behavioral evidence at the new boundaries.
- **P6-25 — Record honest, reproducible evidence.** Keep temporary builds, databases, browser profiles and logs inside repository-owned ignored paths; use pinned Node/pnpm and avoid concurrent harnesses sharing backend output. Record selected files/checks, environment/fixture flags, counts, skips and unrun full suites. A selected journey skipped because its fixture is off has not passed. At phase close use the union of reached selections and rerun only invalidated evidence. This discussion is documentation-only and runs no product tests. Rationale: Phase 5 evidence demonstrates why fixture/environment scope and actual executed counts matter.

### Reviewed Todos

- Development-default/unused-flag todo: already completed; no work folded in. The separate real-backend development bridge advisory remains valid (G6-02).
- EdBright contrast todo: resolved in Phase 5; no new waiver or token correction is needed.
- Visual determinism: retain fixed clocks/fonts/browser/viewports and double captures if shared appearance is changed; no rebaseline is authorized here.
- Historical Phase 2 approvals, backend README, commit trailers, database reset, identity-realm digest and other-workstream work remain operator/owner items; they do not expand Student journeys.

### Implementation Discretion

Research/planning may choose internal module/test names, library versions after compatibility checks, deterministic fixture organization and the smallest necessary chart/PDF/rendering dependencies. Every dependency needs a concrete retained workflow reason. None of these choices may bypass the gaps below, broaden scope, change shared contracts, reopen D-01..D-30 or treat this context as operator approval.

### Deferred ideas (out of scope)

## Deferred Ideas

- Tutor marking queue/workspace, advisory marking execution, edit/publish/reset UI and cohort insights — Phase 7. Phase 6 consumes released marks through existing services only.
- Public enrolment/approval UI, exam token entry and admin authoring/import/custom-field interfaces — Phase 8.
- Milestone-wide accessibility/security/performance/UAT/audit and full-suite closure — Phase 9; journey-specific verification remains required now.
- Retakes, offline completion/sync, active-time pause/heartbeat leases, persistent browser essays, rich-text authoring, saved PDF annotations, video completion tracking, announcement read receipts, notifications, extra roles, runtime theme switching, data migration and deployment — no addition to Phase 6 scope.

</user_constraints>

## Summary

**Recommendation:** implement the independent Student journeys first, then place the online-test definition lookup and its consumers behind one plain pending contract record. Four feasibility items have compatible local resolutions; G6-04 needs one additive read. Do not introduce persistence, leases, new identity behaviour or a delivery endpoint. This is the recorded unattended selection, constrained by P6-01..25, the Phase 6 UI contract and fixed D-01..30. [VERIFIED: `.planning/workstreams/lms/phases/06-student-journeys/06-CONTEXT.md`, decisions and feasibility table; `docs/migration/lms/MIGRATION-BRIEF.md`, Decisions]

This research changes only planning documentation and one proposed contract-gap record. No product suite, build or browser measurement has been run. A focused in-process binary transport experiment was run against already installed framework code, as recorded below; it is evidence of serialization feasibility, not a claim that a future PDF journey already passes end to end. [VERIFIED: research command output recorded under G6-01]

## Project Constraints (from AGENTS.md)

- Use strict TypeScript and Next App Router; prefer Server Components and small interactive client components. Use local shadcn/ui patterns before bespoke primitives, semantic tokens only, responsive accessible layouts, and feature modules with domain logic outside JSX. [VERIFIED: `AGENTS.md`, CSRM engineering rules]
- Strapi remains the production boundary; use the typed server client and shared validation. No browser bearer token, source BFF, static token, frontend REST facade or raw fetch in pages. [VERIFIED: `AGENTS.md`, Non-Negotiables; `docs/migration/lms/MIGRATION-BRIEF.md`, D-09..11]
- Keycloak authenticates; application-specific FunctionAPI and record scope enforce access in Strapi. Student is the LMS birthright; Tutor is explicit. Requestor and Security Analyst meanings remain unchanged in CSRM. Navigation is not authorization. [VERIFIED: `AGENTS.md`; `docs/migration/lms/MIGRATION-BRIEF.md`, D-03..06, D-25..27]
- Preserve JDL names. Any required shared schema/contract/grant change needs a pending contract-gap record naming affected workstreams. Do not bypass release gates or publish advisory output. [VERIFIED: `AGENTS.md`; `.planning/PROJECT.md`, GSD Workstreams]
- Every material workflow gets automated tests; justify dependencies. No secret commits, moving dependencies or merging nested history. Source under `$LMS_SOURCE` is read-only. Write portable relative paths, no checkout paths or branch names. No product changes, commits or pushes in this planning run. [VERIFIED: `AGENTS.md`; `.planning/PROJECT.md`, Portable briefs and prompts; current planning instructions]
- P6-23 supersedes old whole-suite wording: exact reached tests, LMS typecheck/lint and CSRM typecheck in each plan; backend prerequisites/selected tests only where reached; authorization matrices for changed authorization surfaces; served operations and both application API checks for route/spec changes. No full suites at each plan. [VERIFIED: `SingleAgentPrompt.md`, Validation scope; `docs/migration/lms/PHASES.md:5-12`, “From 2026-11-11 it is checked with targeted validation”]

<phase_requirements>
## Phase Requirements

| ID | Required behaviour | Research support |
| --- | --- | --- |
| STU-01 | List/open own writing homework | Existing list/detail and scoped nested own submissions |
| STU-02 | Write/save draft/submit writing | Existing create, text-only update and dedicated submit |
| STU-03 | Published mark/feedback only | Existing backend release projection plus payload assertions |
| STU-04 | Assigned test, timer, autosave, submit | Existing lifecycle; new detail read pending G6-04 |
| STU-05 | Submitted test result/analysis | Existing result gate; pending detail read reconstructs question bodies |
| STU-06 | Subject practice/record answers | Existing owned sets, due items and requestId replay |
| STU-07 | Own progress/trend/KP mastery | Existing aggregates with honest missing-label fallback |
| STU-08 | Private PDFs, recordings, homework videos | Existing private-file byte delivery plus playback services |
| STU-09 | Targeted class announcements | Existing scoped list/detail and safe body |

Descriptions are from `.planning/workstreams/lms/REQUIREMENTS.md:73-81`; operations are enumerated in `docs/references/specification.json` and implemented by the modules identified below. [VERIFIED: those files opened in this session]
</phase_requirements>

## Feasibility decisions G6-01..G6-05

### G6-01 — Resolved inside the approved contract: bounded server-action bytes

Use existing `lms/get-file`, `GET /api/v1/lms/files/{fileId}`, through `createLmsServerClient` with binary parsing; return a `Uint8Array` from a validated server action. The browser constructs an ephemeral Blob/object URL for approved image or PDF use. No new route, shared schema, grant, identity mechanism or persisted file object is needed. Do not expose `downloadUrl` as an unauthenticated browser link. [VERIFIED: `apps/backend/src/lms/media/file-owners.ts:109-157`, admission, fresh membership/file ownership then delivery; `packages/strapi-client/src/client.ts`, exported typed `Client<Paths>`; `apps/lms/src/lib/api/server-client.ts`, request-local credentials/no-store]

**Size proof:** the existing delivery constant is exactly `PRIVATE_READ_MAX_BYTES = 26_214_400` (25 MiB), with `PRIVATE_READ_TIMEOUT_MS = 60_000`. This bounds the retained feature already; the proposal does not reduce the supported contract or promise streaming beyond it. [VERIFIED: `apps/backend/src/platform/files/send-stored-file.ts:6-8`, quoted values]

**Serialization proof:** the installed framework encoder and decoder were exercised with all 26,214,400 bytes patterned as `i % 251`, not only an empty/example buffer. Recorded output was `{"input":26214400,"output":26214400,"equal":true,"ms":99}`. A separate encode-only run yielded `{"input":26214400,"wire":26214449,"ms":31}`. This establishes exact binary round-trip at the existing maximum and avoids base64 expansion. It is not a network/deployment memory benchmark. [VERIFIED: isolated Node experiment in this research session; installed `apps/lms/node_modules/next/dist/compiled/react-server-dom-webpack/server.node.js` and `client.node.js`]

Reproduce without creating product files:

```sh
node --conditions=react-server -e 'const r=require("./apps/lms/node_modules/next/dist/compiled/react-server-dom-webpack/server.node.js");const c=require("./apps/lms/node_modules/next/dist/compiled/react-server-dom-webpack/client.node.js");const {PassThrough}=require("node:stream");const a=new Uint8Array(26214400);for(let i=0;i<a.length;i++)a[i]=i%251;const wire=new PassThrough();const out=c.createFromNodeStream(wire,{moduleMap:{},serverModuleMap:{},moduleLoading:null});r.renderToPipeableStream({bytes:a},{}).pipe(wire);Promise.resolve(out).then(v=>{const equal=Buffer.from(v.bytes).equals(Buffer.from(a));console.log(JSON.stringify({input:a.length,output:v.bytes.length,equal}));if(!equal)process.exitCode=1});'
```

Implementation must validate fileId, current session/effective access, MIME, response status and maximum byte length before returning bytes; call the existing operation on each load and explicit retry, no cross-user server byte cache. Use no-store/private action responses and existing same-origin protections. Restrict rendered images to safe raster types; never inline SVG/HTML as a privileged document. Bound concurrent loads (one PDF; sequential or narrowly bounded images), abort/discard superseded loads, revoke Blob URLs on unmount/session change and clear stale content on reauthorization refusal. A revoked person cannot acquire fresh bytes; bytes already delivered cannot be recalled, just as downloaded bytes cannot. [DESIGN CHOICE grounded in P6-06/19/24 and the existing file service; no claim of retroactive revocation]

The current CSP already contains `img-src 'self' data: blob:` and `object-src 'none'`. Keep object embedding forbidden; PDF.js consumes bytes in an isolated worker, with a self-hosted worker allowance tested against the actual build. Do not use an iframe/object as an untested accessible-viewer substitute. [VERIFIED: `apps/lms/src/lib/security/csp.ts:3-8`, quoted CSP fragments; CITED: [PDF.js display/viewer layers](https://mozilla.github.io/pdf.js/getting_started/)]

**Required execution proof:** an actual built server action/browser round-trip at 25 MiB, plus refusal after revoked membership, foreign file denial, invalid MIME/oversize/cancel/retry, object-URL cleanup and no credentials in response/RSC/DOM/network URLs. Add the maximum-size fixture in an isolated ignored runtime rather than committing a 25 MiB binary. If the actual built path fails, fix local transport limits without silently expanding the shared contract; return to a new pending record only if a shared change proves necessary. No operator gate is required for the proven bounded baseline. [DESIGN CHOICE; P6-19/23/24]

### G6-02 — Resolved through existing isolated OIDC; preserve bridge

The bridge deliberately assigns `application: "csrm"` and must remain untouched. Existing real backend tests mint locally signed LMS tokens and exercise production token validation, grant and scope admission. Reuse this signed OIDC technique for real journey integration rather than treating the shell stand-in as Strapi proof. No real development LMS bridge is required by STU-01..09, so no identity record is needed and iam is unaffected. [VERIFIED: `apps/backend/src/middlewares/csrm-development-identity.ts:49-52`, `context.state.idamboxClient = { clientId: null, application: "csrm" }`; `apps/backend/tests/helpers/lms-endpoint-runtime.ts:1-14`, `createLocalJWKSet`, `generateKeyPair`, `SignJWT`, `createApplicationAccessTokenVerifier`; `apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts:18-26`, `runtime.token(..., "lms")` and wrong-app `"csrm"`]

The existing browser protocol fixture explicitly “never contacts a realm or shared backend”; extend/compose test infrastructure so a dedicated selected journey spec reaches real Strapi and its isolated verifier. Keep fast stand-in E2E for UI state coverage but label it accurately. No production auth/session/development default is changed. [VERIFIED: `apps/lms/e2e/harness.ts:32-65`, quoted comment and local protocol implementation; `apps/lms/playwright.config.ts`, explicit OIDC environment selection]

### G6-03 — Resolved by acknowledged full save, then submit

Use `lms/save-online-test-attempt` (`PUT /online_tests/{testId}/attempts/{attemptId}`), wait for acknowledgment, then `lms/submit-online-test-attempt` (`POST .../submit`) with `{ data: {} }`. On expiry freeze local editing and submit only the last acknowledged server snapshot; warn when newer local selections were not saved. Never claim the optional submit answers are applied, or promise atomic final save, paused time, server clock synchronization or cross-tab lease protection. [VERIFIED: `apps/backend/src/lms/attempts/start-save.ts`, `SAVE` and replacement writes; `apps/backend/src/lms/attempts/submit-result.ts`, `SUBMIT` and grading persisted answer rows; `docs/references/specification.json:47038-47079`, optional `"answers"`, `"maxItems": 1000`, `"required": []`]

Existing backend tests expressly cover “late submit ignores replacement selections and caps elapsed at the frozen deadline” and concurrent save/submit coherence. Add client tests for the full-snapshot queue, cleared selections, acknowledgment revision, debounce cancellation/flush failure and ambiguous submit reconciliation. [VERIFIED: `apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts:185-252`, quoted test names; `apps/backend/src/lms/attempts/start-save.ts`, save expiry and replacement implementation]

### G6-04 — One pending additive Student test-detail read

An approved bounded lookup cannot fully satisfy fresh direct links. `lms/list-online-tests` supports only `page`/`pageSize`; `lms/start-online-test-attempt` returns attempt/saved selections; `lms/get-online-test-result` returns submitted grading/analysis with question ids. `lms/get-module` and `lms/get-class` have only `onlineTests: true` population rather than full question definitions. A known parent therefore does not prove complete player/review reconstruction; an unknown parent cannot be resolved without catalogue scanning. `lms/preview-online-test` remains Tutor-only. [VERIFIED: `apps/backend/src/lms/http/academic.ts:24-35`, `onlineTests: true`; `apps/backend/src/lms/scope/projection.ts:179-207`, start/result field whitelists; `apps/backend/src/lms/attempts/submit-result.ts:191-200`, Tutor preview check; `docs/references/specification.json`, list parameters `"page"`, `"pageSize"`]

Drafted **`docs/contract-gaps/lms-student-test-detail.md`**, `Operator approval: pending`. This is the complete Phase 6 approval batch: **one record**, naming **csrm and lms**, no identity/JDL/content-type change. Proposed `lms/get-online-test`, `GET /api/v1/lms/online_tests/{testId}`, returns the existing safe Student definition through the existing tests Function plus a new FunctionAPI; no correctness/explanation/score fields. It must not start an attempt. Result correctness still comes only through the existing own-submitted gate. [PROPOSAL: pending record, not an implemented/approved operation]

Every dependent plan must name this record in frontmatter and in its first task, refusing to begin until the approval line says approved with operator/date. Independent plans must have no dependency on this record, directly or transitively. Do not include a digest manifest/verifier. Plain record review once covers all dependent plans. The old Phase 4 exact-operation checker and endpoint test helper need compatibility composition with the newly approved plain addendum, never historical approval rewrites. [VERIFIED: `scripts/lms/check-phase4-contract.mjs:122-215`, exact count/operation checks; `apps/backend/tests/helpers/lms-endpoint-runtime.ts:13-59`, approved route enumeration; DESIGN CHOICE: current planning instructions]

### G6-05 — Resolved by honest fallback and page-scoped authorised metadata

No KP metadata operation or seeded catalogue browser export is needed. Use `lms/get-mastery`, `lms/get-score-trend`, `lms/get-subject-level-stats`; show real ratios/evidence with the UI-approved **“Knowledge point name unavailable”** when metadata is absent. Do not render an opaque id as a curriculum name or claim strand/hierarchy coverage. Prefer known labels from already-authorised submitted result analysis when they are present in the same journey context; do not enumerate every submitted test solely to label mastery. [VERIFIED: `apps/backend/src/lms/progress/aggregates.ts:54-80`, `knowledgePointId`, `correct`, `total`, `mastery`, score already percentage; `apps/backend/src/lms/scope/projection.ts:202-206`, analysis point whitelist `"documentId", "code", "title"`; `06-UI-SPEC.md`, UI6-07 quoted fallback]

Subject/level choices may come from bounded authorised class or owned-question-set pages (`lms/list-classes`, `lms/list-question-sets`) and retain their real labels. Always offer unfiltered own history; do not imply that one metadata page is a complete selector catalogue, fetch all pages, or fabricate missing labels. Date filters use validated ISO boundaries and state their actual zone. Missing labels do not erase mastery observations. [VERIFIED: `apps/backend/src/lms/scope/projection.ts:262-277`, question-set subject/level relation and named subject/level whitelists; `apps/backend/src/lms/practice/operations.ts:33-46`, populated subject/level; DESIGN CHOICE: P6-07/18 and UI6-07]

## Architectural Responsibility Map

| Capability | Primary owner | Secondary owner | Reason |
| --- | --- | --- | --- |
| Sign-in/current caller | Existing authentication/session | Typed server client | Credentials stay server-side |
| Scope, release, grading, timer deadline, practice/mastery | Strapi domain services | Database | Existing invariants remain authority |
| Fetch/model validation | LMS feature server services | RSC pages/actions | No fetch/domain logic in JSX |
| Editing, timer display, save queue | Small client islands | Validated server actions | Local responsiveness with acknowledged persistence |
| Private media | Existing Strapi file service | Server action → ephemeral bytes | Fresh admission before each file read |
| PDF rendering | Local PDF.js worker | Accessible viewer client | Bytes, text layer and controls without public file URLs |
| Charts | Semantic HTML/SVG | Equivalent tables | No new chart dependency |

This map applies existing D-10/11 and P6-06 to the inspected services; it proposes no responsibility transfer. [VERIFIED: migration/context decisions; DESIGN CHOICE: component split]

```mermaid
flowchart LR
  S[Student] --> P[Protected RSC route]
  P --> V[Validate id and feature service]
  V --> C[Request-local typed client]
  C --> A[Strapi identity and FunctionAPI]
  A --> R{Current record scope}
  R -->|refused| F[Explicit refusal state]
  R -->|admitted| D[Domain operation and safe projection]
  D --> P
  S --> I[Editor, player or viewer island]
  I --> X[Validated server action]
  X --> C
```

## Standard Stack

Use the installed application stack, with no framework upgrades: `next: "16.3.6"`, `react: "19.2.4"`, `typescript: "5.9.3"`, `zod: "4.4.3"`, `vitest: "4.1.11"`, `@playwright/test: "1.58.2"`, `radix-ui: "1.6.7"`. Reuse installed semantic tokens, Lucide, and typed transport. [VERIFIED: `apps/lms/package.json`, quoted dependency values]

Native `<video controls>` consumes the existing approved playback result; no player SDK or source embed URL is needed. Semantic SVG/HTML with tables supplies the two charts; no chart or query dependency is needed. Explicit client state and server actions suffice for these bounded workflows. [DESIGN CHOICE: UI6-05; VERIFIED: `06-CONTEXT.md`, P6-06/18/20]

For mathematical test/practice content, narrowly port `@idambox/math-markdown` under `packages/math-markdown` per fixed D-19. Curate the source renderer/tests; retain only its required `\\(...\\)` and `\\[...\\]` math delimiters and escaped Markdown. The source explicitly disables HTML and Markdown image syntax; images must continue through reviewed file delivery. Set KaTeX trust and resource bounds explicitly, disable arbitrary image loading, unsafe protocols and raw HTML; ensure semantic CSS and local font assets. Do not copy source infrastructure, gallery URL proxies, UI palette classes or global editor extensions. [VERIFIED: `$LMS_SOURCE/packages/math-markdown/src/render-math-markdown.ts`, `html: false`, `linkify: false`, `md.disable('image')`; `docs/migration/lms/MIGRATION-BRIEF.md`, D-19; CITED: [Markdown security](https://github.com/markdown-it/markdown-it/blob/master/docs/safety.md), [KaTeX security/options](https://katex.org/docs/security)]

For PDF page/zoom controls and a text layer use `pdfjs-dist` directly, avoiding a second React wrapper. Bundle worker and resources locally and keep page rendering/cancel/dispose outside JSX. The official display and viewer layers support the retained intent; a canvas alone is not an accessible equivalent. [CITED: [PDF.js getting started](https://mozilla.github.io/pdf.js/getting_started/), [examples](https://mozilla.github.io/pdf.js/examples/)]

### Package Legitimacy Audit

| Candidate | Current observed version | Source | Audit result / disposition |
| --- | --- | --- | --- |
| pdfjs-dist | 6.5.438 | Official PDF.js release/docs and npm metadata | SUS: registry DNS lookup unavailable; revalidate before install |
| katex | 0.19.1 | Official KaTeX docs and cached npm response | SUS: registry DNS lookup unavailable; revalidate before install |
| markdown-it | 15.0.3 | Official project/docs and cached npm response | SUS: registry DNS lookup unavailable; revalidate before install |
| @types/katex | 0.16.8 | npm response only | Do not add if current KaTeX ships sufficient declarations; otherwise revalidate |
| @types/markdown-it | 14.2.0 | npm response only | Prefer actual package declarations if present; otherwise verify compatibility |

The audit command ran and returned unknown age/downloads/repository for each candidate; it did not find a specific malicious signal. Follow-up `npm view ... --fetch-retries=0 --fetch-timeout=3000` failed `ENOTFOUND registry.npmjs.org`; cached `version`/`time.modified` responses were available, but do not establish publish dates or complete legitimacy. No package was installed. Candidate versions are planning recommendations, not silently approved metadata. [VERIFIED: command output in this research session; CITED: [PDF.js release](https://mozilla.github.io/pdf.js/getting_started/), [KaTeX Node guide](https://katex.org/docs/node), [Markdown project](https://github.com/markdown-it/markdown-it)]

Record an execution-time provenance check before any local install, re-running registry metadata, postinstall review and compatibility checks under repository-pinned Node/pnpm. If metadata becomes available and the package is sound, pin the reviewed version, lockfile and reason; if a true suspicious result remains, do not install or improvise another package. Current unattended planning must not wait for input or present missing network metadata as an operator-approved contract change. Do not install `react-pdf`, a chart package, query client or video SDK. [DESIGN CHOICE under explicit unattended instructions; package audit limitation remains visible]

## Architecture Patterns and exact file seams

Reuse `apps/lms/src/features/classes/{classes-service.ts,classes-schema.ts,class-detail-view.tsx}`, `src/features/access/route-registry.ts`, `src/lib/auth/return-to.ts`, `src/features/shell/{result.ts,state-panel.tsx}` and `src/lib/api/server-client.ts`. Extend models with supplied parent identifiers and authorised summaries instead of rebuilding the shell. Every new route group owns bounded service/schema/view modules and its meaningful tests. [VERIFIED: files opened/listed in this session; intended future paths below are proposals]

Proposed new feature modules: `src/features/writing/`, `src/features/practice/`, `src/features/progress/`, `src/features/announcements/`, `src/features/media/`, `src/features/tests/` in `apps/lms`; proposed shared renderer `packages/math-markdown/`. Preserve actual route registry/type names when implementing. No broad new abstraction or API facade is required. [DESIGN CHOICE]

### Writing and release

Use `lms/list-writing-homeworks`, `lms/get-writing-homework`, `lms/list-writing-submissions`, `lms/get-writing-submission`, `lms/create-writing-submission`, `lms/update-writing-submission`, `lms/submit-writing-submission`. Fetching creates nothing. Create on first explicit save, retain returned id, reconcile ambiguous creation from own scoped data; never assume homework uniqueness. Submit waits for acknowledged latest text. Submitted text is read-only. [VERIFIED: `docs/references/specification.json`, those operationIds; `apps/backend/src/lms/scope/operations.ts:46-53`, writable `["submissionText"]`; `06-CONTEXT.md`, P6-08..10]

Release tests must hit the real server and recursively inspect JSON: no tutor/advisory fields before release, only reviewed fields after release, no advisory fields ever, zero is valid, reset/revocation removes access/stale browser feedback. The own-submission projector takes precedence even for an enrolled Tutor. The existing test covers published/releasedAt combinations; retain that evidence and add browser absent/present/reset checks. [VERIFIED: `apps/backend/src/lms/scope/projection.ts:60-81`, `SUBMISSION_RELEASE`, own precedence; `apps/backend/tests/lms-endpoints-writing-student.integration.test.ts:225-255`, release combinations and nested privacy]

### Test lifecycle and result

Split intro/start, question selection/timer, autosave queue, manual/expiry submit, and result/analysis into small execution plans after the lookup approval. UI timer recomputes continuous elapsed time; one-second debounce serializes complete desired snapshots. Manual submit cancels debounce, flushes current revision, then submits; expiry freezes and submits accepted answers. Result read refuses non-submitted/foreign work on the server; do not preload keys and hide them. [VERIFIED: `apps/backend/src/lms/attempts/start-save.ts`, expiry/elapsed/replacement; `apps/backend/src/lms/scope/projection.ts:191-207`, `if (record.attemptStatus !== "SUBMITTED" || ... ) throw`; `06-CONTEXT.md`, P6-12..16]

### Practice/progress/media/announcements

Practice uses `lms/list-question-sets`, `lms/get-practice`, `lms/create-practice-attempt`, and explicit result-page `lms/materialize-question-set`. Keep requestId/body identical on retry; new id means deliberate new attempt. Server decides due ordering/mastery. Progress uses only the three existing own aggregate operations; never regrade or double-normalize. [VERIFIED: `apps/backend/src/lms/practice/operations.ts:20-23,89-113`, operation constants and due ordering; `apps/backend/src/lms/progress/aggregates.ts:54-121`, ratio/percentage/null handling]

Use distinct `lms/get-class-recording` and `lms/get-homework-video` services, existing `lms/get-material`, `lms/get-file`, and `lms/list-announcements`/`lms/get-announcement`. The announcement plain-text baseline needs no renderer dependency; class/module discovery remains bounded and scoped. [VERIFIED: `docs/references/specification.json`, named operations; `apps/backend/src/lms/scope/projection.ts:256-259`, distinct resources]

## Don't Hand-Roll

| Problem | Use | Avoid |
| --- | --- | --- |
| Ownership/release | Existing Strapi policies/projectors | Browser visibility as security |
| Grading/mastery/scheduling | Existing backend services | Reimplementation in JSX |
| Private media access | Existing typed file operation and bounded bytes | Public URL, bearer URL, source proxy |
| Test definition lookup | Pending additive read | Unbounded list scan or Tutor preview |
| PDF parser | Reviewed PDF.js display/viewer | Custom PDF parser or inaccessible canvas-only view |
| Safe math | Narrow curated renderer package | Raw HTML/Markdown image or TeX trust |
| Controls/dialogs | Existing Radix/shadcn patterns | Hand-built focus trap |

These choices apply the inspected existing boundaries and the approved UI contract; they introduce no additional product capability. [DESIGN CHOICE: P6-06/19/21/22]

## Common Pitfalls

- A cached/first-page missing test is not absence. Pending detail-read tests must place an assigned test beyond 100 entries and use a fresh browser deep link. [VERIFIED: list has only bounded pagination; DESIGN CHOICE: regression fixture]
- Module projections are not complete test definitions; their `onlineTests: true` population is insufficient. [VERIFIED: `apps/backend/src/lms/http/academic.ts:25-31`, quoted population]
- A submit request's answers are not a final save. Test stale local changes at deadline and failed flush. [VERIFIED: existing late-submit regression named under G6-03]
- The CSRM bridge does not prove LMS admission; shell fixtures alone cannot close P6-24. [VERIFIED: bridge and harness sources under G6-02]
- Do not confuse response binary size with action request body limits: the action sends only a validated file identifier; maximum-size browser response proof remains required. [DESIGN CHOICE based on bounded handoff]
- Never confuse all-zero values with missing score/mastery. Never claim a full curriculum denominator or selector catalogue from one bounded metadata page. [VERIFIED: aggregate null/ratio implementation; DESIGN CHOICE: P6-18]
- Disable fixture skips by explicitly selecting auth mode and the real backend harness. Record actual counts, fixture flags and skipped tests. [VERIFIED: `apps/lms/playwright.config.ts`, authMode controls globalSetup; `06-CONTEXT.md`, P6-25]

## Suggested 14-plan decomposition

| Order | Small deliverable | Approval dependency |
| --- | --- | --- |
| 01 | Writing list/detail plus scoped entry navigation and bounded private image action | None |
| 02 | Writing editor/create/update/reconciliation | None |
| 03 | Confirmed acknowledged submit | None |
| 04 | Released marks with real server absence/presence/reset proof | None |
| 05 | Narrow safe math package and one-question practice/check/retry journey | None; local dependency provenance check |
| 06 | Own progress/trend/KP evidence with honest labels and table alternatives | None |
| 07 | Scoped class announcements/detail | None |
| 08 | Private PDF page/zoom/text layer and bounded byte browser proof | None; local dependency provenance check |
| 09 | Distinct recording/homework-video views and scoped launch links | None |
| 10 | Implement additive Student test detail after sole pending record is approved | lms-student-test-detail.md |
| 11 | Assigned test list/intro/explicit start-resume and deep links | Same record |
| 12 | Test selections/grouping/timer/autosave queue | Same record |
| 13 | Manual/expiry submit, reconciliation, result/analysis/materialize | Same record |
| 14 | Reached journey accessibility/isolation/security evidence and phase union gate | Same record for test journeys only |

The estimate is a size guide; split 05 or 13 if exact tasks exceed one execution run. Keep the independent journeys ahead of every gated plan and ensure plan 14 does not make their execution dependent on pending approval. Each plan should lead with a usable vertical slice and then expand failure/edge states, not create a phase-wide layer. [DESIGN CHOICE consistent with user ordering and about-14 estimate]

## Validation Architecture

### Infrastructure and exact standing selections

Use existing Vitest and Playwright. All following future tests are proposed names, not files claimed to exist. Existing backend files below were inspected/listed in this session. LMS browser commands must set `LMS_E2E_AUTH_MODE=oidc`; a new `e2e/student-real-backend.spec.ts` must explicitly compose the signed OIDC verifier and real backend runtime, and must not skip its critical tests. [VERIFIED: `apps/lms/package.json`; `apps/lms/playwright.config.ts`; `apps/backend/tests/helpers/lms-endpoint-runtime.ts`; DESIGN CHOICE: new test]

Every application plan runs `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint`, `pnpm --dir apps/csrm typecheck`, its explicit `vitest run <files>` and explicit journey E2E files. No backend execution for LMS-only code; real backend admission proof is a deliberate selected integration exception for the reached server workflow, not a blanket suite. No CSRM E2E or performance rerun for an app-only diff. [VERIFIED: `SingleAgentPrompt.md`, Validation scope; `docs/migration/lms/PHASES.md:5-12`; DESIGN CHOICE: per-plan evidence]

For reached backend tests first run:

```sh
pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Then use `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<selected>.integration.test.js` with exact files per plan. Do not run independent harnesses concurrently against the same build output. Changed route/grant/catalogue plans additionally run `authorization-matrix.integration.test.js`, `lms-authorization-matrix.integration.test.js`, `served-operations.integration.test.js`, `contract-catalogue.integration.test.js` and `pnpm --dir apps/lms api:check` / `pnpm --dir apps/csrm api:check`. Only lms regenerates its client; do not regenerate CSRM merely for additive LMS paths. [VERIFIED: backend `tests/tsconfig.json`, output `"../.tmp/tests-dist"`; current selected test files; `SingleAgentPrompt.md`, Validation scope and shared-client rule]

| Requirement | Proposed new LMS unit files | Proposed new E2E selection | Existing server selection |
| --- | --- | --- | --- |
| STU-01 | `src/features/writing/writing-service.test.ts`, `writing-schema.test.ts` | `e2e/writing.spec.ts` | `lms-endpoints-writing-student.integration.test.ts` for real admission proof |
| STU-02 | `src/features/writing/editor-state.test.ts`, `writing-actions.test.ts` | `e2e/writing.spec.ts` | Same writing file, selected lifecycle subtests |
| STU-03 | `src/features/writing/released-feedback.test.ts` | `e2e/writing-release.spec.ts` | Same writing file, release/nested privacy subtests; Tutor reset test when reached |
| STU-04 | `src/features/tests/test-service.test.ts`, `timer.test.ts`, `answer-snapshot.test.ts`, `autosave-queue.test.ts`, `submit-state.test.ts` | `e2e/online-test-player.spec.ts`, `e2e/student-real-backend.spec.ts` | `lms-endpoints-attempt-start.integration.test.ts`, `lms-endpoints-attempt-submit.integration.test.ts`, `lms-endpoints-attempt-freeze.integration.test.ts`; new detail file |
| STU-05 | `src/features/tests/result-service.test.ts`, `analysis-model.test.ts` | `e2e/online-test-result.spec.ts` | Submit file, mandatory real result gate/foreign/prerelease assertions |
| STU-06 | `src/features/practice/practice-service.test.ts`, `practice-state.test.ts` | `e2e/practice.spec.ts` | `lms-endpoints-practice.integration.test.ts` |
| STU-07 | `src/features/progress/progress-service.test.ts`, `progress-model.test.ts` | `e2e/progress.spec.ts` | `lms-endpoints-progress.integration.test.ts` |
| STU-08 | `src/features/media/private-file-service.test.ts`, `pdf-viewer.test.tsx`, `playback-service.test.ts` | `e2e/private-media.spec.ts` | `lms-endpoints-media.integration.test.ts` |
| STU-09 | `src/features/announcements/announcement-service.test.ts` | `e2e/announcements.spec.ts` | `lms-endpoints-content.integration.test.ts` |

Commands use repository-root invocation. Example future unit selection: `pnpm --dir apps/lms exec vitest run src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts`. Example future browser selection: `LMS_E2E_AUTH_MODE=oidc pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts`. Each plan must concretize its own names/commands and include them in exact files, not merely link this table. [DESIGN CHOICE; paths marked proposed]

Package plan runs package typecheck/lint/tests and the consuming practice/test reader tests. Preserve source math delimiter fixtures while adding raw HTML, unsafe links/images, trust, malformed math, resource bounds and semantic-style coverage. Shared renderer consumer tests include only actual imports; no CSRM regression suite if CSRM does not import the new package. [DESIGN CHOICE grounded in D-19/20 and Validation scope]

### Mandatory release and admission assertions

Writing: inspect raw real-Strapi payload and browser server-rendered content before release, after publish, after reset, with foreign Student and own enrolled Tutor. Assert no `aiDraft*` ever and no `tutor*`/score before release; reviewed fields appear only after both release conditions. Test mark zero versus null. Test results: real Strapi denies own in-progress/foreign results; detail/player/start/save responses contain no correctness, explanation, score or hidden key; only own submitted result exposes stored grading/analysis. A fixture-only browser pass cannot replace these server gates. [VERIFIED: project requirement SC2; projector/tests identified above; DESIGN CHOICE: new boundary assertions]

Journey actors: two Students in different classes, unenrolled person, Tutor without Student enrolment, enrolled Tutor and dual-application person. Include direct server actions, malformed ids/bodies, foreign deep links, revoked membership, 429/Retry-After, service failure and invalid responses. Reuse existing auth refresh/safe-return tests when modifying those modules. [VERIFIED: `06-CONTEXT.md`, P6-24; `apps/lms/src/lib/auth/{return-to.ts,auth.test.ts,proxy-refresh.test.ts}` listed this session]

Both themes at 375×812 and 1440×900, 320px reflow, 200% zoom, keyboard/focus, reduced motion, forced colours and non-populated states use selected journey specs plus new `e2e/student-accessibility.spec.ts`. Record actual per-theme execution, not a single theme claimed as both. Keep PDF text alternatives, semantic SVG/table equivalence, plain writing labels, restrained live regions, dialog focus/Escape, no autoplay. [VERIFIED: `06-UI-SPEC.md`, layout/accessibility contract; DESIGN CHOICE: selected spec]

### Sampling and evidence

Run meaningful units per task and selected journey browser evidence per plan. At phase close collect the union of reached checks and rerun only invalidated evidence. Record selected files, environment flags, counts/skips and unrun full suites in the phase directory. No full backend/CSRM/LMS suite is mandated here; milestone-wide full-suite closure remains Phase 9. No test pass is claimed by this research. [VERIFIED: P6-23/25 and dated gate amendment]

## Security Domain

Applicable controls are authentication/session preservation, access control, input/output validation and safe media/content rendering; no new cryptography is introduced. Keep the existing token verifier, session refresh and CSRF/same-origin protections. Every sensitive data fetch and mutation reaches Strapi with current credentials and current record scope. Private bytes must not add cross-person caches; question keys/advisory marks never enter prerelease payloads. [VERIFIED: AGENTS boundaries and inspected typed client/projector/media admission]

These controls correspond to authentication/session, access-control and validation categories; do not claim a formal standards certification or invent new numeric controls. Tests focus on wrong-app tokens, stale membership, direct actions, recursive payload absence, unsafe content and ephemeral media lifecycle. [DESIGN CHOICE: targeted threat coverage, no compliance claim]

## Assumptions Log and remaining execution prerequisites

| Item | Status | Required handling |
| --- | --- | --- |
| Binary framework serialization at existing max | Empirically proven, not full browser journey | Repeat through real built action/browser in media plan |
| PDF/math package complete registry audit | Network-limited; official identities known | Revalidate metadata/postinstall before local pinned install; no silent assumption |
| New Student test detail | Proposed, not approved | Sole pending record blocks only dependent plans |
| Deployment streaming/large files | Out of retained bounded contract | No promise or contract expansion |
| Live realm/media provider | Not required for deterministic proof | Use local signed OIDC and deterministic playback/bytes; no live calls |

No product decision is reopened. Missing metadata is explicitly not proof of incompatibility or a malicious package. No additional operator approval is fabricated. [DESIGN CHOICE under current planning instructions]

## Sources and confidence

Primary repository evidence: phase context/UI contract; fixed migration brief and amended phase gate; authoritative specification; inspected backend media, attempts, projections, progress and practice; real endpoint tests and OIDC runtime; LMS typed client, CSP, package scripts and browser configuration. Repository facts above carry exact source references and quoted discrete values where needed. Proposed future paths/operations are labelled as proposals. [VERIFIED: files read in this research session]

External primary references: [PDF.js getting started](https://mozilla.github.io/pdf.js/getting_started/), [PDF.js examples](https://mozilla.github.io/pdf.js/examples/), [KaTeX Node usage](https://katex.org/docs/node), [KaTeX security](https://katex.org/docs/security), [Markdown security](https://github.com/markdown-it/markdown-it/blob/master/docs/safety.md). External integration confidence is MEDIUM until installed compatibility/browser checks pass. Registry lookup failure is recorded, not papered over with assumed metadata. [CITED: linked official documentation]

Valid for this repository snapshot; re-read contract and approval record before execution. Research and pending proposal are complete; no implementation or approval has occurred.
