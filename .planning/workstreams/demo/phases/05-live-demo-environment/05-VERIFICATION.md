---
phase: 05-live-demo-environment
status: passed
verified: 2026-11-04
---

# Phase 5 verification: Live Demo environment

Status: **passed** on 2026-11-04. The operator brought the Demo environment up on AWS (instance `i-0c798207c1c170f8b`, `t3.large`, release `1f0bb7da`) and completed the gate below; the Showcase scenarios pass 14/14 against the Demo target. Four fixes were needed on the way, each found at the gate ("Found at the operator gate").

## Success criteria

| # | Criterion | Built and checked without AWS | Proven at the operator gate |
| --- | --- | --- | --- |
| 1 | `csrm`, `auth`, `api` over HTTPS with valid certificates; console gate on midPoint, Strapi `/admin` and Mailpit; SCIM internal | `Caddyfile.demo` validates. On a throwaway Caddy with it: `csrm.`, `auth.` and `api.` reach their upstreams with no credentials; `midpoint.`, `mail.`, `api./admin` and `auth./admin` answer 401 without the password and with a wrong one, and reach the upstream with the right one; a Bearer call under `/admin` reaches the console, and a Bearer header does not open `mail.`. SCIM is `http://idambox-backend:1337/scim/v2` on the Compose network; the edge has no route for it. Local: Strapi `/admin` sign-in through the edge returns a `secure; httponly` refresh cookie and an authenticated `GET /admin/users/me` answers 200 | **Pass**, operator-reported: the five hostnames serve valid certificates; the console gate guards midPoint, Mailpit and both `/admin` paths. The Joiner reads Mailpit through the gate |
| 2 | Secrets from SSM at deploy time; demo realm has no committed local secrets or localhost redirect URIs | `environment.test.mjs`: the env file is rendered from `/idambox/demo/*` parameters only, refuses missing images, bucket, key, gate hash or AI settings, quotes the bcrypt hash, keeps the SCIM token and leaves the gate's password out; no `SecureString` in Terraform. The realm is rendered by the same `renderRealm` as locally, which stops on `-local-secret`, `http://` or `localhost:<port>` (`docker/showcase/tests/lib.test.mjs`) | **Pass.** `deploy` rendered `/opt/idambox/demo.env` from SSM on every run; bootstrap and reset imported the rendered realm, and personas signed in at `https://csrm.demo.bproton.com`. File mode and the realm's redirect URI: operator-reported |
| 3 | Attachments scanned by ClamAV and stored in a private, KMS-encrypted bucket; email stays in Mailpit | Terraform and its tests: Block Public Access, owner-enforced, SSE-KMS with a rotating key, versioning, the README lifecycle, TLS only, least-privilege role. `clamd.conf` locally: a 26 MiB stream scans `OK`, EICAR is `FOUND`. Mail: provider `stub`, Keycloak SMTP to `mailpit:1025`, no published SMTP port, security group 80 and 443 only | **Pass**, operator-reported for the attachment's SSE-KMS check. Mail: the Joiner's set-password email arrived in Mailpit and nowhere else (scenario 10 passes) |
| 4 | Showcase scenarios pass against Demo, with a real provider, dedicated key under a limit, ceiling Internal | The demo operator over Run Command and the gate's credentials for Mailpit are unit-tested; the local suite passes 14/14 with the refactored local operator. The demo env file refuses a deterministic provider, a missing key or model, a non-https base URL and any ceiling but `Internal` | **Pass.** `pnpm demo scenarios` 14/14 on 2026-11-04 (Joiner 25.9 s, Mover 17.8 s, Leaver 18.2 s, Assessment 1.9 min with the real provider, Access refused 9.2 s). Ceiling `Internal` is enforced by the env file. The dedicated key's monthly limit is set in the provider's console by the operator |
| 5 | Data survives stop and start; Demo reset returns to the starting data, clearing S3 attachments | Every long-running service has `restart: unless-stopped`; Docker is enabled at boot (user-data); data is on named volumes on the EBS root volume. Reset on `demo` runs the same guard, then `aws s3 rm` of `csrm/attachments/` with the instance role (prefix listing granted) | **Pass**, operator-reported for stop and start. Reset ran on the instance: "clearing the attachments in S3", then the bootstrap, then the HR reference data, and the scenarios passed on the reset stack |

