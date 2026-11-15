---
phase: 04-aws-foundation-and-cost-controls
plan: 01
status: complete
requirements: [INFRA-01, INFRA-02, COST-01, COST-02, COST-03, COST-04, EDGE-06]
---

# Plan 04-01 summary: the AWS foundation

## What landed

- `infra/demo/state/`: the state bucket stack (versioned, encrypted, private, TLS-only, old versions expire after 90 days, protected from destroy).
- `infra/demo/`: the demo stack. Its own VPC with one public subnet and no NAT gateway; a `t3.large` Amazon Linux 2023 instance with an encrypted 40 GiB `gp3` root volume, IMDSv2 (hop limit 1), standard CPU credits, no key pair, and a Session Manager role without account-wide parameter access; security group with TCP 80 and 443 only; Elastic IP; EventBridge Scheduler stop at 19:00 `Australia/Sydney`; US$100 monthly account budget; `default_tags` and an optional cost allocation tag. Provider lock files cover linux, windows and macOS.
- `infra/demo/user-data.sh`: Docker, Compose `v2.40.3` checked against its SHA-256, a 2 GiB swap file and `/opt/idambox`, after waiting for the route out.
- `infra/demo/demo.mjs` (`pnpm demo`): `start`, `stop`, `status`, `dns`, with its logic in `lib.mjs`.
- `infra/demo/README.md`: prerequisites (with a Docker stand-in for Terraform), first apply, first-boot check, start and stop, the nightly stop, the budget, cost tags, the Squarespace A records and CAA check, checks without AWS, removal.
- `infra/demo/tests/demo.test.mjs`, run by CI's `static` job.

## Deviations

- Instance size `t3.large` (8 GiB) instead of ADR 0011's estimated 16 GB, following the measured stack (D-04). Revisit in Phase 5 if memory on the instance says otherwise.
- The code review replaced the managed `AmazonSSMManagedInstanceCore` policy with a narrower inline policy, pinned the zone, and set hop limit 1 and standard CPU credits (`04-REVIEW.md`).

## Commits

`6d15f3ed`, `ad759bfb`, `2b6f3cef`, `381a2e6c`, `1e9d2455`, and the commit that records this summary.

## Next

Applied and verified by the operator on 2026-11-03 (`04-VERIFICATION.md`). Next: `/gsd-discuss-phase 5 --ws demo`.
