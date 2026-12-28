#!/usr/bin/env bash
# Runs the server and the web app on one origin with live reload. esbuild
# rebuilds the server bundle on every change, Node restarts the server when the
# bundle changes, and the server mounts Vite so the web app hot-reloads.
# Run from the repository root by `notch run dev`, after `server/build`.
#
# A non-interactive shell starts background jobs with SIGINT ignored, so Ctrl-C
# never reaches the children: this script stops them itself. It sticks to
# bash 3.2 (macOS) features, so no `wait -n`.
set -u

builder=''
server=''
sleeper=''

stop_children() {
    kill $builder $server $sleeper 2>/dev/null
    wait $builder $server $sleeper 2>/dev/null
}

# Re-raise the interrupt once the children are gone, so the caller sees the
# Step ended by a signal (notch then exits 130).
on_signal() {
    trap - INT TERM
    stop_children
    kill -INT $$
}
trap on_signal INT TERM

# The builder first deletes the bundle folder. Node's watcher would follow the
# deleted folder and never restart, so start the server only once the builder
# has written a new one: a marker left in the old folder shows when it is gone.
bundle_dir=dist/apps/server
stale_marker=$bundle_dir/.stale
mkdir -p "$bundle_dir"
touch "$stale_marker"
node apps/server/esbuild.config.cjs --watch &
builder=$!

while [ -e "$stale_marker" ] || [ ! -f "$bundle_dir/server.js" ]; do
    if ! kill -0 "$builder" 2>/dev/null; then
        trap - INT TERM
        wait "$builder"
        exit $?
    fi
    sleep 0.2 &
    sleeper=$!
    wait $sleeper
done

WEB_DEV_SERVER=true node --enable-source-maps --watch-path="$bundle_dir" "$bundle_dir/server.js" &
server=$!

# Waiting on a background sleep, not a foreground one, lets a trap run at once.
while kill -0 "$builder" 2>/dev/null && kill -0 "$server" 2>/dev/null; do
    sleep 1 &
    sleeper=$!
    wait $sleeper
done

trap - INT TERM
if kill -0 "$builder" 2>/dev/null; then
    wait "$server"
else
    wait "$builder"
fi
code=$?
stop_children
exit "$code"
