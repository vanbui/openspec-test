# Plan 01-01 — orchestrator review of the go/no-go evidence

- **Reviewed:** 2026-10-20, run `p1-before` (revision `d50b7dd3`), recorded in `docs/performance/lms-go-no-go.md`, snapshot `96e0d30f…`.
- **Status:** a recommendation for the operator. **It is not the decision.** The decision line in the report stays PENDING until the operator records it.

## What the run is

- Full protocol: 5 fresh boot/build repetitions per catalogue condition, 20 warm-ups and 1,000 samples per actor, path and operation, with SQL statements counted per `loadEffectiveGrants` invocation.
- Host: 12th Gen Intel Core i7-1265U (12 threads), 31.8 GiB RAM, Windows 11 26200, Node 24.21.0, Strapi 5.51.0, SQLite 3.51.3.
  - This is **not** the Ryzen workstation that recorded `docs/performance/phase-08-baseline.md`. Absolute web timings are therefore not comparable with that record, but the budgets are absolute ceilings and still apply.
- Quiet host attested. No dev servers, builds or other test runs were going. Idle CPU was 73 % at the start and 55 % at the end; ordinary desktop applications were open.

## Findings

| Measure | Base | Synthetic (+50 types, +500 FunctionAPIs) | Change |
|---|---|---|---|
| `loadEffectiveGrants`, Jane (CSRM roles only), p50 / p95 ms | 4.92 / 9.05 | 5.77 / 10.53 | +17 % / +16 % |
| `loadEffectiveGrants`, Bob (roles in both applications), p50 / p95 ms | 9.89 / 16.51 | 23.13 / 36.51 | **+134 % / +121 %** |
| Loader SQL statements per call (Jane / Bob) | 12 / 14 | 12 / 14 | none |
| `GET /api/v1/me/access` (Jane), p50 / p95 ms | 16.40 / 33.63 | 16.63 / 34.49 | ≈ 0 |
| `GET /api/v1/my_requests` (Jane), p50 / p95 ms | 16.57 / 35.33 | 26.04 / 38.13 | **+57 % / +8 %** |
| `GET /api/v1/risks` (Bob), p50 / p95 ms | 28.23 / 40.55 | 33.61 / 55.66 | +19 % / +37 % |
| Boot to health, p50 ms | 13,776 | 31,604 | **+17.8 s (+129 %)** |
| Clean admin build, p50 ms | 47,128 | 48,598 | +3 % |
| Backend steady RSS, p50 MiB | 773.6 | 671.9 | no growth (noise) |
| Admin build peak RSS, p50 MiB | 1,908 | 1,879 | none |

1. **The grant-loading regression is the one ADR 0007 predicted, and it is in the part the cache and app-scoped loading remove.**
   - A user holding roles in a second application pays for that application's Functions and FunctionAPIs on every CSRM call: Bob's loader time more than doubles.
   - The SQL statement count does not change (14). The cost is the rows populated through the nested role tree, not extra round trips. App-scoped loading (step 5) removes those rows from CSRM calls, and the cache (step 6) removes the repeat loads.
2. **`/me/access` runs the loader twice per request** (24 loader statements of 31). Memoisation within a request (step 6) removes the second call.
3. **The `/my_requests` p50 rise for Jane is not explained by the loader** (her loader cost barely moves), and its p95 rises only 8 %.
   - Either a statement outside the loader slows as the synthetic tables are added (for example, a populate or count that touches more of the schema), or it is noise on a laptop host.
   - The step 10 re-run must break this request down again. If it persists after app-scoped loading, investigate it before ADR 0007 is accepted.
4. **Boot time more than doubles** (+17.8 s for 50 types), far above the brief's "a few seconds".
   - It does not affect request latency.
   - Real LMS adds fewer types than the synthetic 50 (see `CONTENT-TYPE-MAP.md`), so the real cost should be smaller, but it is not negligible for developer restarts and E2E harness start-up.
   - D-01 accepts boot growth and sets no numeric ceiling. Whether this is acceptable is the operator's judgment.
5. **The CSRM Phase 8 web spec passes every budget** (exit 0). The largest values, against their budgets:
   - The review editor delivers 412,161 bytes (budget 460,000).
   - The questionnaire delivers 363,651 bytes (budget 500,000).
   - Every other route is under 300,000 bytes.
   - TTFB is 29–43 ms (budget 500 ms).

   The JavaScript has grown since the Phase 8 record (for example `/app` 193,757 → 230,272 bytes). That growth comes from later CSRM phases, not from this work. It is worth the `csrm` workstream's attention, because three routes are within 15 % of their ceilings.

## Recommendation

**GO, on conditions.** The measured regression is confined to grant loading for users who hold roles in more than one application. That is the cost ADR 0007's app-scoped loading and cache are designed to remove, so no evidence here reopens D-01. Conditions for the operator to record with the decision:

1. Step 10 must show Bob's CSRM loader cost back at or below the base figure (p50 ≤ 9.89 ms, p95 ≤ 16.51 ms, on comparable hardware) with fewer loader statements per call. It must also show `/me/access` at one loader evaluation or fewer per request.
2. Step 10 must re-examine the `/api/v1/my_requests` rise under the synthetic catalogue. An unexplained regression there blocks ADR 0007 acceptance.
3. The boot-time growth is accepted for this milestone and re-measured in step 10 and Phase 3 with the real LMS types. If real LMS adds more than about 10 s to boot, record it as a concern for the operator.
4. The Step 0 CSRM E2E baseline must be green on a quiet, awake host before any plan changes shared backend code (01-03 onward). See `01-STEP0-BASELINE.md`.

## To record the decision

Edit the decision block at the top of `docs/performance/lms-go-no-go.md`:

```
Decision: GO
- Operator: <name>
- Decision date: <date>
- Approved conditions: <the conditions above, or yours>
- Measured revision: d50b7dd39a476e0000e327e5b9d820fcdca5cc8f
- Evidence digest: 96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83
```

Plan 01-02 (the contract-gap batch) runs only after that, and stops at its own approval checkpoint.
