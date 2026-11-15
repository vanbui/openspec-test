# One-time local development reset (P2-18)

Completion evidence for the runbook in `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md`, "One-time local development reset runbook" (decision 1 in `02-OPERATOR-DECISIONS.md`).

- **Date and operator:** 2026-10-25. Operator vanbui directed "Run it" in the orchestrating session and confirmed the target.
- **Revision:** `75aa6b00e46d8de9fb47bc52274c5eaaa04002bc`, tree `188a83ceb5b6da64436e25d9d723b42773ab3181`. Windows 11, Node 24.21.0.
- **Target:** the local development SQLite database `apps/backend/.tmp/data.db`. The operator confirmed it is the default `DATABASE_FILENAME`. `config/database.ts` resolves the default to that path. No `.env` file was read.
- **Disposable:** the operator confirmed it held only local development state.
- **Workers stopped:** nothing was listening on ports 1337, 3000 or 3001, and no backend or web dev server was running.
- **Delete:** a metadata check found no `data.db` and no `-journal`, `-wal` or `-shm` files. The operator had already removed `apps/backend/.tmp`, so there was nothing to delete.

## Reseed

The normal development boot ran once, `pnpm develop --no-watch-admin` from `apps/backend`, with the operator's local seed flags. It reached "Strapi started successfully" after about 2.5 minutes and was then stopped.

- **Seeds:** IdamBox core sample data seed complete. CSRM control seed complete: 2,646 controls (2,646 created). CSRM sample data seed complete.
- **Invariants:** no boot refusal, so the job and identity invariants passed before seeds and workers.

## The fresh database

Read-only queries on `apps/backend/.tmp/data.db`:

| Check | Result |
|---|---|
| `keycloak_sync_outboxes` table | absent |
| `idambox_jobs` and `idambox_jobs_idambox_user_lnk` | present |
| Indexes on `idambox_jobs` | 7 |
| Job rows after seeding | 0 |
| IdamBox Users | 4 |

## Job-only identity intent

Strapi was loaded on the same database. The legacy `keycloak-sync-outbox` content type was not registered.

1. A non-protected, active seeded user was set `inactive` through the Document Service. This wrote exactly one job: `iam` / `keycloak-sync`, status `pending`, with its dedupe key equal to the user's `documentId`.
2. The user was set back to `active`. The same job became `cancelled`.

No other job and no outbox row was written. Strapi was destroyed cleanly. The database now holds that one cancelled job, and the user is active as seeded.

Dispatch to Keycloak was not exercised. `IDAMBOX_KEYCLOAK_PROVISIONING` stays off locally, so no worker is eligible, as designed. Runner dispatch and settlement are proven by the current-tree PostgreSQL run (326 / 326) and by the SQLite tracer in 02-14.

Reset: **complete**.
