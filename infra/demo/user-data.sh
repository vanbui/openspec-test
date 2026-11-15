#!/bin/bash
# First boot of the demo instance (Amazon Linux 2023): Docker, the Compose plugin,
# a swap file and the deployment directory. It holds no secret and runs once.
# Check it from a Session Manager shell with `cloud-init status --long`.
set -euo pipefail

COMPOSE_VERSION=v2.40.3
COMPOSE_SHA256=dba9d98e1ba5bfe11d88c99b9bd32fc4a0624a30fafe68eea34d61a3e42fd372

# The instance's only public address is the Elastic IP, which Terraform attaches
# after the instance starts, so wait for a route out (up to ten minutes).
for attempt in $(seq 1 120); do
  if curl -fsS --max-time 5 -o /dev/null https://github.com; then break; fi
  if [ "$attempt" -eq 120 ]; then echo 'user-data: no route to the internet' >&2; exit 1; fi
  sleep 5
done

dnf install -y --setopt=retries=10 docker
systemctl enable --now docker

plugins=/usr/local/lib/docker/cli-plugins
mkdir -p "$plugins"
curl -fsSL --retry 5 --retry-all-errors -o /tmp/docker-compose \
  "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-x86_64"
echo "${COMPOSE_SHA256}  /tmp/docker-compose" | sha256sum --check --strict
install -m 0755 /tmp/docker-compose "$plugins/docker-compose"
rm -f /tmp/docker-compose
docker compose version

# A safety margin above the measured stack (04-CONTEXT.md, D-04).
if [ ! -f /swapfile ]; then
  dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile
  mkswap /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon -a

# Phase 5 deploys the Compose files and the owner-only env file here.
install -d -m 0750 /opt/idambox
