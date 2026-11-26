---
phase: 08-enrolment-exam-links-and-admin-authoring
reviewed: 2026-11-17
depth: standard
status: issues_found
diff_base: 734a6ad3
reviewed_head: 094a4774
files_reviewed: 115
findings:
  critical: 4
  warning: 21
  info: 28
  total: 53
---

# Phase 8 Code Review

Three standard-depth reviews of the 115 product source files Phase 8 added or changed, by area (exam core 32, admin extensions 60, LMS web 23). No shared package changed. The pilot re-checked each Critical against the source and the installed Strapi code before accepting it.

## Pilot verdict on the Criticals

| ID | Finding | Pilot check |
|---|---|---|
| A-CR-02 = C-CR-01 | All public and exam traffic reaches Strapi from the Next server with no client address, and no trusted peer is configured, so every visitor and exam taker shares one rate-limit bucket (5 enrolments per 15 min in total; 240 exam requests per min in total, about 40 concurrent takers with autosave). | **Confirmed.** `apps/lms/src/lib/api/public-client.ts` sets no forwarded address; `apps/backend/src/lms/public/limiter.ts` keys on the socket peer unless it is a configured trusted peer. One finding counted once. |
| A-CR-01 | No production mail transport is wired: `createMailer()` has a transport only for `stub`, and nothing calls `createResendTransport`. Outside the stub, every exam-link send fails with 503 after the new link has committed (superseding the working one); under the stub the link is discarded. | **Confirmed** (`apps/backend/src/platform/mailer/service.ts`). The local stub behaviour is by design for development; production delivery is not. |
| B-CR-01 | Admin pages read `error.response.status`, but Strapi 5.51's `FetchError` carries the status on `error.status` and `response` holds only `{ data }`. The approval panel never shows the 409 resolution state; the authoring page never shows 400/401/403/409 text; the 503 resend hint never appears. | **Confirmed** against `@strapi/admin@5.51.0` `getFetchClient.mjs` (`new FetchError(message, { data })`, then `fetchError.status = response.status`). The unit test builds a made-up error shape. |

Counts: 4 Critical as reported by the three parts, 3 distinct after merging the shared rate-limit finding.

## Pilot notes on selected Warnings

- **C-WR-01 confirmed and live-observed:** the backend's public class list has no campus field because the reviewed class model has no class-campus relation (`apps/backend/src/api/lms-campus/controllers/public-selection.ts`), so `/enrol` drops every class and says the campus has no open classes. Seen live on 2026-11-17. Fixing it needs a class-campus relation, which is a content-type change and needs an approved `lms-` contract-gap record. It bears on criterion 1's "choosing from the public campuses and classes".
- **A-WR-01** (a resend leaves an already-redeemed link alive) needs the contract record's dead-token and issue rules reconciled before code changes.
- **B-WR-09** (DOCX enrichment sends answer keys to the provider) matters only once an operator configures a real provider; fix before that.

## Part 1: exam-link tokens, public exam redemption, attempts, policies, seeds

Findings in this part keep the reviewer's IDs; cite them as A-<ID> (for example A-CR-01).

## Phase 8: Code Review Report (part 1 of 3)

**Reviewed:** 2026-11-17T11:11:20Z
**Depth:** standard
**Files Reviewed:** 32
**Status:** issues_found

### Summary

I reviewed the Phase 8 hunks (`734a6ad3..094a4774`) for exam-link issue, revoke and redemption, the token and app-enabled policies, the attempt-service exam seam, the delivery and token write guards, the limiter, the AI authoring config and provider, and the bootstrap and seed changes. For the CSRM seed files I reviewed only the Phase 8 hunks. Every listed file except `seed-assessment-navigation-lifecycle.ts` is identical at HEAD. That file changed again after 094a4774, and I reviewed it at 094a4774.

**Checks that passed:**

- **Release gate (P8-10).** It holds and fails closed. All four exam responses are checked by `validateLmsValue` against closed schemas. I walked every object reachable from `LmsExamSessionResponse`, `LmsStartOnlineTestAttemptResponse`, `LmsSaveOnlineTestAttemptResponse` and `LmsExamSubmitResponse`. Each one has `additionalProperties: false`, and none declares `isCorrect`, a score, an explanation, a percentage or a result field. Submit returns only `{attemptStatus, submittedAt}` (`controller.ts:48`).
- **Token handling.**
  - The token is `randomBytes(32)` base64url, with a canonical-form check (`token-service.ts:22-26`).
  - Only the SHA-256 hex is stored.
  - The clear token reaches only the mailer and does not appear in any error message or log line. A transport exception is swallowed at `token-service.ts:92`.
  - The token travels only in the header.
  - The exam routes are `auth: false` and admit only through `global::lms-exam-token`.
- **Uniform 404.** Unusable tokens give one `examFailure(404)` body. Domain 403s are mapped to 404 in `controller.ts:57`.
- **Transactions.** Issue, revoke, redeem and submit all serialize on the assignment lock (`lockExamAssignment`). On SQLite the writer lock is reserved before the first read. Mail is sent after commit.

**Main defects:**

1. The send path can never deliver mail outside the stub provider, because nothing in the backend wires a real mail transport.
2. The exam limiter's per-address budget is keyed on the LMS web server's address, not the taker's. The exam transport is Next.js server actions with no forwarded address, so every taker shares one budget of 240 requests per minute.

The other findings cover contract drift (a redeemed token survives a resend; LMS-off non-canonical paths return 403), a database-guard bypass through `createMany`, and an admin send that refuses (404) before the test opens and sends dead links after the attempt is submitted.

### Critical Issues

#### CR-01: Exam-link send never delivers mail outside the stub provider, and every attempt rotates the token

**File:** `apps/backend/src/lms/exam/token-service.ts:85`; root cause in `apps/backend/src/platform/mailer/service.ts:11`
**Issue:** `issueExamLink` calls `createMailer()` with no transport. `createMailer` resolves a transport only for the stub provider (`options.transport ?? (config.provider === "stub" ? stubEmailTransport : undefined)`). Nothing in `apps/backend/src` calls `createResendTransport` (`grep` finds only its definition at `platform/mailer/resend-transport.ts:16`), and `issueExamLink` is the only production caller of `createMailer`.

So in any environment that is not development or test:
- `IDAMBOX_MAIL_PROVIDER=resend` gives `transport === undefined` and `MAIL_NOT_CONFIGURED`.
- An unset provider under `NODE_ENV=production` gives `unconfigured`.

Either way, every send returns 503. Because the send transaction commits before mailing (`token-service.ts:65-83`), each failed send also:
- supersedes every unredeemed token, killing any link that previously worked;
- increments `sendCount`;
- records `sentAt` and `lastSentBy`.

The net effect is that an administrator in production can never deliver a link, and every retry invalidates the previous one. With the stub provider (development and UAT), the send reports success while the clear token is discarded, so nobody can open the link. Integration tests pass only because they inject `options.mailer`.

**Fix:** Build the production transport where the mailer is composed, and refuse a send before the transaction when mail is unavailable:
```ts
// platform/mailer/service.ts
const transport = options.transport ?? (config.provider === "stub" ? stubEmailTransport
  : config.provider === "resend" ? createResendTransport({ apiKey: config.apiKey, http: fetchMailHttp }) : undefined);

// token-service.ts, before host.db.transaction(...)
const mailer = options.mailer ?? createMailer();
if (!mailerAvailable(mailer)) return examFailure(503); // no token rotation when mail cannot be sent
```
Also add a backend test that boots with `IDAMBOX_MAIL_PROVIDER=resend` and an injected HTTP double, without `options.mailer`.

