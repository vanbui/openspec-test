---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "07"
subsystem: authorization
status: complete
requirements-completed:
  - PLAT-06
remaining:
  - PostgreSQL two-instance disable and admission proof (with the 01-11 gate)
---

# Plan 01-07: grant cache and cross-node disable

Commit `6c5fa53d`.

- `src/platform/grant-cache.ts`: an LRU of 1000 entries per instance, 60 s on a monotonic clock, keyed by user and application, tagged with the numeric user id and generation; epochs stop racing fills from inserting.
- `admitEffectiveGrants`: reads the account on every call; a miss re-reads it and discards the load if anything changed; a request memo shares loads, never the account read; a failed load is not shared.
- `src/platform/register-grant-invalidation.ts`: catalogue writes clear the cache and user writes evict the user, after the write and again on commit.
- The disable bump in the user-write transaction (`bumpGrantsGenerationOnDisable`), failing closed at 2147483647.
- `keycloak-provisioning.unit`: two middleware counts moved from 1 to 2, because the invalidation middleware is always on.
- Benchmark adapter `apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs`: the measured loader includes the mandatory account read; `repeated-in-request` measures a cache hit inside a request scope.

Evidence: `lms-grant-cache.unit` 4/4 (exact expiry, row and generation binding, LRU, epochs, memo sharing and rejection). `lms-grant-revocation.integration` on SQLite, with two caches over one database: a disable bumps once and both warm nodes refuse; a replay and a reactivation do not bump and revive nothing; a racing load is neither served nor cached; a read failure refuses; writes invalidate; overflow fails closed and rolls the disable back. The PostgreSQL two-instance proof is pending (01-11).