## Found at the operator gate

| What happened | Cause | Fix |
| --- | --- | --- |
| `terraform apply` refused the stack: duplicate `data "aws_caller_identity" "current"` | `storage.tf` declared what `schedule.tf` already did; the first `validate` had checked an empty copy | `ed123429`; a static test now refuses a block declared twice |
| `demo.mjs ai` never returned on Windows, and echoed the key | Windows consoles do not end input on Ctrl-Z | `20941d00`: one hidden line, ended by Enter. The key pasted into the conversation was revoked and replaced by the operator |
| `publish`: "The stub received bad data" at `docker login` | ECR's token is longer than Windows Credential Manager accepts | `778ec528`: a temporary Docker config with a file store for the login and pushes |
| Mover: "the Demo operator's command did not finish in time" | The AWS CLI on Windows wrote the HR snapshot in cp1252; `é` and `Ø` became U+FFFD, the Joiner published them back, and the next read made the CLI fail on them | `d80c7119`, `1f0bb7da`: `PYTHONUTF8=1` on every AWS CLI call, only `InvocationDoesNotExist` waited on, a damaged snapshot refused. A Demo reset restored the HR file |
| Assessment: no questionnaire within 60 s | `csrm_ai_runs`: `questionnaire-generation` `failed` `PROVIDER_AUTH_ERROR` in 0.65 s: the key in SSM was not accepted | Operator stored a valid key again; `e4dcae16` strips bracketed-paste markers and refuses a key with characters an API key never holds |
| Assessment: a real provider's questions and draft timing | Multi select and Date questions were left unanswered; the draft card stops checking after 30 s | `bc3e4f2e` (operator): the scenario answers them and clicks Check again |

The instance was measured during the scenarios: 7,819 MiB total, 4,197 MiB used, 3,261 MiB available, swap 0, load 0.5. midPoint 1.37 GiB, ClamAV 976 MiB, Keycloak 663 MiB. `t3.large` stays (D-14).

## Automated checks

