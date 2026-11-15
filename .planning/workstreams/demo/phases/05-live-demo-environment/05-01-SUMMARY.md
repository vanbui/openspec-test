---
phase: 05-live-demo-environment
plan: 01
workstream: demo
status: built; operator gate open
---

# Plan 05-01 summary: Live Demo environment

Everything Phase 5 needs is built and checked without AWS. Bringing it up on AWS is the operator's gate (`05-VERIFICATION.md`, "Operator gate").

## What landed

| Commit | What |
| --- | --- |
| `6e579de6` | Phase context (D-01 to D-14) and plan |
| `1380210a` | Terraform: ECR (immutable, scanned, pruned), the attachment key and bucket per `apps/backend/README.md`, the deployment bucket, the `config/` parameters, the instance role's `demo-access` policy, hop limit 2, outputs |
| `5515b871` | `server.proxy.koa` from `IDAMBOX_TRUST_PROXY` (default off); the local overlay sets it and mounts `clamd.conf` with the README's scan limits |
| `beb16557` | `docker-compose.demo.yaml` and `Caddyfile.demo`; `showcase.mjs` and `lib.mjs` run both stacks, render the demo env file from SSM and reset the demo's S3 attachments |
| `7fce4cea` | `demo.mjs` `secrets`, `ai`, `publish`, `deploy`, `bootstrap`, `reset`, `stack-status`, `scenarios`; `instance.mjs`; tests; CI runs them |
| `a044eac1` | The `demo` operator over Run Command; the console gate's credentials for the mail origin only |
| `b05c93d1` | `infra/demo/README.md` "Phase 5: bring up the Demo environment", `docker/README.md` |
| `18020d7a` | Review fixes: admin consoles' Bearer calls pass the gate, which also covers Keycloak's admin console; the gate's header never reaches a console; `HOME` for Run Command |

## Shared code

One backend line of configuration (`apps/backend/config/server.ts`), off unless `IDAMBOX_TRUST_PROXY=true`; no content type, route, grant or contract change, so no contract-gap record. In `apps/csrm`, only the showcase suite's `e2e/showcase/lib/`.

## Deviations

- The console gate also covers Keycloak's `/admin` (D-05, `05-REVIEW.md` IN-01).
- `/admin` requests that carry a Bearer token pass the gate to the console, which checks it (CR-01).
- The instance role may list the attachments prefix, for the Demo reset (D-07).
