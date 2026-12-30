#!/usr/bin/env bash
# Checks that a built image migrates its database, then serves, and that it never serves after a
# failed migration. Uses the local Postgres: run `pnpm services` first.
# Usage: scripts/check-image.sh <image> [expected version]
set -euo pipefail

image=$1
expected=${2:+\"$2\"}
expected=${expected:-null}
name=onyva-image-check-$$
database=onyva_image_check_$$
network=onyva_default

sql() { docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtAX -U onyva "$@"; }

fail() {
  echo "FAILED: $1" >&2
  docker logs "$name" >&2 || true
  exit 1
}

clean_up() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  sql -d postgres -c "drop database if exists $database with (force)" || true
}
trap clean_up EXIT

start() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" --network "$network" --memory 512m \
    -e DATABASE_URL="postgres://onyva:onyva@postgres:5432/$database" \
    -e APP_URL=http://localhost:3000 \
    -e AUTH_SECRET=image-check-secret-of-at-least-32-characters \
    -e TURNSTILE_SITE_KEY=1x00000000000000000000BB \
    -e TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA \
    -e SMTP_URL=smtp://mailpit:1025 \
    -e EMAIL_FROM="Onyva <hello@onyva.localhost>" \
    "$image" >/dev/null
}

status() { docker inspect -f "$1" "$name"; }

sql -d postgres -c "create database $database"

echo "A new database is migrated before the server starts"
start
for _ in $(seq 60); do
  [ "$(status '{{.State.Health.Status}}')" = healthy ] && break
  [ "$(status '{{.State.Running}}')" = true ] || fail "the container stopped"
  sleep 1
done
[ "$(status '{{.State.Health.Status}}')" = healthy ] || fail "the container is not healthy"
[[ "$(docker logs "$name" 2>&1)" == *"Migrations applied"*Ready* ]] ||
  fail "the migrations did not run before the server"
[ -n "$(sql -d "$database" -c "select to_regclass('groups')")" ] || fail "no table was created"

echo "It serves the pages and their files, without being root"
fetch() { docker exec "$name" wget -qO- "http://127.0.0.1:3000$1"; }
[ "$(docker exec "$name" id -u)" != 0 ] || fail "the server runs as root"
[[ "$(fetch /api/health)" == *"\"version\":$expected"* ]] || fail "the health check has the wrong version"
page=$(fetch /en) || fail "the page does not load"
[[ $page =~ /_next/static/[^\"?]+\.js ]] || fail "the page has no script"
script=${BASH_REMATCH[0]}
fetch "$script" >/dev/null || fail "the static files are missing"

echo "It stops when asked"
docker stop -t 10 "$name" >/dev/null
[ "$(status '{{.State.ExitCode}}')" != 137 ] || fail "the server had to be killed"

echo "A failed migration stops the container before the server starts"
sql -d "$database" -c "drop schema drizzle cascade" # The first migration now meets existing tables.
start
code=$(timeout 60 docker wait "$name") || fail "the container kept running"
[ "$code" != 0 ] || fail "the container reported a success"
[[ "$(docker logs "$name" 2>&1)" != *Ready* ]] || fail "the server started"

echo "Image checked"
