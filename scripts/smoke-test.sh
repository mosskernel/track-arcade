#!/usr/bin/env bash
# Checks that a running Track Arcade answers the paths people and phones use:
# the API, the web app on / and /join/<code>, and the Socket.IO handshake.
# `scripts/smoke-test.sh [base-url]` (default http://127.0.0.1:3000) waits up to
# 60 s for /api/config, then exits non-zero on the first failed check. It works
# against Compose and against `notch run dev`, which serve the same paths.
set -euo pipefail

base_url=${1:-http://127.0.0.1:3000}
base_url=${base_url%/}
wait_seconds=60

body_file=$(mktemp)
trap 'rm -f "$body_file"' EXIT

fail() {
    echo "FAIL: $*" >&2
    exit 1
}

# Fetches a path into $body_file and prints its HTTP status code.
fetch() {
    curl -sS -o "$body_file" -w '%{http_code}' "$base_url$1" 2>/dev/null || echo 000
}

expect_status() {
    local path=$1 expected=$2 code
    code=$(fetch "$path")
    [ "$code" = "$expected" ] || fail "GET $path returned $code, expected $expected"
}

wait_for_api() {
    local deadline=$((SECONDS + wait_seconds))
    until [ "$(fetch /api/config)" = 200 ]; do
        [ "$SECONDS" -lt "$deadline" ] || fail "$base_url/api/config did not answer 200 within $wait_seconds s"
        sleep 2
    done
}

check_api() {
    expect_status /api/config 200
    [ "$(head -c 1 "$body_file")" = '{' ] || fail "GET /api/config did not return a JSON object"
    echo "ok: GET /api/config 200 with JSON"
}

check_web_app() {
    local path=$1
    expect_status "$path" 200
    grep -q '<div id="root">' "$body_file" || fail "GET $path did not return the web app's index.html"
    echo "ok: GET $path 200 with the web app"
}

check_socket_handshake() {
    local path='/socket.io/?EIO=4&transport=polling'
    expect_status "$path" 200
    [ "$(head -c 2 "$body_file")" = '0{' ] || fail "GET $path did not return a Socket.IO handshake"
    echo "ok: GET $path 200 with a Socket.IO handshake"
}

echo "Smoke-testing $base_url"
wait_for_api
check_api
check_web_app /
check_web_app /join/ABCD
check_socket_handshake
echo "All checks passed"
