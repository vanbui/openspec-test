---
phase: 07-tutor-journeys-and-ai-marking
plan: "09"
workstream: lms
status: complete
requirements: [TUT-01]
---

# Plan 07-09 execution summary

Implemented both tasks of 07-09 only. Runtime acceptance remains pending host verification. No other plan was started and no phase or requirement progress was advanced.

## Delivered

1. The typed queue read always sends `queue=awaiting-marking`, with page 1/pageSize 25 defaults and maximum pageSize 100. Closed URL input refuses repeated, unknown, malformed and unbounded parameters. Admission requires the Marking Function and both count/list operations, checked before and after transport. The complete returned page must have matching page/pageSize, consistent server total/pageCount/row length, unique ascending document IDs, and non-owner Tutor projections. A malformed page is refused as a whole, without filtering or scanning. Only display summaries reach the queue client; essays and reviewed/advisory bodies are omitted. Workspace reads continue enforcing their own scope and capability.
2. The server page streams queue and counts through independent Suspense boundaries. Counts retain the full existing aggregate semantics and never use queue rows or totals. Queue rows retain server order and offer named workspace links, supplied Student/homework/date/saved metadata, desktop table headers and labelled mobile rows. Admitted zero, verified no linked classes, service failure, refusal and expiry have distinct presentation.
3. Class choices reuse one existing authorized scoped class read, bounded to its first 100 records. There is no all-class scan or inferred Tutor membership flag. The selector hides only when a complete response verifies a single linked choice; verified zero is distinct from failed or missing class metadata. Incomplete choices explicitly say they are from the first page. Default all-tutored queue scope remains available regardless of that optional selector. A selected class must match a linked choice; other URL selections refuse before queue/count reads. Class reads can represent both authorized Student and Tutor links: their presence does not establish Tutor membership, and the approved queue operation remains responsible for Tutor-only row scope.
4. Class changes reset page 1. Navigation masks old rows and counts until the render matches the latest requested scope; older renders cannot replace it. Paging and retries retain class/pageSize intent. Navigation API events ignore identical path/query revalidation, with a history-navigation fallback. Out-of-range pages redirect using validated server totals and reread the destination page. Safe returns share the bounded queue query validation. Fixture scenarios cover paging, aggregate independence, workspace entry, zero/no classes, long names, refusal/expiry/failure, clamping and delayed older selections.

## Exact changed paths

All source/test edits are listed by the plan:

- `apps/lms/src/features/marking/marking-schema.ts`
- `apps/lms/src/features/marking/marking-service.ts`
- `apps/lms/src/features/marking/marking-service.test.ts`
- `apps/lms/src/features/marking/marking-queue.tsx`
- `apps/lms/src/app/(protected)/marking/page.tsx`
- `apps/lms/src/features/marking/marking-queue.test.tsx`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/e2e/tutor-marking.spec.ts`

Additional required artifact: `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-09-SUMMARY.md`.

No Git operations, package installation, network access, browser invocation, socket binding, backend command, external-source write or environment-file edit was performed. STATE.md, ROADMAP.md and REQUIREMENTS.md were not updated. Execution stayed inline under the explicit single-plan restrictions.

## Changed/reached selection

| Paths | Selection reason |
| --- | --- |
| Changed queue schema/service/page/view and marking-service/marking-queue tests | Approved filter, whole-page validation, full aggregate independence, owner-first projection, class admission, server-total clamping, named responsive rows and stale-intent masking. |
| Changed return-to/auth tests; unchanged `apps/lms/src/features/access/navigation.test.ts` | Bounded retry/session returns and existing Tutor/Student navigation admission. |
| Changed `apps/lms/e2e/tutor-marking.spec.ts` | Synthetic fixture queue journeys, including the real page's class capability and linked-choice checks. Host pending. |
| `apps/lms/src/features/classes/classes-service.ts`, `classes-schema.ts` | Existing scoped class summaries, verified totals and bounded reads, reused unchanged. |
| `apps/lms/src/features/access/access-service.ts`, `membership-schema.ts`, `route-registry.ts` | Existing effective capability and Student membership semantics, reused unchanged without a new Tutor flag. |
| `apps/lms/src/lib/api/server-client.ts`, `generated/schema.d.ts` | Existing typed approved queue query and private caller credentials, reused unchanged. |
| `apps/lms/src/components/ui/button.tsx`, `apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx` | Existing semantic primitive and scoped workspace destination, reused unchanged. |
| `apps/lms/src/lib/testing/student-accessibility.test.ts` | Read-only confirmation that `/marking` and `/marking/[submissionId]` remain in the Tutor exemption list; no edit or extra test run. |
| `apps/backend/src/lms/writing/reads.ts`, `apps/backend/src/lms/scope/operations.ts`, `predicates.ts`, `membership.ts`, `projection.ts` | Read-only confirmation of Tutor-only queue mode, linked class scope, deterministic order, optional fields and owner-first response. No backend edits or validation commands. |
| `docs/contract-gaps/lms-tutor-marking-queue.md` | Required attributable operator/date approval assertion passed before any edit. Approval record unchanged. |
| `apps/csrm/src/lib/api/transport/server-client.test.ts`, `server-client-oidc.test.ts` | Unchanged private transport/caller-token standing selection. |

No shared provider, runner, backend, contract or performance path changed. No full suite was selected.

## Offline evidence

| Command | Final result |
| --- | --- |
| Plan's exact `node -e` approval assertion against `docs/contract-gaps/lms-tutor-marking-queue.md` | Exit 0; exactly one attributable approved operator/date line. |
| `pnpm --dir apps/lms exec vitest run src/features/marking/marking-service.test.ts` | 1 file, 54 passed, 0 failed/skipped. Includes unchanged count regression cases. |
| `pnpm --dir apps/lms exec vitest run src/features/marking/marking-queue.test.tsx src/lib/auth/auth.test.ts src/features/access/navigation.test.ts` | 3 files, 70 passed, 0 failed/skipped. Includes server-page refusal and actual server-total redirect tests. |
| `pnpm --dir apps/lms typecheck` | Exit 0. |
| `pnpm --dir apps/lms lint` | Exit 0; 0 semantic-style violations, 689 files scanned. Includes TypeScript checking. |
| `pnpm --dir apps/csrm typecheck` | Exit 0; route type generation and TypeScript checking passed. |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | 2 unchanged files, 98 passed, 0 failed/skipped. |

Distinct selected total: 222 passing tests in 6 files. Reruns are not added to this total.

TDD evidence: the initial service run had 27 existing tests passing and 26 new queue cases failing because the queue service did not yet exist. After implementation all 53 passed; summary-projection coverage brought the final service selection to 54 passing. The first queue/auth/navigation run had 51 passing existing tests and a queue-suite import failure because the queue component did not yet exist. Subsequent runs passed at 59, 64 and 70 tests as queue, navigation, safe-return and server-page coverage was added. The final 70-test rerun also verifies that a stale render arriving after the latest class render masks its rows. No failed or skipped run is counted as acceptance.

## Host pending and evidence limits

Not invoked, including browser collection:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep queue
```

The host must verify collection and execution without skips, queue paging/class/latest-response behavior, protected RSC rendering and responsive/accessibility behavior at the configured mobile/desktop widths and themes. Fixtures are synthetic contract evidence, not proof of real Strapi authorization. The permitted application typecheck excludes `e2e/`, so browser fixtures have not been independently typechecked here.

Real Strapi/OIDC and backend HTTP/integration runtime evidence remains host-pending under the user restriction. Backend/performance suites and full application suites were not run; this frontend-only plan does not change those paths. Pending host checks do not satisfy runtime acceptance. Class choices deliberately remain bounded to the existing first scoped page, with no invented Tutor flag or all-class scan.

## Host verification (2026-11-14)

Run on the macOS host after review, against the working tree that was committed.

| Check | Result |
| --- | --- |
| `vitest run src/features/marking src/lib/auth/auth.test.ts src/features/access/navigation.test.ts src/lib/testing/student-accessibility.test.ts` | 11 files, 511 passed |
| `pnpm --dir apps/lms typecheck`; `pnpm --dir apps/lms lint` | Pass; semantic-style scan 0 violations |
| `pnpm --dir apps/csrm typecheck`; CSRM transport tests | Pass; 98 passed |
| `tutor-marking.spec.ts --grep queue` (EdBright, 375 and 1440) | 20 passed |
| Whole `tutor-marking.spec.ts`, EdBright and BProton | 58 passed, 2 failed per theme on first run; after the fix below, the `counts:` tests 12 passed per theme, so 60/60 per theme |

Review fix: the counts test compared recorded request paths, which include the query string, against bare paths, so the new queue read failed it. It now compares the pathname and also requires `queue=awaiting-marking` on every list read. No product code changed in review.

`tutor-marking.spec.ts` is the only browser spec that drives `/marking`. No backend, contract, shared package or measured performance path changed, so no backend tests, CSRM E2E or performance run. No suite was run in full. TUT-01 stays Pending until 07-17's real-Strapi proof.