#### CR-02: The exam per-address budget is shared by every taker, because all exam traffic arrives from the LMS web server

**File:** `apps/backend/src/lms/public/limiter.ts:126-132`; `apps/backend/src/policies/lms-exam-token.ts:28-29`
**Issue:** `claimExam` keys `EXAM_ADDRESS_BUDGET` (240 requests per minute) on `ipFor(ctx)`. `ipFor` returns the TCP peer unless that peer is listed in `LMS_PUBLIC_TRUSTED_PEERS` and sends `X-Forwarded-For`.

The exam transport is Next.js server actions (P8-12). `apps/lms/src/features/exam/exam-service.ts:17-28` builds the Strapi request from the server and does not set `X-Forwarded-For`. `LMS_PUBLIC_TRUSTED_PEERS` is set nowhere in `apps/backend/config` or `.env.example`. So every exam request from every taker has the same peer, the LMS web server, and one 240-per-minute bucket covers the whole deployment.

The player autosaves one second after each change (`apps/lms/src/features/tests/autosave-queue.ts:39`). About 40 concurrent takers each answering every 10 seconds exhaust the bucket. From then on, every taker's saves, session reads and submits get 429. A timed test then risks losing answers at the deadline, which breaks P8-12 ("Never lose the taker's answers"). The contract's `exam-address:<client address>` dimension is not actually implemented.

**Fix:**
- Have the exam server actions forward the browser's address as a single-hop `X-Forwarded-For` taken from the incoming request.
- Configure the LMS web server's address in `LMS_PUBLIC_TRUSTED_PEERS` for every deployed stack.
- Until that is in place, size the address budget for the shared-peer topology.
- Add a backend test where two different forwarded addresses through one trusted peer get independent budgets.

### Warnings

#### WR-01: A redeemed token survives a resend, contrary to P8-08 and the contract's "Dead token" rule

**File:** `apps/backend/src/lms/exam/token-service.ts:71-74`
**Issue:** Issue supersedes only tokens with `usedAt: { $null: true }`. Once token A has been redeemed (start sets `usedAt`), a resend leaves A valid until its redeemed window ends, alongside the new token B. That conflicts with:
- P8-08: "After submit, revoke, expiry or a newer link, the token is dead."
- The contract's Dead-token rule: "after submit, revoke, supersede or expiry".
- The contract's statement that reads and saves are allowed "until expiresAt, submit, revoke or supersede".

The contract's Issue bullet ("every token ... with `usedAt` null") contradicts its own Dead-token rule, and the implementation follows the narrower bullet. As it stands, an administrator who resends because a link leaked cannot kill the leaked, already-redeemed link without revoking the whole assignment. The only supersede test (`tests/lms-exam-links.integration.test.ts:81`, `tests/lms-exam-redemption.integration.test.ts:61-62`) covers unused tokens only.
**Fix:** Settle the contract first. If P8-08 governs, expire every live token of the assignment on issue (`expiresAt: { $gt: now }` without the `usedAt` filter). The taker then resumes the same in-progress attempt with the new link, because resolution allows an `IN_PROGRESS` attempt. Add a test for "redeemed token, resend, old token 404".

#### WR-02: With LMS off, non-canonical exam paths answer 403 "LMS application behavior is disabled." instead of the uniform 404

**File:** `apps/backend/src/policies/idambox-app-enabled.ts:34-35`
**Issue:** The LMS-off exam branch matches `EXAM_OPERATIONS[`${method}:${path}`]` on the exact path. The router matches paths case-insensitively and with a trailing slash, as the repo itself notes at `apps/backend/src/middlewares/lms-public-body.ts:12`.

So `GET /api/v1/lms/exam/session/` or `/api/v1/lms/exam/SESSION` still reaches this policy, misses the map, and falls through to `policyContext.forbidden("LMS application behavior is disabled.")`, which returns 403 with a body naming the disabled application. The contract requires that "with LMS off every exam route answers 404" with one identical body. With LMS on, the exam policy's own lookup fails closed to 404, so the leak is limited to the LMS-off case.
**Fix:** Normalize before the lookup in both policies, as `lms-public-body.ts` does:
```ts
const key = `${request?.method}:${String(request?.path ?? "").toLowerCase().replace(/\/+$/, "")}`;
```

#### WR-03: The assignment delivery-field database guard is bypassed by `createMany`

**File:** `apps/backend/src/lms/model/attempt.ts:182-183` (subscribed for `beforeCreateMany` at `apps/backend/src/lms/register.ts:126`)
**Issue:** For `beforeCreateMany`, Strapi passes `params.data` as an array (`@strapi/database/dist/entity-manager/index.js:248-255`). `Object.keys(SERVER_OWNED_ASSIGNMENT_FIELDS).some(field => data[field] !== undefined)` looks up `sentAt`, `revokedAt` and the other keys on the array itself. They are always `undefined`, so the guard returns early.

As a result, `strapi.db.query(ASSIGNMENT).createMany({ data: [{ ..., revokedAt, sentAt, sendCount: 99, lastSentBy }] })` writes server-owned delivery fields without the capability. That breaks the invariant documented at `attempt.ts:178` ("Ordinary database writes may only restate delivery values"). The token guard is not affected, because its identity check `event.params.data !== cap.data` refuses arrays.
**Fix:**
```ts
const rows = Array.isArray(event.params.data) ? event.params.data : [event.params.data ?? {}];
if (!rows.some(row => Object.keys(SERVER_OWNED_ASSIGNMENT_FIELDS).some(field => row?.[field] !== undefined))) return;
if (Array.isArray(event.params.data)) return serverOwned(); // no capability writes in bulk
```

#### WR-04: An admin cannot send a link before the test window opens, and gets an opaque 404

**File:** `apps/backend/src/lms/exam/token-service.ts:69-70`
**Issue:** `issueExamLink` reuses the redemption predicate `usableAssignment(assignment, now)`. That predicate returns null when `test.startDate > now`, so sending a link for a scheduled test before it opens returns 404 "Exam link unavailable." to the administrator. The same opaque 404 covers a missing assignment, an ended test, an `OFFLINE` test or a broken test shape.

The contract's Issue rule refuses only a revoked assignment (409). It does not ask for the redemption-time window to gate issuance, and the token's own TTL plus the redemption-time `startDate` check already stop early use.
**Fix:** Split the predicates. On issue, check only the structural conditions (student present, `ONLINE`, test-type shape, not ended) and leave `startDate` to redemption. Return a distinct admin-facing status (for example 409 with a reason) for "test ended" or "not an online test", since the admin route is not bound by the public uniform-404 rule.

#### WR-05: Send issues and mails a dead link when the Student's attempt is already submitted or non-online

**File:** `apps/backend/src/lms/exam/token-service.ts:65-83`
**Issue:** Issue never checks the student's attempt for the test. `resolveExamToken` (`token-service.ts:120-123`) and `recheckExamAdmission` (`admission.ts:27-30`) refuse any token whose student and test already has a `SUBMITTED` or non-`ONLINE` attempt. So a send after submission:
- reports success to the admin;
- increments `sendCount` and sets `sentAt`;
- emails a link that is dead on arrival (404).

