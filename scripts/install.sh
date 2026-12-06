#!/bin/sh
set -eu

REPO="${FISH_LINE_REPO:-fishaudio/fish-line}"
VERSION="${FISH_LINE_VERSION:-latest}"
INSTALL_DIR="${FISH_LINE_INSTALL_DIR:-$HOME/.local/bin}"

os="$(uname -s)"
arch="$(uname -m)"

case "$os" in
  Linux)  os_part="unknown-linux-musl" ;;
  Darwin) os_part="apple-darwin" ;;
  *)
    echo "Unsupported OS: $os (download from https://github.com/$REPO/releases)" >&2
    exit 1
    ;;
esac

case "$arch" in
  x86_64|amd64)   arch_part="x86_64" ;;
  arm64|aarch64)  arch_part="aarch64" ;;
  *)
    echo "Unsupported architecture: $arch" >&2
    exit 1
    ;;
esac

target="${arch_part}-${os_part}"

if [ "$VERSION" = "latest" ]; then
  tag="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" \
    | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
  if [ -z "$tag" ]; then
    echo "Failed to resolve latest release tag for $REPO" >&2
    exit 1
  fi
else
  tag="$VERSION"
fi

archive="fish-line-${tag}-${target}.tar.gz"
base_url="https://github.com/$REPO/releases/download/$tag"

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

echo "Downloading $archive..."
curl -fsSL "$base_url/$archive" -o "$tmpdir/$archive"
curl -fsSL "$base_url/SHA256SUMS.txt" -o "$tmpdir/SHA256SUMS.txt"

expected="$(awk -v f="$archive" '$2 == f { print $1 }' "$tmpdir/SHA256SUMS.txt")"
if [ -z "$expected" ]; then
  echo "Checksum entry for $archive not found in SHA256SUMS.txt" >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  actual="$(sha256sum "$tmpdir/$archive" | awk '{ print $1 }')"
elif command -v shasum >/dev/null 2>&1; then
  actual="$(shasum -a 256 "$tmpdir/$archive" | awk '{ print $1 }')"
else
  echo "Neither sha256sum nor shasum found; cannot verify download" >&2
  exit 1
fi

if [ "$actual" != "$expected" ]; then
  echo "SHA256 mismatch for $archive (expected $expected, got $actual)" >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"
tar -xzf "$tmpdir/$archive" -C "$INSTALL_DIR" fish-line
chmod +x "$INSTALL_DIR/fish-line"

echo "Installed fish-line $tag to $INSTALL_DIR/fish-line"
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) echo "Add to your PATH: export PATH=\"$INSTALL_DIR:\$PATH\"" ;;
esac
