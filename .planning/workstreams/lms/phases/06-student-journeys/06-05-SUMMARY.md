---
phase: 06-student-journeys
plan: "05"
requirements: ["STU-06"]
status: runtime-verification-pending
date: 2026-11-12
---

# 06-05 — Subject practice

Implementation and socket-free verification are complete for 06-05 only. Browser acceptance remains pending. Changes are uncommitted. No work on 06-06, tracking updates, dependency changes, installations, registry requests, source-reference writes, branch changes or history operations occurred. ROADMAP.md, REQUIREMENTS.md and STATE.md are unchanged. The prior 06-03 and 06-04 summaries, including their host verification sections, were read before implementation.

## Behaviour

- Practice appears after Homework and before Profile, only with the exact Practice capability/operation and confirmed Student enrolment. Future Tests and Progress routes remain unpublished. Validated subject deep links and bounded page returns survive sign-in; malformed ids, repeated/unknown query keys, fragments and invalid page numbers are refused.
- Thin Server Component routes use the caller-authenticated typed Strapi client through the practice service. Discovery reads one page of at most 25 owned sets, retaining supplied subject/level labels. Pagination is explicit; there is no fetch-all selector catalogue. Due items preserve response order, including when authored item order differs. GET never materializes sets or records an answer.
- Every response object is strict, including question options, passages, images, subject/level metadata, pagination and envelope. Unexpected prerelease correctness, answer-key or explanation fields refuse the response before it reaches the view. Required question content, unique set/item ids, subject agreement and pagination consistency are checked. Empty successful responses have distinct no-subject/no-due states; missing or malformed content never becomes a completed session.
- Prompts, passages and options use the existing safe mathematical renderer on the server. The client receives rendered content slots and validated due metadata. Arbitrary media URLs are never rendered or fetched. Required image content blocks answering until the reviewed private-file delivery is available.
- The interactive session has native labelled radios/checkboxes, explicit Check answer, one polite status, acknowledged Correct/Incorrect text, Next with heading focus, and a recorded-answer count. It computes no grading, mastery, streak or review schedule. The attempt contract supplies no explanation or correct-option list, so the acknowledged view says “Explanation not provided.”
- Inputs and mutation controls remain disabled until interactive, using the writing editor's useSyncExternalStore pattern. A synchronous in-flight guard prevents duplicate dispatch. Failed transport, malformed acknowledgments and rate limits retain selection, position, requestId and exact body. Choices stay locked while an uncertain answer must be retried. Retry-After gates the retry button; only an acknowledged response enables Next or increments the count.
- Each action validates input, resolves current Student membership/capability and operation, checks a session-generation binding, then calls Strapi with current private credentials. Strapi remains the record-scope, grading, replay and transactional scheduling authority. Refusal, missing record or expiry removes the visible question and clears the session state. A changed session or due batch remounts the state. There is no persistent browser store.
- Bounded pages count only their acknowledged answers. When another page exists, completion is explicitly labelled “on this page” and the next page remains available. No claim of whole-subject mastery/completion is inferred from a partial page.

## Release boundary review

No backend production code changed. Existing `apps/backend/src/lms/practice/operations.ts` scopes sets to the admitted owner and subject, supplies due order, checks the question/set/item chain on every write and binds replay keys to the admitted Student. Replaying an identical body returns the persisted attempt; a conflicting body refuses without another recording. GET follows only the read path.

Existing `apps/backend/src/lms/scope/projection.ts` projects question-set items with only the Student branch and `attemptSubmitted: false`, including for combined roles. It therefore withholds option correctness and explanation. Only the POST attempt projection exposes `isCorrect`. Client schema tests supplement that boundary by refusing unexpected fields recursively. The existing real endpoint practice suite already contains prerelease-field absence, replay/conflict, grading and foreign-scope assertions. Source review and mocked-transport tests are not new real-HTTP execution evidence; no runtime release-gate pass is claimed here.

## Changed files

Paths are relative to the repository root.