Nothing tells the administrator why.
**Fix:** Inside the issue transaction, after the assignment lock, look up the attempt for the student and test, and refuse with 409 when it exists and is not `IN_PROGRESS`/`ONLINE`.

### Info

#### IN-01: Response-schema failures surface as client 400 "Invalid LMS input"

**File:** `apps/backend/src/lms/exam/controller.ts:37,49,53`
**Issue:** `validateLmsValue` throws `status: 400, "Invalid LMS input: <path>"` (`schemas.ts:9-11`). On a response, a mismatch is a server fault. It fails closed, which is correct for the release gate, but the taker's client reads it as a malformed request and the response path is echoed back.
**Fix:** Wrap response validation in the exam controller and rethrow as a 500 or 503 without the path.

#### IN-02: No audit trail for exam-link send and revoke

**File:** `apps/backend/src/lms/exam/token-service.ts:59-109`
**Issue:** The contract describes audit events carrying only the assignment id and the token's database id, but `lms/exam/**` and `lms/admin/exam-links.ts` emit no audit or outbox event. Send and revoke history is limited to the last `lastSentBy`/`revokedBy` values, and `sendCount` loses who sent earlier links.
**Fix:** Emit an `lms.exam-link.sent` or `lms.exam-link.revoked` event (assignment id, token row id, admin id) inside the same transaction.

#### IN-03: A malformed `LMS_PUBLIC_URL` is silently ignored until a send fails with 503

**File:** `apps/backend/src/lms/exam/config.ts:10-18`; `apps/backend/src/index.ts:75`
**Issue:** Boot validates the TTL but discards a malformed origin (trailing slash, upper-case host, path) without any message. Every send then returns 503 with no log line. A trailing slash is the most common form of this misconfiguration.
**Fix:** When LMS is enabled and `LMS_PUBLIC_URL` is set but invalid, log a boot warning naming the setting, without echoing the value.

#### IN-04: `csrmUatFixturesEnabled` and `describeSeedPlan` ignore their `env` parameter for the development-identity gate

**File:** `apps/backend/src/bootstrap/seed-plan.ts:23,40`
**Issue:** Both accept `env` but call `developmentIdentityEnabled()`, which reads `process.env`. A caller or test that passes a custom `env` gets a mixed decision.
**Fix:** Give `developmentIdentityEnabled` an `env` parameter and pass it through.

#### IN-05: CSRM workflow fixtures, including an explicit Security Analyst fixture person, can now load under `NODE_ENV=production`

**File:** `apps/backend/src/bootstrap/seed-plan.ts:11-24`; for example `apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts:113`
**Issue:** Before this change, the CSRM workflow fixtures required the development identity, which is development-only. They now also load with `IDAMBOX_SEED_CSRM_UAT=true` when `IDAMBOX_STACK` is `local` or `demo`, even under `NODE_ENV=production`. `IDAMBOX_STACK` is a self-declared label, not proof of environment. The comment at `seed-assessment-navigation-lifecycle.ts:13` now says the second Security Analyst stays out of "every deployment but development and the UAT stacks".

This is opt-in by two flags, so I rate it Info. It is still a CSRM-side behaviour change made in an LMS phase.
**Fix:** Record the decision (operator approval) in the CSRM workstream, and consider refusing the UAT seeds when a production marker is present, such as a non-UAT Keycloak realm or the CSRM environment.

#### IN-06: `registerExamTokenRelationGuard` is not idempotent and silently skips when no entity manager exists

**File:** `apps/backend/src/lms/register.ts:155-167`
**Issue:** The advisory guard below it uses a `Symbol.for(...)` marker to avoid double-wrapping, but this one does not. A second `registerLmsModel` on the same host would wrap the methods twice. It is harmless functionally but inconsistent. `if (!manager) return;` also leaves the token relation path unguarded without a trace.
**Fix:** Use the same marker pattern as `registerAdvisoryRelationGuard`, and add a comment or assertion for the no-entity-manager case.

---

_Reviewed: 2026-11-17T11:11:20Z_
_Depth: standard_

## Part 2: Strapi admin extensions (authoring, DOCX, OMR, assignments, approval panel)

Findings in this part keep the reviewer's IDs; cite them as B-<ID> (for example B-CR-01).

## Phase 8: Code Review Report (part 2 of 3: Strapi admin extensions)

**Reviewed:** 2026-11-17T11:12:44Z
**Depth:** standard
**Files Reviewed:** 60
**Status:** issues_found

### Summary

Scope: the shared admin entry, the LMS admin pages (authoring, offline exams, test assignments, approval panel, math-markdown input), the admin route registrars and path boundaries, the authoring domain, the DOCX/OMML import pipeline, and the OMR import and materialisation.

Every claim below was checked against the current source and, where it depends on framework behaviour, against the installed Strapi 5.51 / design-system 2.2.3 / koa-body 6.0.1 code in `node_modules`.

**What holds up:**
- **Route authorization.** Every LMS admin route has `global::idambox-app-enabled` (lms), `admin::isAuthenticatedAdmin` and `admin::hasPermissions` with its registered action, and most handlers recheck the session and action. The features route's empty `actions: []` is a deliberate pass-through, since the framework's `every([])` is true and the handler enforces the "any LMS action" rule. Admin routes are mounted with prefix `''` (`@strapi/core/dist/services/server/admin-api.js`), so the `^/lms/...` boundary regexes do match the real paths, and LMS-off requests get a 404.
- **XML safety.** The DOCX parser rejects DOCTYPE/ENTITY declarations, CDATA and non-UTF-8 parts. It bounds entries, decompressed bytes (cumulative, from actual output), XML elements, attributes, depth, paragraphs, inlines, formulas and images. Relationship targets resolve only to parts inside the archive. Saxon's file and HTTP platform hooks are disabled for the synchronous transform, so I found no XXE, zip-bomb or path-traversal path.
- **Temp files.** Uploads are removed by `global::csrm-multipart-cleanup`.
- **Exam links.** Send/revoke responses carry no token material (`token-service.ts:94`).
- **AI calls.** They go through `requestJsonCompletion`, with settings from config and the deterministic provider as the default.

**Main defects:**
- **CR-01.** The admin UI reads the HTTP status from a property Strapi's fetch client never sets. As a result:
  - The approval panel can never show the required 409 "resolution" state.
  - The authoring page never shows the server's validation message.
  - The unit test passes only because it uses a made-up error shape.
- **WR-01.** The approval confirm dialog lets a second approval go out while the first is still in flight.
- **WR-02.** The DOCX import silently drops option images.
- **WR-03.** The authoring page cannot keep offline tests saveable.
- **WR-04.** Deleting a test leaves its assignments orphaned.
- **WR-05.** The 4 MiB authoring payload limit can never be reached, because of the 1 MiB JSON body limit.

### Narrative Findings (AI reviewer)

### Critical Issues

#### CR-01: Admin pages read `error.response.status`, which Strapi's FetchError never has, so 409, 400, 401, 403 and 503 handling is dead

