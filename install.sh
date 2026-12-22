#!/bin/sh
# Installs the latest published Sophia release on Linux.
#
#   curl -fsSL https://raw.githubusercontent.com/ziyad455/sophia/main/install.sh | sh
#
# The script downloads one installer from GitHub Releases, checks it against the
# release's SHA256SUMS file and hands it to the system package manager. It never
# touches an existing library.
#
# Optional settings:
#   SOPHIA_VERSION      install this version instead of the latest, for example 1.0.0
#   SOPHIA_FORMAT       deb, rpm or appimage instead of the detected format
#   SOPHIA_INSTALL_DIR  where the AppImage goes (default ~/.local/bin)
#   SOPHIA_DRY_RUN=1    download and verify, then print the install command
set -eu

main() {
  repo="ziyad455/sophia"
  base="${SOPHIA_BASE_URL:-https://github.com/$repo/releases}"
  base="${base%/}"

  [ "$(uname -s)" = Linux ] || fail "this script installs Sophia on Linux. On Windows use install.ps1."
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=ARM64 ;;
    *) fail "Sophia is built for 64-bit Intel, AMD and ARM computers, not $(uname -m)." ;;
  esac
  need curl
  need sha256sum

  tag="${SOPHIA_VERSION:-}"
  if [ -z "$tag" ]; then
    latest=$(curl -fsSL -o /dev/null -w '%{url_effective}' "$base/latest") ||
      fail "could not reach $base. Check your connection and try again."
    case "$latest" in
      */tag/*) tag="${latest##*/tag/}" ;;
      *) fail "Sophia has no published release yet. Watch https://github.com/$repo/releases" ;;
    esac
  fi
  version="${tag#v}"
  case "$version" in
    '' | *[!0-9.]*) fail "'$tag' is not a Sophia version such as 1.0.0." ;;
  esac
  tag="v$version"

  format="${SOPHIA_FORMAT:-}"
  if [ -z "$format" ]; then
    if has apt-get && has dpkg; then
      format=deb
    elif has dnf || has yum || has zypper; then
      format=rpm
    else
      format=appimage
    fi
  fi
  case "$format" in
    deb | rpm) extension="$format" ;;
    appimage | AppImage) format=appimage extension=AppImage ;;
    *) fail "SOPHIA_FORMAT must be deb, rpm or appimage." ;;
  esac
  file="Sophia-$version-Linux-$arch.$extension"

  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  trap 'exit 1' INT TERM

  say "Downloading Sophia $version for Linux $arch ($extension)"
  curl -fL --progress-bar -o "$work/$file" "$base/download/$tag/$file" ||
    fail "could not download $file from release $tag."
  curl -fsSL -o "$work/SHA256SUMS" "$base/download/$tag/SHA256SUMS" ||
    fail "release $tag has no SHA256SUMS file, so the download cannot be verified."

  expected=$(awk -v name="$file" '$2 == name || $2 == "*" name { print $1; exit }' "$work/SHA256SUMS")
  [ -n "$expected" ] || fail "SHA256SUMS does not list $file. Nothing was installed."
  actual=$(sha256sum "$work/$file" | awk '{ print $1 }')
  [ "$expected" = "$actual" ] || fail "the download does not match its checksum. Nothing was installed."
  say "Checksum verified"

  # The package manager reads the file as another user.
  chmod 755 "$work"
  chmod 644 "$work/$file"
  case "$format" in
    deb)
      step as_root apt-get install -y "$work/$file"
      ;;
    rpm)
      if has dnf; then
        step as_root dnf install -y "$work/$file"
      elif has yum; then
        step as_root yum install -y "$work/$file"
      elif has zypper; then
        step as_root zypper --non-interactive install --allow-unsigned-rpm "$work/$file"
      else
        fail "no dnf, yum or zypper found to install an RPM. Try SOPHIA_FORMAT=appimage."
      fi
      ;;
    appimage)
      target="${SOPHIA_INSTALL_DIR:-$HOME/.local/bin}"
      step install_appimage "$work/$file" "$target"
      ;;
  esac

  if [ -n "${SOPHIA_DRY_RUN:-}" ]; then
    say "Dry run finished. Nothing was installed."
  else
    say "Sophia $version is installed. Open it from your applications menu."
  fi
}

say() { printf '%s\n' "$*"; }
fail() {
  printf 'Sophia installer: %s\n' "$*" >&2
  exit 1
}
has() { command -v "$1" >/dev/null 2>&1; }
need() { has "$1" || fail "$1 is required. Install it and run this again."; }

step() {
  if [ -n "${SOPHIA_DRY_RUN:-}" ]; then
    shift
    say "Would run: $*"
  else
    "$@"
  fi
}

as_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  else
    need sudo
    sudo "$@"
  fi
}

# A portable copy for the current user, with a menu entry. Some systems need FUSE to run it.
install_appimage() {
  mkdir -p "$2"
  cp "$1" "$2/Sophia.AppImage"
  chmod 755 "$2/Sophia.AppImage"
  entries="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$entries"
  cat >"$entries/sophia.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Sophia
Comment=Read PDFs, highlight passages and keep private notes
Exec="$2/Sophia.AppImage"
Terminal=false
Categories=Education;Office;Viewer;
ENTRY
  say "Saved $2/Sophia.AppImage"
}

main "$@"
