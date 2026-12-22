#!/bin/sh
# Exercises install.sh against a local fake release. Nothing is installed on this computer.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
port=18473
server=
stop() {
  [ -z "$server" ] || kill "$server" 2>/dev/null || true
  server=
}
trap 'stop; rm -rf "$work"' EXIT

serve() {
  stop
  python3 "$root/scripts/fake-release.py" "$work/site" "$port" "$@" &
  server=$!
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    curl -fs -o /dev/null "http://127.0.0.1:$port/" && return
    sleep 0.2
  done
  echo "fake release server did not start" >&2
  exit 1
}
expect() {
  case "$2" in
    *"$1"*) ;;
    *) printf 'FAIL: expected "%s" in:\n%s\n' "$1" "$2" >&2; exit 1 ;;
  esac
}
install() { env SOPHIA_BASE_URL="http://127.0.0.1:$port" "$@" sh "$root/install.sh" 2>&1; }

release="$work/site/download/v9.9.9"
mkdir -p "$release" "$work/bin"
for file in Linux-x64.deb Linux-x64.rpm Linux-x64.AppImage Linux-ARM64.deb Linux-ARM64.rpm Linux-ARM64.AppImage; do
  printf 'fake %s\n' "$file" >"$release/Sophia-9.9.9-$file"
done
(cd "$release" && sha256sum Sophia-* >SHA256SUMS)
printf '#!/bin/sh\n' >"$work/bin/dnf"
chmod +x "$work/bin/dnf"

serve v9.9.9
out=$(install SOPHIA_DRY_RUN=1 SOPHIA_FORMAT=deb)
expect "Checksum verified" "$out"
expect "apt-get install -y" "$out"
expect "Sophia-9.9.9-Linux-" "$out"
echo "ok   latest release resolves and a deb is verified"

out=$(install SOPHIA_DRY_RUN=1 SOPHIA_FORMAT=rpm SOPHIA_VERSION=9.9.9 PATH="$work/bin:$PATH")
expect "dnf install -y" "$out"
echo "ok   an rpm goes to dnf and a pinned version is honoured"

out=$(install SOPHIA_FORMAT=appimage SOPHIA_INSTALL_DIR="$work/apps" XDG_DATA_HOME="$work/data")
test -x "$work/apps/Sophia.AppImage"
grep -q "Exec=\"$work/apps/Sophia.AppImage\"" "$work/data/applications/sophia.desktop"
expect "is installed" "$out"
echo "ok   an AppImage is copied with a menu entry"

for file in "$release"/Sophia-*; do echo tampered >>"$file"; done
if out=$(install SOPHIA_DRY_RUN=1 SOPHIA_FORMAT=deb); then
  echo "FAIL: a tampered download was accepted" >&2
  exit 1
fi
expect "does not match its checksum" "$out"
echo "ok   a tampered download is refused"

: >"$release/SHA256SUMS"
if out=$(install SOPHIA_DRY_RUN=1 SOPHIA_FORMAT=deb); then
  echo "FAIL: an unlisted download was accepted" >&2
  exit 1
fi
expect "does not list" "$out"
echo "ok   a download missing from SHA256SUMS is refused"

serve
if out=$(install SOPHIA_DRY_RUN=1); then
  echo "FAIL: a missing release was accepted" >&2
  exit 1
fi
expect "no published release yet" "$out"
echo "ok   a repository without a release is explained"