**File:** `apps/backend/src/admin/lms/approval-panel.tsx:24`, `apps/backend/src/admin/lms/authoring/state.ts:20-25`, `apps/backend/src/admin/lms/test-assignments/page.tsx:13`
**Issue:**
- **How the fetch client reports errors.** Strapi 5.51's fetch client (`@strapi/admin/dist/admin/admin/src/utils/getFetchClient.mjs:219-229`) throws `new FetchError(result.error.message, { data: result })` and then sets `fetchError.status = response.status`. So `error.response` is `{ data }`, the HTTP status is on `error.status`, and `error.response.status` is always `undefined`.
- **Approval panel.** `approvalOutcome(status ?? 0)` always returns `"failure"`. The P8-05 / ENR-02 requirement to "show the 409 resolution case as an instruction to resolve the identity" is never met: an existing-identity conflict is reported as a generic failure, and `entry.refetch()` is skipped.
- **Authoring page.** `requestFailure` never reaches its 409, 401/403 or 400 branches. Every save, confirm or delete failure shows "The request failed… reload the saved test before retrying an uncertain save." The server's aggregated validation message (for example "Offline question order must contain every number…") is thrown away, so authors cannot find out why a save was refused.
- **Test assignments page.** `failureText` never matches 503, so the resend guidance for a committed-but-undelivered link is never shown.
- **Why the tests pass.** `tests/lms-authoring-admin-state.unit.test.ts:19` feeds a made-up `{ response: { status } }` object, which hides the defect.

**Fix:**
```ts
// shared helper, e.g. admin/lms/decisions.ts
export function failureStatus(error: unknown): number | undefined {
  const value = error as { status?: unknown; response?: { status?: unknown } } | null;
  const status = value?.status ?? value?.response?.status;
  return typeof status === "number" ? status : undefined;
}
export function failureMessage(error: unknown): string | undefined {
  const message = (error as { response?: { data?: { error?: { message?: unknown } } } })?.response?.data?.error?.message;
  return typeof message === "string" && message ? message : undefined;
}
// approval-panel.tsx
catch (error) { outcome = approvalOutcome(failureStatus(error) ?? 0); }
// authoring/state.ts
const status = failureStatus(error);
if (status === 400) return failureMessage(error) ?? "Check the fields and answer key. Your draft is retained.";
```
Update the unit tests to construct errors in the real shape, for example `Object.assign(new Error("x"), { status: 409, response: { data: { error: { status: 409, message: "…" } } } })`.

### Warnings

#### WR-01: The approval confirm action resets state to "idle" while the request is in flight, so a second approval can be sent

**File:** `apps/backend/src/admin/lms/approval-panel.tsx:36,47`
**Issue:**
- **Why the state is lost.** `Dialog.Action` is Radix `AlertDialog.Action` rendered `asChild` (design-system `Dialog.d.ts:43`). Radix's Slot runs the child's `onClick` first. `approve()` therefore calls `setState("saving")`, and then the Action's close handler calls `onOpenChange(false)`, which runs `setState("idle")`. Both updates are batched in one event, so the panel ends in `"idle"`.
- **Effect while the request runs.** The button is enabled, the "Approving…" label and loading spinner never appear, and the status line shows the idle text. The administrator can open the dialog again and confirm a second POST.
- **Effect on the final state.** It depends on which response arrives last. A late 409 from the duplicate request can overwrite the success state.

**Fix:** Do not wrap the confirm button in `Dialog.Action`, or make `onOpenChange` ignore closing while `state === "saving"`. Add a ref-based in-flight guard:
```tsx
const inFlight = useRef(false);
const approve = async () => { if (inFlight.current) return; inFlight.current = true; setState("saving"); try { … } finally { inFlight.current = false; } };
<Dialog.Root open={state === "confirm"} onOpenChange={open => { if (!open) setState(s => s === "confirm" ? "idle" : s); }}>
…<Button fullWidth onClick={() => void approve()}>Confirm approval</Button>   // not inside Dialog.Action
```

#### WR-02: DOCX import loses every option's image reference whenever any image in the document was skipped

**File:** `apps/backend/src/lms/docx/index.ts:107-110`
**Issue:**
- **The defect.** When `dropped.size > 0` (one external, missing or unreadable image anywhere in the document), `cleanQuestion` rebuilds each option as `{ text, isCorrect }` and omits `imageRef`, including for options whose images resolved correctly.
- **Why the image disappears.** `questions.ts:86` has already removed the option's image placeholder from its text. As a result, `enrichment.ts:18` no longer appends `⟦image:…⟧`, and the image disappears with no placeholder in the draft.
- **What the author sees.** An image-only option becomes an empty option. A text-plus-image option silently loses its image. The save-time placeholder guard cannot catch this, because no placeholder remains.

**Fix:**
```ts
options: question.options.map((option) => ({
  text: stripDroppedAnchors(option.text, dropped),
  isCorrect: option.isCorrect,
  ...(option.imageRef && !dropped.has(option.imageRef) ? { imageRef: option.imageRef } : {}),
})),
```
Add a fixture with one external image and one embedded option image.

#### WR-03: The authoring page cannot set delivery mode or question order, so offline tests become unsaveable after any question is added or removed

**File:** `apps/backend/src/admin/lms/authoring/page.tsx:38,91-103`, `apps/backend/src/admin/lms/authoring/question.tsx:4-24`, `apps/backend/src/lms/authoring/validate-payload.ts:269-278`
**Issue:**
- **No delivery-mode control.** The editor has no control for `deliveryMode`: `blankTest()` and the DOCX import are always `"online"`. The offline exam page hint (`offline-exams/page.tsx:57`) still sends operators to "LMS online tests" for an offline test that this page cannot create.
- **No order field.** Question `order` cannot be edited either. Removing a question leaves a gap, and `nextOrder()` appends `max + 1`.
- **Effect on offline tests.** `collectOfflineProblems` requires offline orders to be exactly 1..N, which runs on every save through `validateAuthoringPayload`. Any add or remove on a loaded offline test therefore produces a payload the server rejects. Because of CR-01, the author does not even see the reason.

**Fix:** Add a delivery-mode select (disabled once the test has questions, matching the model rule). Renumber orders contiguously on add, remove and move, at least for offline tests. Alternatively, have the server renumber offline orders before validation.

#### WR-04: Deleting a test with no attempts orphans its assignments and their exam links

**File:** `apps/backend/src/lms/authoring/service.ts:79-95`; `apps/backend/src/lms/admin/assignments/service.ts:79-84`
**Issue:**
- **No check for assignments.** `changeDraft(…, "delete")` checks only `hasSubmissions`. The model's delete rule (`lms/model/online-test.ts:99`) refuses only when questions or passages exist, and those are deleted first.
- **What is left behind.** `lms-online-test-assignment` rows (`onlineTest` is `required: true`, manyToOne) survive with a null test. Their unredeemed exam-attempt tokens also stay in the database.
- **Effect on listings.** `listAssignments` counts these orphans in `total` but skips them in `data` (`if (!student || !test) continue;`), so pagination and "N assignments" are wrong for the student filter.

**Fix:** Inside the same transaction, refuse with 409 when any assignment references the test. Alternatively, revoke and delete the assignments and their tokens explicitly:
```ts
if (await host.db.query("api::lms-online-test-assignment.lms-online-test-assignment").count({ where: { onlineTest: { documentId: id } } }))
  authoringFailure(409, "Revoke and remove this test's assignments before deleting it.");
```

