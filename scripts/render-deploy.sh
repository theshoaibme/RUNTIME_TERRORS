#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1. Running workspace typecheck & builds..."
bun install --frozen-lockfile || bun install
bun run typecheck
bun run build

echo "==> 2. Building Docker images (if Docker daemon is running)..."
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  docker build -f Dockerfile.core -t cha-bagan-core:latest .
  docker build -f Dockerfile.web -t cha-bagan-web:latest --build-arg VITE_API_BASE_URL="${VITE_API_BASE_URL:-/api}" .
else
  echo "WARNING: Docker daemon is not running; skipping local docker build."
fi

echo "==> 3. Triggering Render deploy..."
if [[ -n "${RENDER_DEPLOY_HOOK_URL:-}" ]]; then
  curl -fsSL -X POST "$RENDER_DEPLOY_HOOK_URL"
  echo ""
  echo "Render deploy hook triggered successfully."
  exit 0
fi

if command -v render >/dev/null 2>&1; then
  if render whoami >/dev/null 2>&1; then
    if [[ -n "${RENDER_SERVICE_ID:-}" ]]; then
      render deploys create "$RENDER_SERVICE_ID" --wait --confirm
    else
      echo "Render CLI is authenticated. Set RENDER_SERVICE_ID=<id> to deploy a specific service,"
      echo "or connect this repo via Render Dashboard -> New -> Blueprint (render.yaml)."
    fi
  else
    echo "ERROR: Render CLI token is missing or expired. Run 'render login' first,"
    echo "or set RENDER_DEPLOY_HOOK_URL=<your-hook-url> and re-run this script."
    exit 1
  fi
else
  echo "ERROR: Neither RENDER_DEPLOY_HOOK_URL nor 'render' CLI is available."
  exit 1
fi
