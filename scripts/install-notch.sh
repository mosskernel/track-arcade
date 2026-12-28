#!/usr/bin/env bash
# Installs the pinned notch, replacing the one that is there. Any failure leaves
# that one as it was, prints one line on stderr and exits 1.
#
# NOTCH_VERSION is the Version to install, by default the one in .notch-version.
# NOTCH_INSTALL_DIR is the folder that gets notch, by default ~/.local/bin.
#
# Based on notch-cli's scripts/install-notch.sh. Runs on macOS's bash 3.2 too.
set -euo pipefail

releases_url=https://github.com/twanman1412/notch-cli/releases
version_file=$(cd "$(dirname "$0")/.." && pwd)/.notch-version
temp_dir=
staging_dir=

fail() {
    echo "install-notch: $1" >&2
    exit 1
}

clean_up() {
    [[ -z $temp_dir ]] || rm -rf "$temp_dir" 2> /dev/null || true
    [[ -z $staging_dir ]] || rm -rf "$staging_dir" 2> /dev/null || true
}
trap clean_up EXIT

# Prints the platform as release archives name it: linux-x86_64, macos-arm64.
# An unknown system keeps its own name.
detect_platform() {
    local os arch
    case "$(uname -s)" in
        Linux) os=linux ;;
        Darwin) os=macos ;;
        *) os=$(uname -s | tr '[:upper:]' '[:lower:]') ;;
    esac
    case "$(uname -m)" in
        x86_64 | amd64) arch=x86_64 ;;
        aarch64 | arm64) arch=arm64 ;;
        *) arch=$(uname -m) ;;
    esac
    echo "$os-$arch"
}

# download <url> <file>
download() {
    curl -fsL -o "$2" "$1" 2> /dev/null || fail "cannot download $1"
}

# Prints the SHA-256 checksum of a file. macOS may have only shasum.
checksum() {
    if command -v sha256sum > /dev/null; then
        sha256sum < "$1"
    else
        shasum -a 256 < "$1"
    fi | cut -d ' ' -f 1
}

platform=$(detect_platform)
case $platform in
    linux-x86_64 | linux-arm64 | macos-arm64) ;;
    *) fail "no release for $platform; build notch from source" ;;
esac

version=${NOTCH_VERSION:-}
if [[ -z $version ]]; then
    [[ -f $version_file ]] || fail "cannot find $version_file"
    version=$(tr -d '[:space:]' < "$version_file")
    [[ -n $version ]] || fail "$version_file is empty"
fi

install_dir=${NOTCH_INSTALL_DIR:-}
[[ -n $install_dir ]] || install_dir=~/.local/bin

name=notch-v$version-$platform
archive=$name.tar.gz
archive_url=$releases_url/download/v$version/$archive

temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/install-notch.XXXXXX" 2> /dev/null) || fail "cannot create a temporary folder"

download "$archive_url" "$temp_dir/$archive"
download "$archive_url.sha256" "$temp_dir/$archive.sha256"

actual=$(checksum "$temp_dir/$archive" 2> /dev/null) || actual=
expected=$(cut -d ' ' -f 1 "$temp_dir/$archive.sha256")
[[ -n $actual && $actual == "$expected" ]] || fail "checksum mismatch for $archive"

tar -xzf "$temp_dir/$archive" -C "$temp_dir" 2> /dev/null || fail "cannot unpack $archive"
[[ -f $temp_dir/$name/bin/notch ]] || fail "cannot unpack $archive"

# Staged inside the install folder, so that the final mv is a rename on one filesystem.
mkdir -p "$install_dir" 2> /dev/null || fail "cannot install in $install_dir"
staging_dir=$(mktemp -d "$install_dir/.install-notch.XXXXXX" 2> /dev/null) || fail "cannot install in $install_dir"
staged=$staging_dir/notch
cp "$temp_dir/$name/bin/notch" "$staged" 2> /dev/null || fail "cannot install in $install_dir"

# The braces also silence bash itself, which reports a crash on stderr.
{ "$staged" --version < /dev/null > /dev/null; } 2> /dev/null ||
    fail "the downloaded notch does not run on this machine"

# mv would put notch inside a folder of that name.
[[ ! -d $install_dir/notch ]] || fail "cannot install in $install_dir"
mv -f "$staged" "$install_dir/notch" 2> /dev/null || fail "cannot install in $install_dir"

echo "installed notch $version in $install_dir"
