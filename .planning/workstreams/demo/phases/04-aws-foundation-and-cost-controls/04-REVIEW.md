---
phase: 04-aws-foundation-and-cost-controls
reviewed: 2026-11-03T00:00:00Z
depth: standard
files_reviewed: 20
files_reviewed_list:
  - infra/demo/versions.tf
  - infra/demo/variables.tf
  - infra/demo/network.tf
  - infra/demo/instance.tf
  - infra/demo/schedule.tf
  - infra/demo/budget.tf
  - infra/demo/outputs.tf
  - infra/demo/state/main.tf
  - infra/demo/user-data.sh
  - infra/demo/lib.mjs
  - infra/demo/demo.mjs
  - infra/demo/tests/demo.test.mjs
  - infra/demo/README.md
  - infra/demo/backend.hcl.example
  - infra/demo/terraform.tfvars.example
  - .gitignore
  - .gitattributes
  - package.json
  - .github/workflows/ci.yml
  - .planning/workstreams/demo/phases/04-aws-foundation-and-cost-controls/04-CONTEXT.md
findings:
  critical: 1
  warning: 7
  info: 7
  total: 15
status: issues_found
---

# Phase 4: Code Review Report

**Reviewed:** 2026-11-03
**Depth:** standard
**Files Reviewed:** 20 (19 source files plus 04-CONTEXT.md for intent)
**Status:** issues_found

## Summary

Scope: `git diff 6d15f3ed..HEAD` (commits ad759bfb and 2b6f3cef). The Terraform is close to correct for AWS provider v6. No argument is removed or renamed in v6: `aws_eip.domain`, `aws_eip.instance`, `insecure_value`, the `aws_vpc_security_group_*_rule` resources, the scheduler universal target ARN and input shape, and the `aws:SourceAccount` trust condition are all valid. The guardrail tests pass locally (`node --test infra/demo/tests/demo.test.mjs`, 12 of 12). Nothing was planned or applied, and nothing contacted AWS or GitHub. So the pinned Compose SHA-256 in `user-data.sh:7` was not checked against the release, and the operator should confirm it once.

The main defect is that first-boot provisioning has no network path when it starts. The subnet gives no public IP at launch, there is no NAT gateway, and the Elastic IP is associated only after Terraform has seen the instance running. User-data races that association, runs only once and fails silently. The other findings, in order of weight:

- An unpinned availability-zone choice that can plan a destroy of the instance and its data.
- An instance role and IMDS hop limit that, together, expose every SSM parameter in a shared account to every container.
- T3 "unlimited" CPU credits, which leave the running cost uncapped.
- README steps that do not work on the Docker-only host the context describes.
- A CAA check that reports "allowed" for CAA parameters that would stop Caddy from getting a certificate.

## Critical Issues

### CR-01: User-data runs before the instance has any route to the internet, and a failure is permanent and silent

**File:** `infra/demo/network.tf:28`, `infra/demo/instance.tf:35-71`, `infra/demo/user-data.sh:9-19`
**Issue:** `map_public_ip_on_launch = false` (and no `associate_public_ip_address`) means the instance boots with only a private address. With no NAT gateway and no VPC endpoints, it cannot reach the AL2023 repositories (S3), GitHub or anything else until `aws_eip.demo` is associated. Terraform creates that association only after `aws_instance.demo` has reached `running`, then allocates and associates the address, which takes several seconds to tens of seconds. Cloud-init's `scripts-user` stage runs in that same window.

