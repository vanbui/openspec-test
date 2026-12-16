# Demo environment on AWS

The AWS side of the IdamBox Demo environment: one Terraform stack for the network, the instance and its cost controls, and the commands that start and stop it. The hosting decision is [ADR 0011](../../docs/adr/0011-single-instance-compose-for-demo-environment.md). The stack running on the instance, and how it is deployed, are in "Phase 5: bring up the Demo environment" below.

| What | Where |
| --- | --- |
| Account and region | `622632429688`, `ap-southeast-2` |
| Network | Its own VPC `10.42.0.0/16` with one public subnet, no NAT gateway, nothing shared with existing workloads |
| Instance | `idambox-demo`, `t3.large` (8 GiB, CPU credits `standard`) on Amazon Linux 2023 `x86_64` in `ap-southeast-2a`, encrypted 40 GiB `gp3` root volume, 2 GiB swap |
| Open ports | 80 and 443 only. No SSH: access is through SSM Session Manager |
| Nightly stop | 7pm Sydney time, every day, through EventBridge Scheduler |
| Budget | US$100 a month for the whole account, by email |
| Tags | `Project=idambox`, `Environment=demo`, `ManagedBy=terraform` on every resource |
| Images | ECR `idambox-backend`, `idambox-csrm`, `idambox-lms`, `idambox-midpoint`, immutable tags by git SHA, scanned on push, the last 10 kept |
| Attachments | `idambox-demo-attachments-<account>`: private, versioned, SSE-KMS with its own rotating key, TLS only, the lifecycle rules of `apps/backend/README.md` |
| Releases | `idambox-demo-deploy-<account>`: each deployment's Compose and showcase files, kept 90 days |
| Settings | SSM Parameter Store under `/idambox/demo/`: `config/` from Terraform, `secrets/` (SecureStrings) from `demo.mjs` |

The instance size follows the measured local stack (3.8 to 3.9 GiB, `docker/README.md`, "Memory"), not ADR 0011's 16 GB estimate. If the stack needs more on the instance, set `instance_type = "t3.xlarge"` in `terraform.tfvars` and apply: the instance is stopped, resized and started, and keeps its data.

## Prerequisites

- Terraform 1.10 or later (S3-native state locking) on the operator's machine. Without it, Docker can stand in, with your AWS credentials mounted read-only; from Git Bash, run this once in the shell and the `terraform` commands below work unchanged:

  ```bash
  terraform() { MSYS_NO_PATHCONV=1 docker run --rm -it -v "$PWD:/repo" -w /repo -v "$HOME/.aws:/root/.aws:ro" -e AWS_PROFILE -e AWS_REGION hashicorp/terraform:1.13.4 "$@"; }
  ```

- The AWS CLI v2 with credentials for the account, and the Session Manager plugin for `aws ssm start-session`.
- Node.js, for `infra/demo/demo.mjs`.

Run the commands below from the repository root. They are written for Git Bash. In PowerShell, quote any argument that starts with `-` and contains a `.` or `=`, such as `'-backend-config=backend.hcl'`: PowerShell otherwise splits it at the `.` and Terraform reports "No positional arguments are expected".

## First apply

1. Create the state bucket once. Its own state stays in `infra/demo/state/terraform.tfstate` on your machine (git-ignored); the bucket is all it holds, and it is protected from `destroy`.

   ```bash
   terraform -chdir=infra/demo/state init
   ```

   ```bash
   terraform -chdir=infra/demo/state apply
   ```

2. Copy `infra/demo/backend.hcl.example` to `infra/demo/backend.hcl` and set `bucket` to what `terraform -chdir=infra/demo/state output -raw bucket` prints. Copy `infra/demo/terraform.tfvars.example` to `infra/demo/terraform.tfvars` and set `budget_alert_emails`. Both copies are git-ignored.

3. Create the stack:

   ```bash
   terraform -chdir=infra/demo init -backend-config=backend.hcl
   ```

   ```bash
   terraform -chdir=infra/demo apply
   ```

   The outputs give the instance id, the Elastic IP, the A records to add and the Session Manager command.

4. Check the first boot. A few minutes after the apply, open a Session Manager shell ("Start, stop and status" below) and run `cloud-init status --long`, which should say `status: done`, then `docker compose version`. If it says `error`, `/var/log/cloud-init-output.log` says why; user-data runs only once, so fix the cause and replace the instance with `terraform -chdir=infra/demo apply -replace=aws_instance.demo`.

5. Add the DNS records ("DNS records" below).

