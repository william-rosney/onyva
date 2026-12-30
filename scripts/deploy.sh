#!/usr/bin/env bash
# Tells Dokploy to run an image, then waits until the site answers with that version.
# Usage: scripts/deploy.sh <image> <version>
# Needs DOKPLOY_URL, DOKPLOY_APPLICATION_ID, DOKPLOY_TOKEN and SITE_URL.
set -euo pipefail

image=$1
version=$2
timeout=${DEPLOY_TIMEOUT:-300}

# This log is public: it shows neither the answers nor the address of Dokploy. The token goes through a file descriptor, so that it
# does not appear in the list of processes.
call() {
  local status
  status=$(curl --fail --silent --max-time 30 --output /dev/null --write-out '%{http_code}' \
    --header @<(printf 'x-api-key: %s' "$DOKPLOY_TOKEN") \
    --json "$2" "$DOKPLOY_URL/api/$1") || {
    echo "Dokploy did not accept $1 (HTTP status $status, 000 means no answer)" >&2
    return 1
  }
}

# The image is public, so it needs no registry account. Dokploy refuses null here.
call application.saveDockerProvider "$(jq -n --arg id "$DOKPLOY_APPLICATION_ID" --arg image "$image" \
  '{applicationId: $id, dockerImage: $image, username: "", password: "", registryUrl: ""}')"
call application.deploy "$(jq -n --arg id "$DOKPLOY_APPLICATION_ID" --arg title "$version" \
  '{applicationId: $id, title: $title}')"

echo "Waiting for $SITE_URL to run $version"
until curl --fail --silent --max-time 10 "$SITE_URL/api/health" |
  jq -e --arg version "$version" '.version == $version' >/dev/null 2>&1; do
  if ((SECONDS > timeout)); then
    echo "The site does not run this version after $timeout seconds. Read the log in Dokploy." >&2
    exit 1
  fi
  sleep 5
done
echo "Deployed"
