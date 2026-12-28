#!/usr/bin/env bash
# Builds a project's Docker image, tagged with the project's Version:
# `scripts/build-image.sh server` builds apps/server/Dockerfile as
# track-arcade-server:<version>. The project's `image` Target calls it, because
# notch doesn't substitute a Version into a command. It works from any folder:
# the build context is always the repository root.
set -euo pipefail

usage() {
    echo "usage: $0 <server|web>" >&2
    exit 2
}

[ $# -eq 1 ] || usage
project=$1
case $project in
    server | web) ;;
    *) usage ;;
esac

cd "$(dirname "${BASH_SOURCE[0]}")/.."
manifest=apps/$project/notch.toml

version=$(notch -f "$manifest" project | sed -n 's/^version: *//p')
if [ -z "$version" ]; then
    echo "$0: no version: line in the output of notch -f $manifest project" >&2
    exit 1
fi

tag=track-arcade-$project:$version
docker build -f "apps/$project/Dockerfile" -t "$tag" .
echo "$tag"
