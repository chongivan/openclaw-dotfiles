#!/bin/bash
set -euo pipefail

# OpenClaw Dotfiles Installer
# Usage: ./install.sh
# Run on a fresh machine after: npm install -g openclaw && openclaw onboard

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OC_DIR="$HOME/.openclaw"
OC_WORKSPACE="$OC_DIR/workspace"
BACKUP_DIR="$HOME/.openclaw-backup-$(date +%Y%m%d-%H%M%S)"

echo "🦞 OpenClaw Dotfiles Installer"
echo "================================"
echo ""

# --- Pre-flight checks ---
if ! command -v openclaw &>/dev/null; then
  echo "❌ openclaw not found. Install it first:"
  echo "   npm install -g openclaw && openclaw onboard"
  exit 1
fi

echo "✅ OpenClaw found: $(openclaw --version 2>/dev/null || echo 'unknown')"

# --- Backup existing config if present ---
if [ -f "$OC_DIR/openclaw.json" ]; then
  echo ""
  echo "⚠️  Existing config found. Backing up to: $BACKUP_DIR"
  mkdir -p "$BACKUP_DIR"
  cp "$OC_DIR/openclaw.json" "$BACKUP_DIR/openclaw.json.bak"
  [ -f "$OC_DIR/.env" ] && cp "$OC_DIR/.env" "$BACKUP_DIR/.env.bak"
  [ -d "$OC_WORKSPACE" ] && cp -r "$OC_WORKSPACE" "$BACKUP_DIR/workspace-bak"
fi

# --- Install config template ---
echo ""
echo "📋 Installing openclaw.json config template..."
cp "$SCRIPT_DIR/config/openclaw.json" "$OC_DIR/openclaw.json"

# --- Check for .env ---
if [ ! -f "$OC_DIR/.env" ]; then
  echo ""
  echo "⚠️  No .env found at $OC_DIR/.env"
  echo "   Copying example — you MUST edit this with your real secrets!"
  cp "$SCRIPT_DIR/config/env.example" "$OC_DIR/.env"
  chmod 600 "$OC_DIR/.env"
  echo "   → Edit: nano $OC_DIR/.env"
else
  echo "✅ .env already exists at $OC_DIR/.env (keeping it)"
fi

# --- Install workspace files ---
echo ""
echo "📁 Installing workspace files..."
mkdir -p "$OC_WORKSPACE"

for f in AGENTS.md SOUL.md USER.md IDENTITY.md TOOLS.md HEARTBEAT.md BOOTSTRAP.md; do
  if [ -f "$SCRIPT_DIR/workspace/$f" ]; then
    cp "$SCRIPT_DIR/workspace/$f" "$OC_WORKSPACE/$f"
    echo "   ✅ $f"
  fi
done

# --- Install SearXNG plugin ---
if [ -d "$SCRIPT_DIR/plugins/searxng" ] && [ -n "$(ls -A "$SCRIPT_DIR/plugins/searxng" 2>/dev/null)" ]; then
  echo ""
  echo "🔌 Installing SearXNG plugin..."
  mkdir -p "$OC_DIR/plugins/searxng"
  cp -r "$SCRIPT_DIR/plugins/searxng/"* "$OC_DIR/plugins/searxng/"
  echo "   ✅ SearXNG plugin installed"
fi

# --- Run doctor ---
echo ""
echo "🩺 Running openclaw doctor..."
openclaw doctor --fix 2>/dev/null || echo "   ⚠️ Doctor had warnings (may be fine)"

# --- Done ---
echo ""
echo "================================"
echo "✅ Done! Next steps:"
echo ""
echo "1. Edit secrets:     nano $OC_DIR/.env"
echo "2. Restart gateway:  openclaw gateway restart"
echo "3. Test:             Send a message on Telegram → should see 👀"
echo ""