| Files | Purpose |
| --- | --- |
| `apps/lms/src/features/practice/practice-schema.ts` | Strict bounded read/action/acknowledgment schemas and due/media helpers |
| `apps/lms/src/features/practice/practice-service.ts` | Current identity binding, authorized page reads, typed answer recording and response checks |
| `apps/lms/src/features/practice/practice-actions.ts` | Validated answer server action entry |
| `apps/lms/src/features/practice/practice-state.ts` | Selection, stable retries, acknowledgment, refusal and advancement transitions |
| `apps/lms/src/features/practice/practice-session.tsx` | Accessible interactive session, interactivity guard and duplicate dispatch prevention |
| `apps/lms/src/features/practice/practice-view.tsx` | Server-rendered discovery, mathematics, unavailable/empty and pagination views |
| `apps/lms/src/features/practice/practice-state.test.ts`, `practice-service.test.ts`, `practice-session.test.tsx`, `practice-test-data.ts` | State, transport/privacy and actual rendered-control evidence with shared test data |
| `apps/lms/src/app/(protected)/practice/page.tsx`, `practice/[subjectId]/page.tsx` | Suspense-wrapped list and subject routes |
| `apps/lms/src/features/access/route-registry.ts`, `navigation.test.ts` | Student eligibility, ordering and current-route checks |
| `apps/lms/src/components/shell/mobile-navigation.tsx` | Add the implemented route's navigation icon |
| `apps/lms/src/lib/auth/return-to.ts`, `auth.test.ts` | Bounded safe subject and page returns |
| `apps/lms/e2e/student-fixtures.ts`, `practice.spec.ts` | Owned read fixtures, isolated replay/failure scenarios and 32 desktop/mobile browser cases |
| `.planning/workstreams/lms/phases/06-student-journeys/06-05-SUMMARY.md` | This execution record |

No backend, contract, catalogue, shared package, dependency manifest, lockfile, CSRM product file or historical approval changed.

## Verification

Every pnpm invocation used `pnpm_config_verify_deps_before_run=false`. Counts are actual targeted results; overlapping selections must not be summed.

| Actual command / selection | Final result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/practice/practice-state.test.ts src/features/practice/practice-service.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts` | 58 passed, 4 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/practice src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/features/content/safe-math.test.tsx src/features/writing/writing-editor.test.tsx` | 74 passed, 7 files; 0 failed/skipped |
| `pnpm --dir apps/lms typecheck` | Exit 0 |
| `pnpm --dir apps/lms lint` | Exit 0; 610 files scanned (97 LMS / 513 CSRM), 0 semantic-style violations |
| `pnpm --dir apps/csrm typecheck` | Exit 0; route generation and TypeScript |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json --incremental false` | Exit 0; all browser/helper sources compile |
| `IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts --list` | 32 collected, 1 file; 0 executed |
| `IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts --list` | 108 collected, 4 files; 0 executed |
| Same four-file collection with `IDAMBOX_LMS_THEME=bproton` | 108 collected; 0 executed |
| `git -c core.whitespace=cr-at-eol diff --check` | Exit 0 |

Early checks caught the new route's missing mobile-navigation icon, unsupported Testing Library `exact` query options, and a double-click test querying the previous button name after the recording state changed it. Those were corrected. Testing the actual mathematical option slots then found that generic region labels replaced the answer text in accessible control names; regions now use the supplied option text, and the rendered-control tests pass with the real renderer. No passing result is claimed for these failing iterations. No strict test-first red/green sequence is claimed.

## Not run here

The sandbox cannot bind local sockets. No browser execution, local server, Strapi HTTP server, production browser build or socket probe was attempted. `--list` proves collection only. Accessibility, keyboard behavior, reflow, streaming payload absence and both-theme production acceptance still need runtime evidence. No critical test was skipped to claim a pass.

Run the exact plan acceptance commands serially from the repository root on a socket-capable host. Playwright builds each theme in its configured repository-owned isolated directory. Save and restore `apps/lms/next-env.d.ts` around browser builds if Next rewrites it.

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts
```