#### WR-05: The authoring payload limit (4 MiB) cannot be reached because `strapi::body` keeps koa-body's 1 MiB JSON limit

**File:** `apps/backend/src/lms/authoring/service.ts:27`; `apps/backend/config/middlewares.ts:22-31`
**Issue:**
- **The limit mismatch.** `strapi::body` sets `formLimit` and formidable limits but not `jsonLimit`, so koa-body 6.0.1's default `'1mb'` applies (`koa-body/lib/types.js:31`). `validateTree` advertises 4 MiB and 2000 questions, and the DOCX parser accepts 2000 questions and 2000 formulas.
- **Effect on large imports.** A large import parses and renders but can never be saved. The PUT or POST fails at koa-body with 413 before the handler runs, and because of CR-01 the author sees a generic "uncertain save" message.

**Fix:** Pick one limit. Either raise `jsonLimit` to 4 MiB for the `/lms/online-tests` admin routes (for example with a route-scoped body config), or lower the server constant to 1 MiB. Either way, check `JSON.stringify(draft).length` in `saveProblem` with a clear message.

#### WR-06: The offline exam date defaults to the UTC calendar date, so mornings in UTC+ time zones record the previous day

**File:** `apps/backend/src/admin/lms/offline-exams/page.tsx:14`
**Issue:**
- **The defect.** `new Date().toISOString().slice(0, 10)` is the UTC date. For an operator in Australia (UTC+10/+11), every import before 10:00/11:00 local time defaults to yesterday.
- **Effect.** `exactCalendarDate` (`materialize.ts:23-30`) stores the chosen date as `submittedAt` for every sheet. An operator who accepts the default silently records the wrong exam date.

**Fix:**
```ts
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
```

#### WR-07: MathInput echoes external value changes back through `onChange` and into the undo history

**File:** `apps/backend/src/admin/lms/math-input.tsx:49-51,57`
**Issue:**
- **The defect.** The prop-sync effect replaces the whole document with a normal transaction. That transaction (a) passes through the `updateListener`, which calls the parent's `onChange` with a value the parent just supplied, and (b) is recorded in CodeMirror history.
- **Effect in the authoring page.** The echoed `onChange` calls `edit()`, which sets `dirty` and clears every review tick (`page.tsx:37`) on programmatic updates such as "Use explanation" and "Reset to imported draft".
- **Effect in the Content Manager.** When the field is reused (same `name`, for example on a locale switch), Ctrl+Z restores the previous document's text into the current entry.

**Fix:** Mark sync transactions and skip them:
```ts
const external = Annotation.define<boolean>();
view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next }, annotations: [external.of(true), Transaction.addToHistory.of(false)] });
// in updateListener: if (update.docChanged && !update.transactions.some(t => t.annotation(external))) { … onChange … }
```

#### WR-08: Assignment candidate lookup swallows every error, including database failures

**File:** `apps/backend/src/lms/admin/assignments/service.ts:96-97`
**Issue:**
- **The defect.** `try { candidates = … } catch { candidates = []; }` is meant to absorb the 404/409 from `assignableTest`. It also hides connection, query and permission errors.
- **Effect.** The page then reports "Every Student in this class is assigned, or this test cannot be assigned" (`test-assignments/page.tsx:96`). An outage looks like a valid, empty state, and nothing is logged.

**Fix:** Catch only the expected domain refusal:
```ts
catch (error) { if ((error as { status?: number })?.status === 409 || (error as { status?: number })?.status === 404) candidates = []; else throw error; }
```

#### WR-09: DOCX enrichment sends whole questions, answer keys included, to the provider, although the API is typed for `{ order, body }`

**File:** `apps/backend/src/lms/docx/enrichment.ts:23-24` (with `apps/backend/src/lms/ai/authoring-provider.ts:6,10`)
**Issue:**
- **The defect.** `docxSuggestions` declares `questions: readonly { order: number; body: string }[]` and serialises the argument with `JSON.stringify(questions)`. `importDocx` passes full `AuthoringQuestionInput` objects, so structural typing lets every option text, every `isCorrect` flag, points and the imported explanation through.
- **Effect.** When an operator configures `LMS_AI_DOCX_PROVIDER=openai-compatible`, each import ships the complete answer key of an exam draft to a third party. The declared contract and the T-08 data-minimisation intent suggest that was not meant to happen.

**Fix:** Project explicitly before the call, for example `questions.map(q => ({ order: q.order, body: q.body, options: q.options.map(o => o.text) }))`, and decide deliberately (and record) whether correctness flags may leave the system.

#### WR-10: Impossible-state guard: second `targetFingerprint` check in `parseConfirmBody`

**File:** `apps/backend/src/lms/omr/contract.ts:192-197`
**Category:** necessity
**Issue:** The guarded state cannot occur. Lines 182-188 have already thrown unless `input.targetFingerprint` is a non-empty string of at most 200 characters, so at line 193 the value is never `undefined`, never a non-string and never longer than 200.
**Fix:** Delete lines 192-197.

### Info

#### IN-01: Expected 4xx refusals are thrown as plain `Error`s and logged at error level

**File:** `apps/backend/src/lms/authoring/service.ts:15-17`, `apps/backend/src/lms/admin/assignments/service.ts:16-18`, `apps/backend/src/lms/admin/extensions.ts:32-36`, `apps/backend/src/lms/admin/assignments/routes.ts:29-30`
**Issue:** These errors are not `@strapi/utils` `ApplicationError`/`HttpError` instances. They reach `strapi.log.error(error)` in `@strapi/core/dist/middlewares/errors.js:26` before being formatted, so every validation refusal, 404 and 409 is logged as a server error with a stack trace.
**Fix:** Throw `errors.ValidationError`, `errors.NotFoundError`, `errors.ForbiddenError` or `errors.UnauthorizedError` from `@strapi/utils`. Their mapping matches the statuses used.

#### IN-02: The OMR run-proof HMAC key is the admin JWT secret itself

**File:** `apps/backend/src/lms/omr/run-proof.ts:91-94`
**Issue:** `admin.auth.secret` signs admin session tokens and also OMR proofs. The `lms-omr1.` prefix prevents practical cross-use, but key reuse across purposes is avoidable.
**Fix:** Derive a purpose key, for example `hkdfSync("sha256", secret, "", "lms-omr-run-proof-v1", 32)`.

#### IN-03: DOCX import runs fully synchronously on the shared backend's event loop

**File:** `apps/backend/src/lms/docx/zip-reader.ts:286`, `apps/backend/src/lms/docx/xml.ts:79-88`, `apps/backend/src/lms/docx/enrichment.ts:8-13`
**Issue:**
- **The blocking work.** `inflateRawSync` handles up to 64 MiB of output. XML validation and parsing handle parts up to 16 MiB. Up to 2000 Saxon transforms run back to back.
- **Effect.** One import can stall CSRM and LMS requests on the same process for seconds.
- **Related.** `readDocxUpload` also copies the upload to a second temp directory before reading it (`authoring/routes.ts:26-30`), which adds I/O without adding safety.

**Fix:** Run the parse in a worker thread with a time budget, and read the formidable temp file directly.

#### IN-04: Authoring accepts any upload file id for question and option images