- `dnf install -y docker` (line 9) may survive through librepo's retries.
- `curl -fsSL` (line 14) has no retry at all.
- If the EIP allocation fails (for example `AddressLimitExceeded`: the region's default quota is 5, and this account already hosts other workloads), every network step fails.

Under `set -euo pipefail` the script then stops before Compose, swap and `/opt/idambox` are in place. User-data never runs again, Terraform reports success, and nothing tells the operator. Phase 5 then finds a half-provisioned host.
**Fix:** Make the script wait for the network and retry its downloads, and document how to check it:
```bash
# The Elastic IP is associated after the instance starts; until then there is no route out.
for attempt in $(seq 1 60); do
  curl -fsS -o /dev/null --max-time 5 https://github.com && break
  [ "$attempt" -eq 60 ] && { echo "user-data: no network after 5 minutes" >&2; exit 1; }
  sleep 5
done

dnf install -y --setopt=retries=10 docker
...
curl -fsSL --retry 5 --retry-all-errors --retry-delay 5 -o /tmp/docker-compose \
  "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-x86_64"
```
Add a README step after the first apply: `aws ssm send-command` / Session Manager `sudo cloud-init status --long` must report `status: done`, and `docker compose version` must work. Add a static test that asserts the wait loop and `--retry` are present.

## Warnings

### WR-01: The subnet's availability zone is `names[0]` of an unfiltered, unpinned list, so it can pick a Local Zone or later force the instance and its data to be replaced

**File:** `infra/demo/network.tf:4-6`, `infra/demo/network.tf:25`
**Issue:** `aws_availability_zones` returns every zone with state `available`, including Local Zones the account has opted into. The provider sorts the list by name, and `ap-southeast-2-akl-1a` and `ap-southeast-2-per-1a` sort before `ap-southeast-2a` (`-` sorts before `a`). The list is also re-read on every plan. If the account opts into a Local Zone, or `ap-southeast-2a` is briefly not `available`, `names[0]` changes. `availability_zone` is ForceNew on `aws_subnet`, so the plan replaces the subnet and, with it, `aws_instance.demo`. The root volume uses the default `delete_on_termination = true`, so the demo's Docker volumes are destroyed. On a first apply, a Local Zone pick fails outright or puts the demo in a zone with different instance-type support and pricing.
**Fix:** Pin the zone and exclude opt-in zones:
```hcl
variable "availability_zone" {
  description = "Zone of the public subnet. Changing it replaces the instance and its data."
  type        = string
  default     = "ap-southeast-2a"
}

resource "aws_subnet" "public" {
  availability_zone = var.availability_zone
  ...
}
```
If the data source is kept, add `filter { name = "opt-in-status" values = ["opt-in-not-required"] }`. Remove it entirely if it is no longer used.

### WR-02: `AmazonSSMManagedInstanceCore` lets the demo instance read every SSM parameter in a shared account

**File:** `infra/demo/instance.tf:24-28`
**Issue:** The AWS-managed policy grants `ssm:GetParameter` and `ssm:GetParameters` on `Resource: "*"`. For SecureString parameters under the default `aws/ssm` key, the key policy allows decryption through SSM for any principal in the account. Account `622632429688` already hosts other workloads (the brief's `vpc-5659543f`), so an internet-facing demo host, and every container on it (see WR-03), can read and decrypt their parameters. That is more than the "Session Manager only" that INFRA-02 and D-06 describe. Phase 5 is about to add this demo's own parameters, so now is the time to scope it.
**Fix:** Replace the managed attachment with an inline policy holding the managed policy's Session Manager actions except `ssm:GetParameter` and `ssm:GetParameters`: `ssm:UpdateInstanceInformation`, `ssmmessages:*Channel`, `ec2messages:*`, `ssm:ListInstanceAssociations`, `ssm:DescribeAssociation`, `ssm:GetDocument`, `ssm:DescribeDocument`, `ssm:UpdateInstanceAssociationStatus`, `ssm:PutInventory`, `ssm:PutComplianceItems` and `ssm:PutConfigurePackageResult`. In Phase 5, grant parameter reads only on `arn:aws:ssm:${var.region}:${account}:parameter/idambox/demo/*`. Update the test at `tests/demo.test.mjs:57` to match.

### WR-03: IMDS hop limit 2 hands the instance role's credentials to every container

**File:** `infra/demo/instance.tf:47`
**Issue:** `http_put_response_hop_limit = 2` lets IMDSv2 token requests from containers on Docker's bridge network succeed, so midPoint, Keycloak, Strapi, the mail container and anything else on the host can fetch the role's credentials. The instance has 80 and 443 open to the internet. Neither D-05 nor the README gives a reason, and Phase 5 plans to add ECR, S3, KMS and SSM permissions to this role. Combined with WR-02, a single compromised container can read every parameter in the account.
**Fix:** Use `http_put_response_hop_limit = 1`, so only host processes (the SSM agent, ECR login, the deploy script) get credentials. If a Phase 5 container really needs AWS access (for example Strapi and the attachment bucket), record that decision, and prefer giving that one container scoped credentials over raising the hop limit for all of them. Add a test that asserts the chosen value.

### WR-04: T3 "unlimited" CPU credits (the default) leave the demo's running cost uncapped

**File:** `infra/demo/instance.tf:35-62`
**Issue:** T3 instances launch with `cpu_credits = "unlimited"` unless told otherwise. A t3.large has a 30% per-vCPU baseline, and sustained load above it is billed as surplus credits (US$0.05 per vCPU-hour on Linux). That load includes midPoint and Keycloak starting up, ClamAV reloading its signatures, or a runaway container. Two vCPUs pinned overnight on a day the nightly stop fails cost about US$1.70 a day, around US$50 a month if it lasts. The cost controls are COST-01 to COST-04, but this charge is invisible until the account-wide budget trips.
**Fix:**
```hcl
  credit_specification {
    cpu_credits = "standard"
  }
```
Note in the README that a throttled demo is the trade-off, and that `t3.xlarge` or `unlimited` is a one-line change. Add a guardrail test for it.

### WR-05: The README's apply, output and session commands do not work on the Docker-only host the phase assumes

**File:** `infra/demo/README.md:19`, `infra/demo/README.md:27-46`, `infra/demo/README.md:76`, `infra/demo/README.md:110`, `infra/demo/README.md:131-137`
**Issue:**
- The prerequisites offer "Terraform 1.10 or later ... or Docker to run `hashicorp/terraform:1.13.4`", and D-13 records that Terraform is not installed on the host. Yet every operational step calls a host `terraform` binary: `init`, `apply`, `output -raw bucket`, `output dns_records`, `$(terraform ... output -raw instance_id)` and `destroy`.
- The only Docker command given (line 136) mounts `infra/demo` without AWS credentials. Run that way, `init` and `apply` cannot authenticate, and `-chdir=infra/demo/...` does not exist inside the container.
- D-13's `validate` step is not documented at all. It needs `init -backend=false` first.

An operator following the README on this machine cannot do the first apply.
**Fix:** Either make host Terraform 1.10+ a hard prerequisite and drop the Docker alternative from it, or give a working wrapper for every step, for example:
```bash
tf() { MSYS_NO_PATHCONV=1 docker run --rm -it -v "$PWD/infra/demo:/w" -w "/w/${TF_DIR:-}" \
  -v "$HOME/.aws:/root/.aws:ro" -e AWS_PROFILE -e AWS_REGION hashicorp/terraform:1.13.4 "$@"; }
TF_DIR=state tf init && TF_DIR=state tf apply
tf init -backend-config=backend.hcl && tf apply
```
Also add the validate pair (`init -backend=false`, then `validate`) for both directories.

### WR-06: Provider lock files are neither committed nor ignored, and `~> 6.0` floats across every 6.x release

**File:** `infra/demo/versions.tf:4-9`, `infra/demo/state/main.tf:8-13`, `.gitignore:47-54`
**Issue:** The working tree holds untracked `infra/demo/.terraform.lock.hcl` and `infra/demo/state/.terraform.lock.hcl` (aws 6.71.0), created by the Docker validate run. They are not in the commits, and `.gitignore` does not cover them either. So:
- the next `git add -A` commits them by accident, or
- each operator's `init` resolves whatever 6.x is newest that day.

That defeats the reproducibility the pinned Terraform image is meant to give. The lock may also hold hashes for only one platform, so a Windows-host `init` would fail with a checksum mismatch once it is committed.
**Fix:** Commit both lock files after recording hashes for every operator platform:
```bash
terraform -chdir=infra/demo providers lock -platform=linux_amd64 -platform=windows_amd64 -platform=darwin_arm64
terraform -chdir=infra/demo/state providers lock -platform=linux_amd64 -platform=windows_amd64 -platform=darwin_arm64
```
Optionally tighten the constraint (for example `~> 6.71`).

### WR-07: The CAA check reports "allowed" for CAA sets that would still stop Caddy getting a certificate

**File:** `infra/demo/lib.mjs:61-65`, `infra/demo/tests/demo.test.mjs:128`, `infra/demo/tests/demo.test.mjs:132`
**Issue:** `caaAllows` compares only the issuer domain and discards everything after `;`. Per RFC 8657, Let's Encrypt honours two parameters there:
- `accounturi=` restricts issuance to one ACME account, and Caddy on the new instance creates a new account.
- `validationmethods=` can exclude `http-01` and `tls-alpn-01`, which are the only methods Caddy uses here.

The test at line 128 asserts that `letsencrypt.org; accounturi=x` is allowed, so `demo.mjs dns` prints "allows letsencrypt.org" and exits 0 while issuance would fail. RFC 8659 §4.1 adds one more case: a record with the critical flag (bit 128) and an unknown tag must block issuance, and those records are ignored here too. Tags are case-insensitive, while Node returns them as written (`Issue` becomes key `Issue`).
**Fix:**
```js
export function caaAllows(records, authority = CERTIFICATE_AUTHORITY) {
  const KNOWN = new Set(['issue', 'issuewild', 'iodef', 'contactemail', 'contactphone']);
  const tags = records.map(r => Object.keys(r).find(k => k !== 'critical')?.toLowerCase());
  if (records.some((r, i) => (r.critical & 128) && !KNOWN.has(tags[i]))) return false;
  const issue = records.flatMap((r, i) => (tags[i] === 'issue' ? [Object.values(r).find(v => typeof v === 'string')] : []));
  if (issue.length === 0) return true;
  return issue.some(value => {
    const [domain, ...params] = value.split(';').map(part => part.trim());
    if (domain.toLowerCase() !== authority) return false;
    const methods = params.find(p => p.toLowerCase().startsWith('validationmethods='));
    const accountBound = params.some(p => p.toLowerCase().startsWith('accounturi='));
    return !accountBound && (!methods || /(^|[=,])(http-01|tls-alpn-01)(,|$)/i.test(methods));
  });
}
```
Report `accounturi` as a separate "check by hand" warning rather than a hard failure, if that is preferred. Change the test at line 128 so it expects these cases.

## Info

### IN-01: `stop` on a `pending` instance fails with IncorrectInstanceState

**File:** `infra/demo/demo.mjs:120-131`
**Issue:** `start` waits out `stopping` (line 126), but `stop` does not wait out `pending`. `StopInstances` on a pending instance returns `IncorrectInstanceState`, so `demo stop` straight after `demo start` (or after a scheduler retry) fails with exit code 254.
**Fix:** `if (action === 'stop' && instance.state === 'pending') aws(ec2Args('wait', region, ['instance-running', '--instance-ids', instance.id]));`

### IN-02: The budget measures spend net of credits and refunds

**File:** `infra/demo/budget.tf:4-27`
**Issue:** With no `cost_types` block, AWS Budgets includes credits and refunds. If the account holds promotional credits, actual "cost" stays near zero and neither notification fires, however much the demo uses.
**Fix:** Add `cost_types { include_credit = false  include_refund = false }` if the alert should track gross usage. Otherwise state the behaviour in the README "Budget" section.

### IN-03: The README says budget subscribers must confirm an email; AWS Budgets email subscribers do not

**File:** `infra/demo/README.md:49`
**Issue:** Confirmation applies to SNS topic subscriptions. Budgets emails subscribers directly. An operator waiting for a confirmation email that never comes may think the budget is broken.
**Fix:** Drop the sentence, or replace it with "AWS sends the alerts from `aws-budgets@...`; check that it is not filtered as spam."

### IN-04: The versioned state bucket keeps every lock-file version and delete marker forever

**File:** `infra/demo/state/main.tf:44-50`
**Issue:** `use_lockfile` writes and deletes `demo/terraform.tfstate.tflock` on every plan and apply. With versioning on, each run leaves a noncurrent version and a delete marker, along with every old state version. The cost is negligible but grows without bound, and the bucket's `prevent_destroy` makes a later cleanup awkward.
**Fix:** Add an `aws_s3_bucket_lifecycle_configuration` that expires noncurrent versions after 90 days (keeping, say, the newest 10) and removes expired delete markers.

### IN-05: Region and hostnames are defined twice and can drift

**File:** `infra/demo/demo.mjs:103`, `infra/demo/lib.mjs:3-5`, `infra/demo/outputs.tf:1-4`, `infra/demo/variables.tf:1-5`
**Issue:** The CLI uses `AWS_REGION` or a hard-coded `ap-southeast-2`, independently of `var.region`. If the operator sets `region` in `terraform.tfvars`, `demo.mjs` reports "no demo instance found". The five hostnames also live in both `outputs.tf` and `lib.mjs`, with no test that keeps them equal.
**Fix:** Add a test that parses `local.hostnames` from `outputs.tf` and compares it with `HOSTNAMES`. Make the "no instance" error mention the region it searched, for example `in ${region}; set AWS_REGION if the stack is elsewhere`.

### IN-06: Guardrail tests assume LF in `.tf` files, which `.gitattributes` pins only for `*.sh`

**File:** `.gitattributes:38`, `infra/demo/tests/demo.test.mjs:17`, `infra/demo/tests/demo.test.mjs:42`, `infra/demo/tests/demo.test.mjs:94`
**Issue:** The regexes match `\{\n` and `\n\s+`. A Windows checkout with `core.autocrlf=true` (Git for Windows' installer default) gets CRLF `.tf` files and the tests fail. `terraform fmt -check` may also flag them. Separately, `!*.tfvars.example` in `.gitignore` is a no-op, because `*.tfvars` never matches `terraform.tfvars.example`.
**Fix:** Add `infra/demo/**/*.tf text eol=lf`, `infra/demo/**/*.hcl* text eol=lf` and `infra/demo/**/*.mjs text eol=lf` to `.gitattributes`, or normalise `\r\n` when the tests read the files.

### IN-07: A failed nightly stop is silent

**File:** `infra/demo/schedule.tf:51-59`
**Issue:** After three retries a failed `StopInstances` call (a revoked role, an instance replaced outside Terraform) is dropped. No dead-letter queue or alarm records it, so the instance runs all night and the only signal is the month-end budget.
**Fix:** Add `dead_letter_config { arn = aws_sqs_queue.nightly_stop_dlq.arn }` (with `sqs:SendMessage` for the scheduler role), or a CloudWatch alarm on the `AWS/Scheduler` `TargetErrorCount` metric. At minimum, make `demo.mjs status` warn when the instance is running after 19:00 Sydney time.

---

_Reviewed: 2026-11-03_
_Reviewer: gsd-code-reviewer_
_Depth: standard_

## Resolution (2026-11-03)

| Finding | Outcome |
| --- | --- |
| CR-01 | Fixed. `user-data.sh` waits up to ten minutes for a route out before any download, `dnf` and `curl` retry, and the README's first-apply step checks `cloud-init status --long` and says how to replace the instance if first boot failed. |
| WR-01 | Fixed. The subnet's zone is the variable `availability_zone`, default `ap-southeast-2a`. |
| WR-02 | Fixed. An inline policy grants the Session Manager and Run Command actions only; the managed policy and its `ssm:GetParameter(s)` on `*` are gone. Phase 5 adds its own parameter path. |
| WR-03 | Fixed. Hop limit 1; Phase 5 raises it only with a stated need. |
| WR-04 | Fixed. `cpu_credits` variable, default `standard`. |
| WR-05 | Fixed. The README gives a Docker `terraform` function with the AWS credentials mounted read-only, and the checks section runs `fmt` and `validate` for both stacks. |
| WR-06 | Fixed in `381a2e6c`: both lock files committed with hashes for linux, windows and macOS. |
| WR-07 | Fixed. The CAA check fails closed on `accounturi`, on `validationmethods` without `http-01`, and on critical records with unknown tags, and reads tags in any case. Tests added. |
| IN-01 | Fixed. `stop` waits for a pending instance to run first. |
| IN-02 | Documented in the README ("Budget"). |
| IN-03 | Fixed. The README no longer asks for a confirmation. |
| IN-04 | Fixed. Noncurrent state versions expire after 90 days, with expired delete markers removed. |
| IN-05 | Accepted. Region and hostnames are fixed by the brief; the static tests read the Terraform and would show a drift in review. |
| IN-06 | Fixed. `.tf` files are LF on every checkout, and the redundant `!*.tfvars.example` is removed. |
| IN-07 | Accepted and documented: the morning `status` check and the budget cover a missed stop for a demo instance. |

The Compose checksum in `user-data.sh` was taken from the `v2.40.3` release's published `docker-compose-linux-x86_64.sha256` when the stack was written.
