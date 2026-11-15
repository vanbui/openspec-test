---
phase: 04-aws-foundation-and-cost-controls
status: passed
verified: 2026-11-03
---

# Phase 4 verification: AWS foundation and cost controls

Status: **passed** on 2026-11-03. The operator applied both stacks in account `622632429688`, `ap-southeast-2`, and ran the operator gate (below). One check is still to come and does not hold the phase: the first evening's scheduled stop, which can only run after 19:00 on the day of the apply ("Still to observe").

## Success criteria

| # | Criterion | Built and checked statically | Proven against AWS (2026-11-03) |
| --- | --- | --- | --- |
| 1 | One Terraform stack with S3 state, in a new VPC sharing nothing | `infra/demo` with S3 backend and `use_lockfile`; `infra/demo/state` creates the private, versioned, TLS-only bucket. Own VPC `10.42.0.0/16`; the tests reject any existing VPC id, VPC/subnet lookup or NAT gateway | **Pass.** State stack: 7 resources, bucket `idambox-demo-tfstate-622632429688`. `init` configured the S3 backend; the demo stack's `apply` created 19 resources in the new VPC `vpc-0529f1506a8b3f857` (`10.42.0.0/16`, subnet `subnet-03af5b2b71c6ebc47` in `ap-southeast-2a`). A second `apply` refreshed from the S3 state and planned no change to any of them |
| 2 | SSM Session Manager, only 80 and 443 open | Inline Session Manager and Run Command policy, no key pair, IMDSv2 with hop limit 1; the tests read every ingress rule and find exactly TCP 80 and 443, and no SSH | **Pass.** A Session Manager session opened a shell on `i-0c798207c1c170f8b` and exited cleanly. The applied plan created exactly two ingress rules on `sg-0c64f4fa82c5492e3`, TCP 80 and TCP 443, no key pair, and the default security group with no rules |
| 3 | Start and stop with one command each; stops at 7pm Sydney | `node infra/demo/demo.mjs start\|stop\|status` (logic tested); EventBridge Scheduler `cron(0 19 * * ? *)` in `Australia/Sydney`, role limited to `ec2:StopInstances` on the instance | **Pass, with the first scheduled stop to observe.** `pnpm demo start` and `status` reported `i-0c798207c1c170f8b (t3.large) is running, at 3.106.72.147`; `pnpm demo stop` waited and reported it stopped, and CloudTrail records that `StopInstances` (10:29 Sydney time). `aws scheduler get-schedule` reports `idambox-demo-nightly-stop` `ENABLED`, `cron(0 19 * * ? *)`, `Australia/Sydney` |
| 4 | US$100 alert; demo spend by tags | Monthly `COST` budget with actual and forecast notifications; `default_tags` on both stacks; `Project` cost allocation tag behind a second apply | **Pass.** Budget `idambox-account-monthly` created: `COST`, `MONTHLY`, US$100.00, actual and forecast notifications above 100% to the operator's address. Every resource carries `Project=idambox`, `Environment=demo`, `ManagedBy=terraform`. The `Project` cost allocation tag was activated by the second apply (`aws_ce_cost_allocation_tag.project[0]`, status `Active`) |
| 5 | Documented A records and CAA check; each hostname resolves to the Elastic IP | README "DNS records"; `dns_records` output; `node infra/demo/demo.mjs dns` checks A and CAA records (logic tested, failing closed) | **Pass.** No CAA record on `bproton.com` or `demo.bproton.com` (`dig +short CAA` from the instance returns nothing). After the Squarespace records, `node infra/demo/demo.mjs dns` reported `ok` for `csrm`, `auth`, `api`, `midpoint` and `mail` under `demo.bproton.com`, each resolving to `3.106.72.147`, with no CAA record, and "Let's Encrypt may issue for it" |

## Operator gate results

| Step | Result |
| --- | --- |
| 1. State bucket | `apply`: 7 added. Output `bucket = "idambox-demo-tfstate-622632429688"` |
| 2. Settings | `backend.hcl` and `terraform.tfvars` created from the examples (git-ignored) |
| 3. Demo stack | `init` with `'-backend-config=backend.hcl'` (quoted for PowerShell, now in the README). The first `init` ran out of disk space installing the provider; after space was freed it installed AWS provider 6.71.0 from the lock file. `apply`: 19 added. Outputs: `instance_id = "i-0c798207c1c170f8b"`, `elastic_ip = "3.106.72.147"`, `dns_records` for the five hostnames |
| 4. First boot | `docker compose version` on the instance: `Docker Compose version v2.40.3`, the checksum-pinned plugin user-data installs after Docker. Only the last line of `cloud-init status --long` (`DataSourceEc2`) is in the captured output, not its `status:` line. `docker ps` as `ssm-user` was refused on the socket: the Docker daemon is root's, and `ssm-user` is not in the `docker` group, which is expected (Phase 5 deploys over Run Command as root) |
| 5. Start, stop, status | All three worked as above. The Session Manager plugin was missing on the host at first (`SessionManagerPlugin is not found`); once it was installed the session worked |
| 6. DNS | No CAA records; A records added at Squarespace; `demo.mjs dns` passes. On the operator's network, CAA queries over plain DNS go unanswered, so the check asked over HTTPS, as it now does automatically (`753e909b`) |
| 7. Cost tag | `activate_cost_allocation_tag = true`, `apply`: 1 added, 0 changed. AWS accepted it the same day |

## Still to observe

- **The first scheduled stop.** The stack was created at about 10:30 Sydney time on 2026-11-03, so no 19:00 has passed. After 19:00, this should list an event at 19:00 Sydney time whose user is the scheduler's role session, not `vanbui`. It is recorded even when the instance is already stopped:

  ```bash
  aws cloudtrail lookup-events --region ap-southeast-2 --lookup-attributes AttributeKey=EventName,AttributeValue=StopInstances --max-results 5
  ```

  Phase 5 starts the instance on most days, so its verification confirms a scheduled stop as well.

## Automated checks

| Check | Result |
| --- | --- |
| `terraform fmt -check -recursive` (in `hashicorp/terraform:1.13.4`) | clean |
| `terraform init -backend=false` and `validate`, `infra/demo` and `infra/demo/state` (AWS provider 6.71.0) | both valid |
| `node --test infra/demo/tests/demo.test.mjs docker/tests/images.test.mjs docker/showcase/tests/lib.test.mjs` | 38 passed, 0 failed (14 in `demo.test.mjs`, after the CAA-over-HTTPS fix) |
| `pnpm --dir apps/backend test` | Not re-run: `git diff 6af3410b HEAD -- apps/` is empty, and the suite passed on `6af3410b`'s backend (`03-VERIFICATION.md`: 3306 passed, 0 failed). This phase changes no backend or application code |
| Default-branch backend changes | Not merged: the phase does not touch `apps/backend` |
| Code review | `04-REVIEW.md`: 1 critical, 7 warnings, 7 info; all fixed except IN-05 and IN-07, accepted and documented |
| Committed secrets and attribution | None: examples use `operator@example.com` and a zero account id; `backend.hcl`, `terraform.tfvars` and the state files are git-ignored |

## Handoff to Phase 5

- Docker on the instance belongs to root. Deployment runs over Run Command as root; for a Session Manager shell, use `sudo docker …`.
- Measure the stack's memory on the instance and revisit `instance_type` if it needs more than `t3.large` (`04-CONTEXT.md`, D-04).
- The operator's host now has the Session Manager plugin, which Phase 5's `demo` operator in `operator.ts` needs.