6. A day later, activate the cost allocation tag ("Cost tags" below).

## Start, stop and status

```bash
node infra/demo/demo.mjs start
```

```bash
node infra/demo/demo.mjs stop
```

```bash
node infra/demo/demo.mjs status
```

`pnpm demo <command>` does the same. The commands find the instance by its tags, so they need AWS credentials but no Terraform state, and they refuse when they find no instance or more than one. They use `AWS_REGION`, or `ap-southeast-2`. `start` and `stop` wait until the instance has got there. midPoint takes a few minutes to start after the instance does, so start the demo ahead of time.

Data stays on the root volume while the instance is stopped. A stopped instance still costs its volume and its Elastic IP (about US$7 a month together).

To open a shell on the instance:

```bash
aws ssm start-session --region ap-southeast-2 --target "$(terraform -chdir=infra/demo output -raw instance_id)"
```

It needs the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html) beside the AWS CLI; without it the command says `SessionManagerPlugin is not found`. The shell runs as `ssm-user`, and Docker belongs to root, so use `sudo docker ps` and `sudo docker compose …` there.

## Nightly stop

The schedule `idambox-demo-nightly-stop` stops the instance at 19:00 in `Australia/Sydney` every day, following daylight saving. Its role may stop this one instance and nothing else. It never starts the instance. To keep a demo running later, start it again after 7pm.

## Budget

The budget `idambox-account-monthly` covers the whole account, not just the demo. It emails `budget_alert_emails` directly, with no subscription to confirm, when actual spend for the month passes US$100, and earlier when AWS forecasts the month will pass it. It counts spend net of credits and refunds, so promotional credits can keep it quiet while usage is real; Cost Explorer shows the gross figure.

A nightly stop that fails is not alarmed. `node infra/demo/demo.mjs status` in the morning shows whether the instance ran overnight, and the budget catches a run that goes on for long.

## Cost tags

AWS can activate a tag for cost allocation only after it has seen the tag on a resource, which can take up to 24 hours after the first apply. Then set `activate_cost_allocation_tag = true` in `terraform.tfvars` and apply again. From then on, Cost Explorer can filter or group by the `Project` tag (value `idambox`) to show demo spend on its own. Costs from before the activation are not tagged.

## DNS records

`bproton.com` is hosted at Squarespace, so the records are added by hand (there is no Route 53). The Elastic IP does not change while the stack exists, so this is a one-time step.

1. Check the CAA records first. A CAA record on `bproton.com` or `demo.bproton.com` that does not name `letsencrypt.org` stops Caddy getting certificates. On Windows use `nslookup -type=CAA bproton.com`.

   ```bash
   dig +short CAA bproton.com
   ```

   ```bash
   dig +short CAA demo.bproton.com
   ```

   No output for either means any CA may issue, and nothing needs to change. If there is an `issue` record and none names `letsencrypt.org`, add `0 issue "letsencrypt.org"` at Squarespace next to the existing ones.

2. Print the records:

   ```bash
   terraform -chdir=infra/demo output dns_records
   ```

3. In Squarespace, open Domains, `bproton.com`, DNS, and add one A record for each hostname, with the Elastic IP as its data:

   | Host | Type | Data |
   | --- | --- | --- |
   | `csrm.demo` | A | the Elastic IP |
   | `lms.demo` | A | the Elastic IP |
   | `auth.demo` | A | the Elastic IP |
   | `api.demo` | A | the Elastic IP |
   | `midpoint.demo` | A | the Elastic IP |
   | `mail.demo` | A | the Elastic IP |

