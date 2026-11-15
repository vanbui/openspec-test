#!/bin/sh
# Strapi starts with some of these empty, logging at most a warning, so the image
# refuses them here. Names a variable, never a value.
set -eu

for name in APP_KEYS API_TOKEN_SALT ADMIN_JWT_SECRET TRANSFER_TOKEN_SALT JWT_SECRET ENCRYPTION_KEY; do
  eval "value=\${${name}:-}"
  if [ -z "${value}" ]; then
    echo "idambox-backend: ${name} must be set" >&2
    exit 1
  fi
done

exec "$@"