**File:** `apps/backend/src/lms/authoring/service.ts:29,34`; `apps/backend/src/lms/authoring/build-question-data.ts:67,141`
**Issue:** Media ids are only checked to be positive integers, so an author can link a CSRM-owned file to an LMS question. Downloads still fail closed, because `lms/media/file-owners.ts` enforces the `lms/` storage namespace. The write still pollutes CSRM files' morph relations.
**Fix:** At save, check that each referenced file's `hash` is in the LMS namespace (`assertStorageKey` with `expectedApplication: "lms"`).

#### IN-05: The import's title and duration fallbacks are dead or produce invalid values

**File:** `apps/backend/src/lms/docx/enrichment.ts:20`; `apps/backend/src/lms/docx/header.ts:42-49`
**Issue:** `parseHeader` returns `""` for a missing title, so `draft.title ?? "Imported test"` never applies. It returns `0` for a missing duration, so the draft carries `durationSeconds: 0`, which the save validator rejects.
**Fix:** Use `draft.title || "Imported test"`, and map `0` to `null` (untimed) or leave it for the author with a visible warning.

#### IN-06: `POST /online-tests/:testId/reset` is a second PUT and the UI never calls it

**File:** `apps/backend/src/lms/authoring/routes.ts:82`; `apps/backend/src/admin/lms/authoring/api.ts:16`
**Issue:** The route runs `saveTest` exactly like PUT. The server holds no "imported state", and the page resets on the client side. `api.reset` is unused.
**Fix:** Remove the route and `api.reset`, or implement and document the reset semantics in the contract record.

#### IN-07: Test-only DOCX writer, ZIP writer and fixtures live under `src/` and ship in the server build

**File:** `apps/backend/src/lms/docx/docx-writer.ts`, `apps/backend/src/lms/docx/zip-writer.ts`, `apps/backend/src/lms/docx/fixtures/build-fixtures.ts`
**Issue:** Only tests import these files.
**Fix:** Move them under `apps/backend/tests/helpers/docx/`.

#### IN-08: Unused exports ported from the source

**File:** `apps/backend/src/lms/authoring/reconcile.ts:278` (`hasStructuralChange`), `apps/backend/src/lms/authoring/validate-payload.ts:454` (`assertKpScope`), `apps/backend/src/lms/authoring/build-question-data.ts:182` (`gatherKpDocumentIds`), `apps/backend/src/lms/authoring/target.ts:106-133`, `apps/backend/src/lms/docx/contract.ts` (`checkDraftIntegrity`, `buildDraftValidity`, `withRecomputedReport`, `mapDraftTexts`, `draftTextOwners`, `draftTextsOf`, `isResolvedFormula` outside its own file)
**Issue:** No production caller uses these. KP scope is enforced by the model rule (`lms/model/online-test.ts:155-160`), not by `assertKpScope`.
**Fix:** Delete them, or keep them only where a test documents a planned caller.

#### IN-09: `reconcilePreview` throws during render

**File:** `apps/backend/src/admin/lms/authoring/state.ts:9`; `apps/backend/src/admin/lms/authoring/page.tsx:45`
**Issue:** A foreign document id in the draft throws from the component body. No error boundary catches it, so the whole admin page crashes instead of showing the message.
**Fix:** Return a `{ error }` value and render it, or compute the preview in a `try`.

#### IN-10: The pages render nothing while features load, on failure, or for import-only holders

**File:** `apps/backend/src/admin/lms/authoring/page.tsx:35`, `apps/backend/src/admin/lms/offline-exams/page.tsx:24`, `apps/backend/src/admin/lms/test-assignments/page.tsx:24`, `apps/backend/src/admin/app.tsx:32`
**Issue:**
- **Loading and failure.** There is no loading or error state: a failed `/lms/features` call shows a blank page.
- **Import-only holders.** Holders of only `admin::lms.online-test.import` can neither see the menu link (it requires `author`) nor the page (it returns null without `author`), so the import action cannot be used on its own.

**Fix:** Render `Page.Loading` and `Page.Error`, and gate the page and link on author OR import.

#### IN-11: Two near-identical LMS-off path boundaries

**File:** `apps/backend/src/lms/authoring/routes.ts:35-46`; `apps/backend/src/lms/admin/boundary.ts:12-22`
**Issue:** Both middlewares run on every request with the same logic and different regexes.
**Fix:** Use one boundary with `^/lms/(?:online-tests|offline-exams|test-assignments)(?:/|$)`.

#### IN-12: The MathInput editor is not linked to its hint and error text

**File:** `apps/backend/src/admin/lms/math-input.tsx:46,82-83,107-108`
**Issue:** The contenteditable gets `aria-label` but no `aria-describedby` for `Field.Hint` or `Field.Error`, and `aria-invalid` sits on the wrapper `Box` rather than the editable element. Screen-reader users are not told about field errors.
**Fix:** Pass the hint and error ids through `EditorView.contentAttributes`, and set `aria-invalid` there.

#### IN-13: The offline import can show an error banner beside a successful confirm

**File:** `apps/backend/src/admin/lms/offline-exams/page.tsx:41-46`
**Issue:** If the post-confirm `loadState` reload fails, `run` shows "The request could not be completed" although the results were recorded. An operator may then confirm again, which corrects the results in place.
**Fix:** Reload in a separate `try` whose failure message says the results were saved.

#### IN-14: A deflated ZIP entry's actual size is not compared with its declared size

**File:** `apps/backend/src/lms/docx/zip-reader.ts:285-287`
**Issue:** Stored entries are checked against the declared size (line 280), but deflated output is not. Totals stay bounded by actual-output accounting, so this is integrity only.
**Fix:** Add `if (data.length !== entry.uncompressedSize) fail('zip-corrupt', …)`.

#### IN-15: Any edit clears every "I reviewed question N" tick

**File:** `apps/backend/src/admin/lms/authoring/page.tsx:37,104`
**Issue:** `edit()` resets `reviewed` to an empty set on every keystroke in any field. In a 50-question import, fixing one question forces the author to re-tick all 50, which pushes authors to tick everything at the end without reviewing.
**Fix:** Clear only the edited question's tick, keyed by `order`.

---

_Reviewed: 2026-11-17T11:12:44Z_
_Depth: standard_

## Part 3: apps/lms enrolment and exam pages

Findings in this part keep the reviewer's IDs; cite them as C-<ID> (for example C-CR-01).

## Phase 8 (part 3 of 3): Code Review Report

**Reviewed:** 2026-11-17
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

### Summary

Reviewed the public enrolment page and server action, the `/exam/[token]` page and its token-only transport, the `SharedTestPlayer` transport refactor, the proxy and the anonymous client. Packages: `git diff 734a6ad3 -- packages/` is empty, so no shared package changed.