The opt-in Student fixture now supplies Practice capabilities and scenarios, so its three existing writing specifications are reached regression checks, in both themes:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts
```

## Deviations and limits

- The explicit run restrictions override phase-wide execution, commits, progress updates and runtime verification. Work stayed inline and stops at 06-05. STU-06 and runtime acceptance remain pending until host evidence is accepted; 06-06 was not started.
- Added a server view, rendered-session tests, shared test data and the mobile navigation icon as necessary support files. No new dependency was needed; the installed mathematical renderer is reused.
- Image-dependent questions deliberately refuse answering. Private-file delivery remains the later scoped plan's responsibility; no arbitrary URL or alternate file service was introduced.
- The current attempt response contains correctness but no explanation/correct-option payload. No unsupported read or invented explanation was added. Backend scheduling and duplicate-record prevention are reused, not reproduced in application code.
- Native controls follow shadcn/ui Button conventions and semantic tokens. No animation was introduced, including under reduced-motion preferences. Actual WCAG 2.2 AA and 375–1440 visual acceptance cannot be certified by static/unit evidence.
- Fixture browser specifications are separate from actual Strapi admission proof. No new real-backend browser harness was introduced, and no backend product suite was run because backend production code and contracts did not change. Existing endpoint evidence must not be described as newly rerun evidence.
- No full LMS/backend/CSRM suite, blanket CSRM browser suite, production application build or performance benchmark was run. The diff does not reach a CSRM/shared measured path. No source code was ported from the read-only reference tree.

## Orchestrator verification (2026-11-12, macOS host)

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored. Because the navigation registry gained the Practice entry, the OIDC shell journeys and the shell navigation selection were added as reached checks.

| Check | First run | Final code |
| --- | --- | --- |
| Practice, access, auth and component unit tests | 100 passed | 100 passed |
| LMS typecheck, LMS lint (0 style violations), CSRM typecheck | clean | LMS typecheck and lint clean (CSRM not re-run; nothing it imports changed) |
| `practice.spec.ts` + the three writing specs + `auth.spec.ts` + `shell-journey.spec.ts` + `scope-isolation.spec.ts`, edbright, OIDC journey fixture | 143 passed / **3 failed** / 2 skipped | **144 passed, 0 failed, 2 skipped** |
| Same selection, bproton | 143 passed / **3 failed** / 2 skipped | **144 passed, 0 failed, 2 skipped** |
| `shell.spec.ts --grep navigation`, development shell fixture | edbright 25 passed / 1 skipped; bproton 25 passed / 1 skipped | not re-run; later changes touch only practice views and the practice spec |

The two skips per theme are the development-chooser test in `auth.spec.ts`, which does not apply in OIDC mode; no practice or writing test skipped.

The three first-run failures were faults in the new spec, not in the product: a bare `alert` locator also matched the framework's route announcer, and the navigation assertion did not open the menu at 375. Both are fixed; the Tutor assertion now opens the menu and proves the navigation is present before asserting Practice is absent.

Changes made in review: Practice has its own navigation icon (it shared the classes icon); practice page and section headings and links use the shared title and link styles; an option's content no longer carries a trailing blank line.

Screenshots of the subject list and a question at 375 and 1440 in both themes were reviewed (git-ignored, `apps/lms/.tmp/06-05/shots-*`).

Remaining limits:

- The browser evidence uses the deterministic journey fixture. Withholding of `isCorrect` before an answer is recorded is enforced by Strapi and covered by the backend's own tests; no browser run against a running Strapi was made for practice. STU-06 stays Pending until that proof.
- The acknowledged state always reads "Explanation not provided.", because the contract returns no explanation.
- The practice card is plain; correctness is shown as text. A status badge with icon is left to the styling pass.
- Backend tests, CSRM tests, performance specs and full suites were not run: the change set is `apps/lms` only.

Delegated token use for this plan: 2.90M input (2.78M cached), 28K output.
