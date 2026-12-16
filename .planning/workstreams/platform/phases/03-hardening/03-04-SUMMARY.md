---
phase: 03-hardening
plan: 04
status: complete
completed: 2026-12-17
requirements: [HARD-04]
---

# Plan 03-04 summary: Strapi 5.66.0 and the overrides

**The backend runs on Strapi 5.66.0 with no critical advisory left. 23 high ones remain, each accepted by id in `scripts/audit-accepted.json`.**

## What Strapi 5.66 changed for us

- **Document Service writes run in a savepoint.** The LMS write guards compared transaction objects, so they refused their own trusted writes, and a seeded LMS boot failed. `src/platform/database-transaction.ts` (`isWithinTransaction`) now accepts the granted transaction and its savepoints, and nothing else.
- **The Media Library uploads to `/upload/files` and `/upload/files/:id/replace`.** Both upload middlewares knew only `/upload`.
- **Cron jobs use `croner` instead of `node-schedule`.** The reminder rules are tested with Strapi's own cron service. A refused boot leaves a timer, so tests release it.
- **The MCP server is off by default** and stays off.

## Overrides

| Override | Why |
|---|---|
| `tar: 7.5.24` | Strapi pins 7.5.22. Version 8 fixes 21 more advisories, but `strapi import` hangs on it |
| `js-yaml@4: 4.3.3` | Redocly pins 4.3.1 |
| `sharp`, `@types/react`, `@types/react-dom` | unchanged |

The `nodemailer` override is gone. CSRM and LMS use zod 4.6.7. The backend stays on 4.4.3, because from 4.5 zod counts code points and would loosen the writing length limit. In CSRM an unknown key no longer stops a transform, so the questionnaire schema no longer throws from one.

## Checks

| Check | Result |
|---|---|
| Backend unit tests | 4,162 pass, 1 skipped |
| Backend integration tests, four at a time | 5,472 pass, 23 fail, 107 skipped; the six failing files pass when run alone after the fixes |
| An image through all three Media Library routes | stored with its resized formats; 401 without an administrator (closes R-08-39) |
| A Strapi 5.51 SQLite database started on 5.66 | no table or column lost |
| `strapi export`, then `strapi import`, on tar 7.5.24 | completes |
| LMS write guards on PostgreSQL 16.16 | 219 pass in 11 files, 0 skipped |
| CSRM and LMS unit tests on zod 4.6.7 | LMS 2,434 pass; CSRM 11,140 pass, and the 4 that failed pass after the fix |

Not checked: the admin panel in a browser.

`upload-from-urls` in the Media Library checks an address before fetching it, but follows redirects. It is older than this upgrade and only an administrator can reach it.
