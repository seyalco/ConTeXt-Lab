#!/usr/bin/env bash
# Add ConTeXt Lab to the desktop application list (freedesktop.org).
#
# Installs, per user and without touching anything system-wide:
#   ~/.local/bin/context-lab                       the executable
#   ~/.local/share/applications/context-lab.desktop
#   ~/.local/share/icons/hicolor/<size>/apps/context-lab.png (+ scalable svg)
#
# Usage:
#   scripts/install-desktop-entry.sh            install or update
#   scripts/install-desktop-entry.sh --uninstall  remove what this script added
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_HOME="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APP_DIR="$DATA_HOME/applications"
ICON_ROOT="$DATA_HOME/icons/hicolor"
DESKTOP="$APP_DIR/context-lab.desktop"
SIZES=(16 32 48 64 128 256)

uninstall() {
  rm -f "$DESKTOP"
  rm -f "$ICON_ROOT/scalable/apps/context-lab.svg"
  for size in "${SIZES[@]}"; do
    rm -f "$ICON_ROOT/${size}x${size}/apps/context-lab.png"
  done
  # Only the binary this script placed, never one installed elsewhere.
  if [[ -x "$BIN_HOME/context-lab" ]] && cmp -s "$BIN_HOME/context-lab" "$ROOT/bin/context-lab" 2>/dev/null; then
    rm -f "$BIN_HOME/context-lab"
  fi
  command -v update-desktop-database >/dev/null && update-desktop-database "$APP_DIR" 2>/dev/null || true
  command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -f -t "$ICON_ROOT" 2>/dev/null || true
  echo "Removed the ConTeXt Lab application entry."
}

if [[ "${1:-}" == "--uninstall" ]]; then
  uninstall
  exit 0
fi

# --- executable ------------------------------------------------------------
# Prefer a binary built from this checkout, then one already on PATH.
source_bin=""
if [[ -x "$ROOT/bin/context-lab" ]]; then
  source_bin="$ROOT/bin/context-lab"
elif command -v context-lab >/dev/null; then
  source_bin="$(command -v context-lab)"
else
  cat >&2 <<'MSG'
No ConTeXt Lab executable found. Build one first:

    make build

Then re-run this script.
MSG
  exit 1
fi

mkdir -p "$BIN_HOME"
if [[ "$source_bin" != "$BIN_HOME/context-lab" ]]; then
  cp "$source_bin" "$BIN_HOME/context-lab"
fi
chmod 0755 "$BIN_HOME/context-lab"

# --- icons ----------------------------------------------------------------
mkdir -p "$ICON_ROOT/scalable/apps"
cp "$ROOT/packaging/icons/context-lab.svg" "$ICON_ROOT/scalable/apps/context-lab.svg"
for size in "${SIZES[@]}"; do
  mkdir -p "$ICON_ROOT/${size}x${size}/apps"
  cp "$ROOT/packaging/icons/context-lab-${size}.png" \
     "$ICON_ROOT/${size}x${size}/apps/context-lab.png"
done

# --- desktop entry ---------------------------------------------------------
# An absolute Exec path keeps the entry working even when ~/.local/bin is not
# on the PATH of the session that launches it (for example from a display
# manager or a file manager). Only the command is rewritten, so the --open
# flag from the template survives and the interface appears when clicked.
mkdir -p "$APP_DIR"
sed "s|^Exec=context-lab|Exec=$BIN_HOME/context-lab|" \
  "$ROOT/packaging/context-lab.desktop" > "$DESKTOP"
chmod 0644 "$DESKTOP"

# A broken entry is worse than none, so validate before declaring success.
if command -v desktop-file-validate >/dev/null; then
  desktop-file-validate "$DESKTOP"
fi

command -v update-desktop-database >/dev/null && update-desktop-database "$APP_DIR" 2>/dev/null || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -f -t "$ICON_ROOT" 2>/dev/null || true

echo "ConTeXt Lab added to your applications:"
echo "  entry : $DESKTOP"
echo "  icon  : $ICON_ROOT/scalable/apps/context-lab.svg"
echo "  binary: $BIN_HOME/context-lab"
echo
echo "It will start the server on http://127.0.0.1:3321 and open it in your browser."
