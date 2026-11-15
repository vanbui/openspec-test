# Phase 4 context: AWS foundation and cost controls

Workstream `demo`. Requirements: INFRA-01, INFRA-02, COST-01, COST-02, COST-03, COST-04, EDGE-06.

## Findings

- There is no infrastructure code in the repository and no Terraform state bucket in account `622632429688` (brief, "Starting point"). The state bucket must exist before the stack that uses it.
- The full local stack measured 3.8 to 3.9 GiB, and `docker/README.md` ("Memory") advises allowing about 5 GiB for the containers and giving Docker at least 8 GB. ADR 0011's 16 GB was an estimate.
- On the instance nothing is built: Phase 5 deploys images that the operator pushes to ECR, and Phase 6's CI publishes them. The instance only pulls and runs.
- Amazon Linux 2023 ships the SSM agent and a `docker` package, but no Compose plugin, so user-data installs Compose itself.
- Since 2024 AWS charges for every public IPv4 address, an Elastic IP included, whether the instance is running or stopped (about US$3.65 a month).
- A cost allocation tag can be activated only after AWS has seen it on a resource, which can take up to 24 hours after the first apply.
- This phase changes nothing under `apps/backend` or `apps/csrm`.

## Decisions

- **D-01 Layout.** The stack lives in `infra/demo/`. A second, tiny stack in `infra/demo/state/` creates the S3 state bucket with local state (its state file stays git-ignored on the operator's machine; the bucket is all it holds). The main stack keeps its state in that bucket with S3-native locking (`use_lockfile`, Terraform 1.10 or later), so no DynamoDB table is needed. The bucket name, which includes the account id, is given at `terraform init` through a git-ignored `backend.hcl`, with a committed example.
- **D-02 Phase scope inside the one stack.** Phase 4 creates the network, instance, Elastic IP, instance role, nightly stop and budget. ECR, the attachment bucket and its KMS key (INFRA-03), SSM parameters (EDGE-04) and GitHub OIDC (CICD-01) are added to the same stack by Phases 5 and 6, so INFRA-01 ("the whole AWS demo from one stack") is complete at the end of the milestone, not here.
- **D-03 Network.** A new VPC (`10.42.0.0/16`) with one public subnet, an internet gateway and no NAT gateway. Nothing references `vpc-5659543f` or any existing resource. IPv4 only.
- **D-04 Instance size: `t3.large` (8 GiB), not 16 GB.** It follows the measured figure: about 5 GiB for the containers leaves room for the OS, Docker and ClamAV's signature reload, and user-data adds a 2 GiB swap file as a safety margin. `instance_type` is a variable, so moving to `t3.xlarge` is a one-line change if Phase 5 measures otherwise on the instance. It roughly halves the running cost against the ADR's estimate.
- **D-05 Instance.** Amazon Linux 2023 `x86_64` from AWS's public SSM parameter, read at creation and then ignored, so a newer AMI never replaces the instance and its data. One encrypted 40 GiB `gp3` root volume holds Docker's images and volumes; it persists while the instance is stopped (INFRA-04 is proven in Phase 5). IMDSv2 required, no key pair, detailed monitoring off.
- **D-06 Access (INFRA-02).** The instance role has `AmazonSSMManagedInstanceCore` and nothing else in this phase. The security group allows inbound TCP 80 and 443 only, from anywhere, since Caddy needs 80 for Let's Encrypt's HTTP challenge and redirects it. Outbound is open: ECR, SSM, Let's Encrypt and the AI provider all need it.
- **D-07 User-data.** Installs Docker from the AL2023 package and Compose `v2.40.3` as a CLI plugin, checked against its pinned SHA-256, adds the swap file, and creates `/opt/idambox` for Phase 5's deployment. It runs once, at first boot. It installs nothing else and holds no secret.
- **D-08 Start and stop (COST-01).** `node infra/demo/demo.mjs start|stop|status`, with the AWS CLI underneath, in the same style as `docker/showcase/showcase.mjs`. It finds the instance by its tags (`Project=idambox`, `Environment=demo`), so it needs no Terraform state, and refuses when it finds none or more than one. `start` waits until the instance is running and prints the Elastic IP.
- **D-09 Nightly stop (COST-02).** An EventBridge Scheduler schedule, `cron(0 19 * * ? *)` in `Australia/Sydney`, calls `ec2:StopInstances` through the universal target. Its role may stop this one instance and nothing else. Scheduler handles daylight saving through the time zone.
- **D-10 Budget (COST-03).** A monthly `COST` budget of US$100 for the whole account, with an email when actual spend passes 100% and an early warning when forecast spend passes 100%. The address is a required variable kept in the git-ignored `terraform.tfvars`, so no address is committed.
- **D-11 Tags (COST-04).** Provider `default_tags` put `Project=idambox`, `Environment=demo` and `ManagedBy=terraform` on every resource. Activating `Project` as a cost allocation tag is done by `aws_ce_cost_allocation_tag`, behind `activate_cost_allocation_tag` (default `false`), because it fails until AWS has seen the tag: the operator turns it on in a second apply a day later. The README shows how to filter Cost Explorer by it.
- **D-12 DNS (EDGE-06).** `infra/demo/README.md` lists the five Squarespace A records against the Elastic IP (Terraform outputs it and the records), and the CAA check on `bproton.com` and `demo.bproton.com`. `node infra/demo/demo.mjs dns` checks both: every hostname resolves to the Elastic IP, and no CAA record shuts out `letsencrypt.org`.
- **D-13 Checks without AWS.** Terraform `fmt -check` and `validate` run in the pinned `hashicorp/terraform:1.13.4` image (Terraform is not installed on the host), and `infra/demo/tests/demo.test.mjs` checks the guardrails statically (ports, IMDSv2, encryption, schedule, budget, tags, no SSH, no reference to the existing VPC) and tests the script's pure logic. CI runs the `node --test` file with the others.

## Operator gate

Applying the stack spends money in the AWS account, and the A records are a manual step at Squarespace. Both are the operator's. This phase builds and checks everything that does not need AWS, then stops at the gate with the exact commands in `infra/demo/README.md`. Success criteria 1 to 5 are proven against AWS once the operator has applied the stack and added the records.

## Handoff

- Phase 5: ECR repositories, the attachment bucket and KMS key, SSM parameters, the instance role's extra permissions, the Caddy demo overlay, the `demo` operator in `operator.ts` over SSM. Measure memory on the instance and revisit D-04 if needed.
- Phase 6: the GitHub OIDC provider and role in this stack.