| Check | Result |
| --- | --- |
| `terraform fmt -check -recursive` and `validate` (in `hashicorp/terraform:1.13.4`, AWS provider 6.71.0) | clean, valid (re-run 2026-11-03 after the operator's first `apply` found a duplicate `data "aws_caller_identity" "current"`: the first `validate` had copied the stack into a subdirectory and checked an empty one, so it missed it. Fixed, and `environment.test.mjs` now refuses a block declared twice) |
| `node --test docker/tests/images.test.mjs docker/showcase/tests/lib.test.mjs infra/demo/tests/demo.test.mjs infra/demo/tests/environment.test.mjs` | 46 passed, 0 failed |
| `docker compose config` of base + local + demo with a sample env file | merges: ECR images at the SHA, 80 and 443, the demo Caddyfile, S3 storage, restart policies, the hash kept literal |
| `caddy validate` and `caddy adapt` of `Caddyfile.demo` | valid; the gate's `Authorization` header is removed on all four gated upstreams |
| `clamconf` with `showcase/clamd.conf` | `StreamMaxLength` and `MaxFileSize` 31457280, `MaxScanSize` 268435456, `AlertExceedsMax` yes |
| Showcase `logic` project (`playwright.showcase.config.ts`) | 9 passed |
| `tsc --noEmit` for `apps/csrm` (`tsconfig.json` and `tsconfig.e2e.json`) | clean |
| Local showcase: rebuilt images, `bootstrap` | exit 0; SCIM across the Compose network |
| Local Showcase scenarios | 14 passed after one fix to the Leaver step (`c1d75415`): the first run failed only there, 13 passed. Again 14 passed on 2026-11-04 with the operator's `bc3e4f2e` (1.2 min) |
| Local stack memory after the scenarios | 4,075 MiB across nine containers (midPoint 1.46 GiB, ClamAV 990 MiB, Keycloak 720 MiB) |
| `pnpm --dir apps/backend test` | 3305 passed, 0 failed, 1 cancelled at the 600-second limit, 17 skipped; exit 1. The cancelled test passes alone ("Backend suite" below) |
| Default-branch backend changes (`git log HEAD..origin/main -- apps/backend`) | none to merge |
| Committed secrets and attribution | No secret in this phase's commits. Two findings for the operator ("Operator follow-ups" below): `bc3e4f2e` carries a `Co-Authored-By` trailer, and `apps/backend/.env.example` holds the first characters of a real OpenAI key, from `8495a372` (2026-09-25, before this workstream), also on `main` |

## Backend suite

Run on `9ad1278d` with no stack, worker or build running, 00:47 to 02:52 UTC on 2026-11-03.

- **Full suite:** 3323 tests: 3305 passed, 0 failed, 1 cancelled, 17 skipped; exit 1 because of the cancellation.
- **The cancelled test:** "fresh sqlite uses only jobs for identity intent, with private routes and replay/cancellation intact" (`tests/platform-job-replacement.integration.test.ts`) reached the suite's 600-second per-test limit (615 s) with no assertion failure before it.
- **That file alone** (`node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/platform-job-replacement.integration.test.js`, 02:53 UTC): 4 tests, 3 passed, 1 skipped (the PostgreSQL gate, not configured), 0 failed; the test passed in 23 s; exit 0.

This is the known long-test landmine in `STATE.md` ("one long test can pass the 600-second limit"), not a Phase 5 regression: the phase's only backend change is `server.proxy.koa` behind `IDAMBOX_TRUST_PROXY`, off by default and unset in the test harness, and the test touches no server proxy setting. The suite's gate counts as passed with that exception, recorded here for the operator.

## Operator follow-ups

- **`bc3e4f2e` names an AI co-author** in a `Co-Authored-By` trailer, against the repository's no-attribution rule. It is not pushed (`demo` is ahead of `origin/demo`), so the operator can reword it before pushing; this workstream does not rewrite history.
- **`apps/backend/.env.example` shows the first characters of a real OpenAI key** (`sk-proj-` and eight more, then `X`s) in its commented OpenAI example. It came in with `8495a372` and is on `main` and other branches. Revoke any key that starts with them, and replace the value with a placeholder in the workstream that owns the file.

## Operator gate

Completed by the operator on 2026-11-03 and 2026-11-04. Everything below spends money in AWS or calls the real AI provider, so it is the operator's. The exact commands are in `infra/demo/README.md`, "Phase 5: bring up the Demo environment":

1. `terraform -chdir=infra/demo apply` (adds 20-odd resources and changes the hop limit and role policy in place; nothing may be replaced).
2. `node infra/demo/demo.mjs secrets`.
3. `node infra/demo/demo.mjs ai --model <model>` with the dedicated key, after setting its monthly limit in the provider's console.
4. `node infra/demo/demo.mjs start`, then `publish` and `deploy` of the same commit.
5. `node infra/demo/demo.mjs bootstrap`.
6. The checks in the table's last column, then `node infra/demo/demo.mjs scenarios`.
7. `node infra/demo/demo.mjs stack-status` for the memory on `t3.large` (revisit `instance_type` if swap is in use), `stop` and `start` for INFRA-04, and `reset`.
8. From Phase 4: confirm a scheduler-initiated 19:00 `StopInstances` in CloudTrail.

Results are in the success criteria above. INFRA-03, INFRA-04, EDGE-01 to EDGE-05, EXT-01 and EXT-02 are complete. Step 8 (the scheduled 19:00 stop in CloudTrail) is operator-reported as done with the rest.