These priorities hold in the source:
- The exam page reads no Auth.js session. The proxy skips refresh and the session guard for `/exam` (`proxy.ts:10-13`), and the root layout reads no session.
- The exam page sets no cookie and renders no link.
- The token goes to Strapi only as the `x-lms-exam-token` header. Any query string or any path outside the three exam routes is refused (`exam-service.ts:18-27`).
- The proxy and `next.config.ts` both set `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
- Public calls strip `authorization`, `cookie` and `x-lms-dev-identity` and supply no credentials.
- The enrolment form keeps its input when a submission fails, and the confirmation does not say an account was created.
- The exam player's answer schema (`questionSchema`, strict) cannot carry answer-key fields.

The main issue is one Critical finding (CR-01). Every public and exam call to Strapi comes from the Next.js server and carries no visitor address. Strapi's limiter therefore puts every visitor and every exam-taker into one shared bucket, keyed to the Next server's address. That allows 5 enrolments per 15 minutes in total and 240 exam requests per minute in total, and any anonymous caller can use them up.

There are also correctness gaps that the loopback fixtures hide:
- Classes never appear against the real backend (WR-01).
- Temporary failures are shown as a dead link (WR-02).
- Untimed exam links die silently after 3 hours (WR-03).
- The exam confirmation claims all answers were submitted when some were not (WR-04).

### Critical Issues

#### CR-01: Public and exam rate limits are shared by all visitors, so anyone can block enrolment and every exam in progress

**File:** `apps/lms/src/lib/api/public-client.ts:14-27`, `apps/lms/src/features/exam/exam-service.ts:19-30`, `apps/lms/src/features/exam/exam-service.ts:62-68` (backend context: `apps/backend/src/lms/public/limiter.ts:8-12`, `:49-57`, `:119-135`)
**Issue:** Strapi's limiter keys its "ip" and "exam-address" budgets on the TCP peer address. It uses `X-Forwarded-For` only when the peer is on the configured trusted list and sends exactly one hop (`limiter.ts:49-57`). Every public and exam call is made server-side by the Next.js process, and neither the public client nor the exam client sets `X-Forwarded-For` (`grep -ri forwarded apps/lms/src` finds only Auth.js host handling). Strapi therefore sees one address, the Next server's, for every visitor:
- `PUBLIC_FORM_IP_BUDGET` (5 per 15 minutes) becomes a global cap. After 5 enrolments from anyone, every visitor gets the "Too many attempts" notice.
- `PUBLIC_READ_BUDGET` (60 per minute) covers both reads on every `/enrol` render (`enrolment-service.ts:21,29`, and `force-dynamic`), so about 30 page views per minute in total.
- `EXAM_ADDRESS_BUDGET` (240 per minute) is shared by every exam-taker. Each autosave costs two requests (`session()` and then the PUT, `exam-service.ts:64,68`). One class saving at the same time can reach 429, and a taker who is rate-limited at the timer's end loses unsaved selections.
- The exported server actions `saveExamAnswers` and `startExam` (`features/exam/actions.ts:5-14`) take any well-formed 43-character token. An anonymous caller can send random tokens to use up the shared exam-address budget: each one triggers `claimExam` before the token resolves. They avoid the per-token budget and lock out every real taker. The same works for `/enrol` with 5 POSTs.

**Fix:** Pass the visitor's address to Strapi as a single trusted hop, and make the Next server the only trusted peer:
```ts
// public-client.ts / exam-service.ts: derive the address from the edge proxy's header, read once per request
import { headers } from 'next/headers';
async function visitorAddress(): Promise<string | undefined> {
  const h = await headers();
  const value = (h.get('x-real-ip') ?? '').trim();          // set by the trusted edge; never the raw client XFF chain
  return /^[0-9a-f:.]{2,45}$/i.test(value) ? value : undefined;
}
// in onRequest:
headers.delete('x-forwarded-for');
const address = await visitorAddress();
if (address) headers.set('x-forwarded-for', address);      // exactly one hop
```
Configure `lms.publicTrustedPeers` with the Next server's address only. Add a test that two visitors with different addresses get separate buckets. Also remove the extra `session()` GET from each save (IN-06) to halve the exam cost.

### Warnings

#### WR-01: Classes never appear against the real backend: every campus says "no open classes listed yet"

**File:** `apps/lms/src/features/enrolment/enrolment-service.ts:34-37`, `apps/lms/src/features/enrolment/enrolment-form.tsx:104` (backend context: `apps/backend/src/api/lms-campus/controllers/public-selection.ts:34-40`)
**Issue:** The service keeps only classes where `row.campus` is set and is a known campus. The real `listPublicClasses` projects only `documentId` and `className`, and its comment says the class model has no campus relation. So `campus` is never present, `classes` is always `[]`, and the form tells every visitor at every campus "This campus has no open classes listed yet". That statement is false. P8-03 ("classes are filtered by the chosen campus") and success criterion 1 ("choosing from the public campuses and classes") are not met against Strapi. The E2E fixture adds a `campus` field (`e2e/enrol.spec.ts:40-41`) that the backend never sends, which hides this. Also, `publicClassesSchema` caps the list at `.max(1000)` (`enrolment-schema.ts:34`) while the backend returns every class unpaginated. With more than 1000 classes, parsing fails and the whole page reports "Enrolment is unavailable".
**Fix:** Do not show a per-campus claim the data cannot support. Either record the class-to-campus relation as a contract or model gap and hide the class list until it exists, or show neutral wording ("The centre places you in a class after reviewing your enrolment") when no class carries a campus. Make the fixture match the real projection (no `campus`). Raise the class cap or handle overflow without failing the whole page.

#### WR-02: Temporary failures (429, 503, network, malformed data) are shown as "This link is not valid or has expired", with no retry

**File:** `apps/lms/src/app/exam/[token]/page.tsx:13-14`, `apps/lms/src/features/exam/actions.ts:13`, `apps/lms/src/features/exam/exam-intro.tsx:13-14,17`
**Issue:**
- The page renders the invalid-link heading for any result other than `available`, which includes `rate-limited` and `unavailable`.
- `startExam` turns every failure into `{ status: 'not-found' }`.
- `ExamIntro` turns that, and any thrown error, into a final `invalid` state with no button.

P8-11 requires one uniform shape for 404 refusals. A Strapi restart, a 503 from the limiter's store or a 429 (likely given CR-01) is not a dead link. Telling a taker it is makes them give up on a link that still works.
**Fix:** Keep `not-found` as the uniform invalid state. Map `rate-limited` and `unavailable` to a separate message such as "We could not reach the test service. Please try again in a moment", with a Retry button that calls `start()` again or reloads. In `actions.ts`, return the failure status instead of collapsing it to `not-found`.

#### WR-03: Untimed exam links die 3 hours after the first redemption, but the page says "No time limit" and gives no warning

**File:** `apps/lms/src/features/exam/exam-schema.ts:7`, `apps/lms/src/features/exam/exam-service.ts:36,46`, `apps/lms/src/app/exam/[token]/page.tsx:16`, `apps/lms/src/features/tests/test-player.tsx:158` (backend context: `apps/backend/src/lms/exam/config.ts:22-27`)
**Issue:** For a test with no `durationSeconds`, `redeemedWindowExpiresAt` limits the token to 3 hours after redemption. The client parses `expiresAt` and then discards it: it is not in `PlayerAdmission` and nothing displays it. The intro shows "Duration: No time limit". It also says "time continues even if you leave", which does not apply to an untimed test. The player shows "No time limit". When the token dies, every save returns 404 and the taker gets "This test could not be found…", losing every selection after the last accepted save. Nothing is ever submitted unless they pressed Submit. This conflicts with "never lose the taker's answers".
**Fix:** Carry `expiresAt` into the exam admission. For untimed tests, show "Complete this test by {time}" and give the same 5-minute and 1-minute warnings plus an automatic submit as the timed path. One way is a `deadlineAt` field on the transport that the timer effect uses as `min(duration deadline, token deadline)`.

#### WR-04: The exam confirmation says "Your answers have been submitted" even when local selections were never saved

**File:** `apps/lms/src/features/exam/exam-player.tsx:6-8,12`, `apps/lms/src/features/tests/test-player.tsx:98,155`
**Issue:** When the timer runs out with a save outstanding, the player sets `unsavedAtExpiry.current = true` and cancels the queue, so only server-accepted answers are submitted. The student transport tells the learner this. The exam transport's `confirmation: () => <ExamConfirmation />` ignores the `unsaved` argument and always says "Your answers have been submitted. You can close this page." The taker is told that selections which were dropped were submitted.
**Fix:**
```tsx
confirmation: unsaved => <ExamConfirmation unsaved={unsaved} />,
// ExamConfirmation: {unsaved && <p>Some of your last selections were not saved before time ended; only saved answers were submitted.</p>}
```

#### WR-05: Exam-takers see copy written for signed-in students ("Return to your assigned tests", "Sign in again to continue")

**File:** `apps/lms/src/features/tests/test-player.tsx:163,166` via `apps/lms/src/features/tests/test-messages.ts:4,6`
**Issue:** `SharedTestPlayer` still formats save and submit failures with the Student `testFailureMessage`. When an exam token dies during a test, every exam route returns 404 (P8-11: revoke, a newer link, the end of the grace window), and the taker sees "This test could not be found. Return to your assigned tests." A 401 from an upstream proxy shows "Your session has ended. Sign in again to continue." An exam-taker has no assigned tests and no sign-in. P8-12 keeps the exam page free of signed-in navigation, and these messages point there in text. The conflict message ("Reload to check its state") is also student wording.
**Fix:** Add `failureMessage: (failure: Failure) => string` to `PlayerTransport`. Use `testFailureMessage` for students and an exam version that maps `not-found`, `expired` and `refused` to "This link is no longer valid. Answers saved before now have been kept."

#### WR-06: An exam-link test with any question or option image cannot be answered, and nothing warns the taker before the clock starts

**File:** `apps/lms/src/features/exam/exam-player.tsx:14-15`, `apps/lms/src/features/tests/test-player.tsx:144-145,167-174`
**Issue:** The exam image transport renders an alert and never calls `report`. `mediaBlocked` stays true for every question that has media, so `locked` disables the answer fieldset. The intro shows nothing about this. The taker presses Start, which redeems the token and starts the timer, then cannot answer. The test eventually submits automatically with blanks. The 08-06 summary documents this limitation, but the code lets the taker start anyway. The backend send path (`apps/backend/src/lms/exam/token-service.ts`) does not refuse tests with media either. Each image also adds its own `role="alert"` paragraph next to the shared "Answering is blocked" alert, so screen readers hear the same message repeatedly.
**Fix:** Before starting, check `definition.questions.some(hasRequiredMedia)` (already exported from `practice-schema.ts:31`). In that case show "This test cannot be taken through an exam link yet. Contact your test organiser" and do not offer Start, so the token is never redeemed. Make the admin send route refuse such tests until a file operation is approved. Render a single alert, not one per image.

### Info

#### IN-01: Any query string makes a valid exam link look invalid

**File:** `apps/lms/src/app/exam/[token]/page.tsx:13`
**Issue:** `Object.keys(query).length ? undefined : …` shows "This link is not valid or has expired" whenever a query parameter is present, for example a `utm_*` added by a mail gateway or a forwarding tool. This brings no security benefit: the query never reaches Strapi, because `exam-service.ts:23` builds its own URL and refuses any search part.
**Fix:** Ignore `searchParams`, or strip the query with a redirect to the bare path (the redirect response keeps `no-referrer`).

#### IN-02: Enrolment copy and styling: "Go to sign in" after submission, and a destructive alert for a 429

**File:** `apps/lms/src/features/enrolment/enrolment-form.tsx:53,76-80`, `apps/lms/src/app/(public)/enrol/page.tsx:22-26`
**Issue:** The confirmation's main action is "Go to sign in". The visitor has no account until an administrator approves, so this suggests one exists (P8-03). The rate-limited notice uses `Alert`, which has `role="alert"` and destructive red styling (`components/ui/alert.tsx:5`), so the message is not calm.
**Fix:** Replace the link with "Return to the home page", or with text saying sign-in details arrive by email after approval. Use a neutral status panel (`role="status"`, not destructive tokens) for the rate-limited and unavailable notices.

#### IN-03: When Start fails, focus is lost and the invalid state is not announced

**File:** `apps/lms/src/features/exam/exam-intro.tsx:17`
**Issue:** When `start()` fails, the focused button is replaced by a plain `<h1>` that has no live region or focus target. Focus drops to `<body>` and a screen-reader user hears nothing (WCAG 2.4.3, 4.1.3). axe does not catch this.
**Fix:** Render `<h1 tabIndex={-1} ref={…}>` and focus it in an effect, or wrap the message in `role="alert"`.

#### IN-04: Circular import between the exam server actions and the player builder

**File:** `apps/lms/src/features/exam/actions.ts:3`, `apps/lms/src/features/exam/player-content.tsx:5`
**Issue:** `actions.ts` imports `examPlayer` from `player-content.tsx`, which imports `saveExamAnswers` and `submitExam` from `actions.ts`. It works today only because the bindings are read lazily. A top-level use on either side would hit a TDZ error.
**Fix:** Move the `examPlayer` construction into a module that does not import `actions.ts`, or pass the actions in as parameters.

#### IN-05: The campus list stops silently after 5 pages

**File:** `apps/lms/src/features/enrolment/enrolment-service.ts:11,20-28`
**Issue:** `MAX_CAMPUS_PAGES = 5` with `pageSize: 100` drops campuses beyond 500 without any signal.
**Fix:** If `pageCount` exceeds the cap, return `unavailable` (fail closed), or log a server-side warning so the truncation is visible.

#### IN-06: Already-defended-elsewhere: the `session()` GET before every exam save

**File:** `apps/lms/src/features/exam/exam-service.ts:64-66`
**Category:** necessity
**Issue:** The pre-save GET checks the client-supplied `testId` and `attemptId` and validates the answers against the definition. Neither id is sent to Strapi, because the PUT carries only `answers`. The `lms-exam-token` policy already resolves the token to exactly one test and attempt. The backend save already rejects unknown questions and out-of-range indices (`apps/backend/src/lms/attempts/start-save.ts:171-176`), and the PUT response's `documentId` is checked at line 72. The extra call doubles per-save latency and limiter use (see CR-01) without protecting anything. This rests on judgment, because the GET also refreshes the definition used by `validSnapshot` on the response.
**Fix:** Drop the pre-save GET. Validate the PUT response's attempt id and use `sameSnapshot` against the input.

#### IN-07: An `/enrol` visitor whose session cookie fails to refresh is redirected to sign-in

**File:** `apps/lms/src/proxy.ts:18-19`
**Issue:** In OIDC mode, `result.failed && pathname !== '/sign-in'` sends any public path, including `/enrol`, to `/sign-in?reason=session-ended`. A visitor with an old LMS cookie who follows an enrolment link lands on "session ended" instead of the form.
**Fix:** Exempt `/enrol` the same way as `/sign-in` (clear the cookies and continue to the page without redirecting).

---

_Reviewed: 2026-11-17_
_Depth: standard_