4. Check them once they have propagated (usually minutes, at most the record's TTL):

   ```bash
   node infra/demo/demo.mjs dns
   ```

   It checks that each of `csrm`, `lms`, `auth`, `api`, `midpoint` and `mail` under `demo.bproton.com` resolves to the Elastic IP and nothing else, and that the CAA records that apply to it allow `letsencrypt.org`. It exits non-zero until both are true.

   Some home routers and networks drop CAA queries over plain DNS while answering A queries. When a CAA query goes unanswered, the command asks over HTTPS instead (`cloudflare-dns.com`) and says so; the first unanswered query costs about ten seconds. Windows `nslookup` cannot query CAA at all ("unknown query type").

## Phase 5: bring up the Demo environment

The instance runs the same stack as the local showcase (`docker/README.md`, "Local showcase"), with `docker/docker-compose.demo.yaml` laid over it: Let's Encrypt certificates, the console gate, images from ECR at one git SHA, attachments in S3, and a real AI provider. Every step below runs on the operator's machine. The ones that act on the instance send `node docker/showcase/showcase.mjs <command>` over SSM Run Command, as root, to the deployed release in `/opt/idambox/current`, so bootstrap, reset and their guards are the same code locally and on AWS. Nothing changes on the instance until you deploy.

| Address | What | Who can reach it |
| --- | --- | --- |
| `https://csrm.demo.bproton.com` | CSRM | Anyone, then Keycloak sign-in |
| `https://lms.demo.bproton.com` | LMS | Anyone, then Keycloak sign-in |
| `https://auth.demo.bproton.com` | Keycloak | Anyone; its `/admin` console and the `master` realm behind the console gate |
| `https://api.demo.bproton.com` | Strapi's API | Anyone; `/admin` behind the console gate; `/scim` and `/admin/register-admin` refused |
| `https://midpoint.demo.bproton.com` | midPoint's console | Console gate |
| `https://mail.demo.bproton.com` | Mailpit | Console gate |

The console gate is one shared user (`presenter`) and password, in Caddy's basic auth. Under `/admin`, Strapi's and Keycloak's consoles send their own Bearer token, so a request carrying one passes to the console, which checks it. The sign-in, registration and password-reset calls check no token, so they need the gate whatever the request carries. midPoint reaches the backend's SCIM endpoint on the Compose network, and the edge refuses that path. The edge also limits the size of a request body (`docker/showcase/Caddyfile.demo`). Mail goes to Mailpit, whose SMTP port is published nowhere, and the backend's mail provider is `stub`, so no email leaves the instance.

Only the backend container can take the instance role's credentials, which it needs for S3. `deploy` installs a systemd unit, `idambox-metadata-guard.service`, that refuses the metadata address to every other container, before Docker starts them. The backend has a fixed address for this in `docker/docker-compose.demo.yaml`.

Secrets never reach Terraform or a command line. `demo.mjs` writes them to SSM Parameter Store as SecureStrings through a temporary owner-only file, and `deploy` reads `/idambox/demo/` on the instance into the owner-only `/opt/idambox/demo.env`. The realm is rendered from the committed one by the same code as locally, which stops if a `*-local-secret` value or a localhost redirect URI would reach it.

### Steps

1. **Apply the stack again** to add ECR, the buckets and key, the `config/` parameters and the instance role's new permissions. It also raises the instance's metadata hop limit to 2, an in-place change, so the backend container can use the role for S3. Review the plan: nothing may be replaced.

   ```bash
   terraform -chdir=infra/demo apply
   ```

2. **Write the secrets.** This generates every secret the stack needs, plus the console gate's password and its bcrypt hash (made by `caddy hash-password` in the pinned Caddy image, so Docker must be running). It fills only what SSM lacks; `--force` replaces them all, after which deploy and then reset.

   ```bash
   node infra/demo/demo.mjs secrets
   ```

3. **Set the AI provider.** Create a dedicated key in the provider's console with a monthly spending limit, then paste it at the prompt and press Enter. The key is not shown as you paste it; never paste it anywhere else. Piped input works too, and only its first line is read. The classification ceiling stays `Internal`, and the stack refuses to start without the provider, a key, a model and an https base URL for both the assessment and the questionnaire.

   ```bash
   node infra/demo/demo.mjs ai --model gpt-5-mini
   ```

   `--base-url` defaults to `https://api.openai.com/v1`.

4. **Start the instance** if it is stopped (`node infra/demo/demo.mjs start`), and **publish the images** for a commit. `publish` builds `linux/amd64` images from a clean checkout of exactly that commit and pushes them tagged by its SHA; an image already in ECR is skipped.

   ```bash
   node infra/demo/demo.mjs publish
   ```

5. **Deploy** the same commit. This uploads its `docker/` and `infra/demo/` files as a release, unpacks it on the instance, installs Node there on the first run, renders the env file, logs in to ECR, pulls the images and starts the stack. Caddy asks Let's Encrypt for the six certificates on the first start.

   ```bash
   node infra/demo/demo.mjs deploy
   ```

6. **Bootstrap**, once after the first deployment and safe to repeat. It creates the first Strapi administrator (`strapi-admin@idambox.test`, password in SSM as `STRAPI_ADMIN_PASSWORD`) when there is none, registers the Identity Source, links the Demo personas, issues midPoint's SCIM token (kept in `/opt/idambox/demo.env` across deployments), applies midPoint's objects and loads the HR reference data.

   ```bash
   node infra/demo/demo.mjs bootstrap
   ```

7. **Run the Showcase scenarios** against the Demo target. They run in a browser on your machine, read the personas' and the console gate's passwords from SSM, and reach midPoint over Run Command. `--headed` makes it a walkthrough. The Assessment calls the real AI provider.

   ```bash
   node infra/demo/demo.mjs scenarios
   ```

8. **Measure** the stack's memory on the instance against `t3.large`, and check a stop and start keeps the data:

   ```bash
   node infra/demo/demo.mjs stack-status
   ```

### Taking the hardened edge on a running Demo environment

A Demo environment deployed before 2026-12-16 may have no Strapi administrator, and then anyone can register the first one. Until the steps below are done, check it: open `https://api.demo.bproton.com/admin` through the console gate. If it offers to create an administrator, create one straight away.

1. `node infra/demo/demo.mjs secrets` writes `STRAPI_ADMIN_PASSWORD`, which SSM lacks, and leaves the others alone. `deploy` refuses to start without it.
2. `publish`, then `deploy`, for a commit that has the change. Compose recreates its network for the backend's fixed address, so the stack stops for a few minutes.
3. `node infra/demo/demo.mjs reset`, which discards the demo's data. Keycloak 26.8 refuses the backend's calls until its client has a new scope, and only a fresh import brings that scope, the lockout and the password policy. Reset also creates the Strapi administrator.

### Adding LMS to a running Demo environment

A Demo environment brought up before `idambox-lms` joined the stack needs each of these once, in this order. The reset is needed because Keycloak imports the realm, and with it the `idambox-lms` client, only into an empty database; it discards the demo's data, as every Demo reset does.

1. `terraform -chdir=infra/demo apply` adds the `idambox-lms` repository and lets the instance pull from it. Review the plan: nothing may be replaced.
2. Add the `lms.demo` A record ("DNS records" above), then `node infra/demo/demo.mjs dns` until it passes. Caddy cannot get LMS's certificate before the record resolves.
3. `node infra/demo/demo.mjs secrets` writes the LMS secrets SSM lacks and leaves the others alone.
4. `node infra/demo/demo.mjs publish`, then `node infra/demo/demo.mjs deploy`, for a commit that has LMS.
5. `node infra/demo/demo.mjs reset`.

The personas are Students in LMS, its birthright Role; the stack seeds LMS's catalogue and reference data but no classes or Tutor (`docker/README.md`, "Signing in").

### Day to day

| Command | What it does |
| --- | --- |
| `node infra/demo/demo.mjs deploy <ref>` | Runs another commit; `publish <ref>` first. The data stays |
| `node infra/demo/demo.mjs reset` | Demo reset: the same guard as locally, then the stack goes down, the attachments under `csrm/attachments/` in S3 are deleted, the data volumes go, and bootstrap runs |
| `node infra/demo/demo.mjs stack-status` | The services on the instance and their memory |
| `node infra/demo/demo.mjs stop` / `start` | The data stays on EBS; the stack starts with the instance |

Deleted attachments leave noncurrent versions, which the bucket's lifecycle rule removes after 30 days; the instance role can neither read nor delete a version. To read the console gate's password: `aws ssm get-parameter --with-decryption --name /idambox/demo/secrets/CONSOLE_GATE_PASSWORD --query Parameter.Value --output text`.

## Checks without AWS

`node --test infra/demo/tests/demo.test.mjs infra/demo/tests/environment.test.mjs` checks the guardrails (only 80 and 443 open, no SSH, IMDSv2, encrypted volume, the schedule, the budget, the tags, the private state bucket, no reference to an existing VPC; the attachment bucket's settings, the instance role's least privilege, immutable images, the console gate) and the commands' logic, including the env file rendered from SSM. To format-check and validate both stacks without credentials or a backend (with the Docker `terraform` function from "Prerequisites", or Terraform itself):

```bash
terraform -chdir=infra/demo fmt -check -recursive
```

```bash
for d in infra/demo infra/demo/state; do terraform -chdir=$d init -backend=false -input=false && terraform -chdir=$d validate; done
```

## Removing it

`terraform -chdir=infra/demo destroy` deletes the instance and its data, the Elastic IP, the network, the schedule, the budget, the ECR repositories, both buckets with their files and the `config/` parameters, and schedules the attachment key for deletion after 7 days. The `secrets/` parameters are not Terraform's: delete them with `aws ssm delete-parameters`. Delete the A records at Squarespace afterwards. The state bucket stays; delete it by hand if the demo is gone for good.
