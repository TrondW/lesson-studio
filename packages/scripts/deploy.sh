#!/usr/bin/env bash
# Lesson Studio · Generalized Cloudflare Workers Static Assets Deploy Template
#
# Assembles a committed course site via `assemble.mjs --out` and uploads either
# an isolated Cloudflare preview version (default) or production deploy (`--prod`).
#
# Required environment variables:
#   CF_WORKER_NAME    Cloudflare Worker name (e.g. "my-course-site")
#   SITE_DOMAIN       Optional custom domain (e.g. "learn.example.org")
#
# Optional environment variables:
#   DEPLOY_STAGE_DIR  Staging directory (default: "./.deploy/cf-site")
#   SITES_CONFIG      Path to sites.config.json (default: "./sites.config.json")
#   WRANGLER          Path to wrangler binary (default: "npx wrangler")
#   COMPAT_DATE       Cloudflare Workers compatibility date (default: "2026-11-27")
#
# Usage:
#   CF_WORKER_NAME=my-course SITE_DOMAIN=learn.example.org bash packages/scripts/deploy.sh
#   CF_WORKER_NAME=my-course SITE_DOMAIN=learn.example.org bash packages/scripts/deploy.sh --prod
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="${PROJECT_ROOT:-$(pwd)}"
CF_WORKER_NAME="${CF_WORKER_NAME:?Set CF_WORKER_NAME to your Cloudflare Worker name}"
SITE_DOMAIN="${SITE_DOMAIN:-}"
STAGE_DIR="${DEPLOY_STAGE_DIR:-$PROJECT_ROOT/.deploy/cf-site}"
SITES_CONFIG="${SITES_CONFIG:-$PROJECT_ROOT/sites.config.json}"
COMPAT_DATE="${COMPAT_DATE:-2026-11-27}"
WRANGLER_CMD="${WRANGLER:-npx wrangler}"

mkdir -p "$STAGE_DIR"

ASSEMBLE_ARGS=(--out "$STAGE_DIR/website")
if [ -f "$SITES_CONFIG" ]; then
  ASSEMBLE_ARGS+=(--config "$SITES_CONFIG")
fi
node "$SCRIPT_DIR/assemble.mjs" "${ASSEMBLE_ARGS[@]}"

cat > "$STAGE_DIR/website/.assetsignore" <<'EOF'
.DS_Store
.git
.gitignore
*.map
EOF

cat > "$STAGE_DIR/website/_headers" <<'EOF'
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/assets/lessons/*
  ! Cache-Control
  Cache-Control: public, max-age=86400, must-revalidate
EOF

ROUTES_BLOCK=""
if [ -n "$SITE_DOMAIN" ]; then
  ROUTES_BLOCK=$(cat <<EOF
,
  "routes": [
    { "pattern": "${SITE_DOMAIN}", "custom_domain": true },
    { "pattern": "www.${SITE_DOMAIN}", "custom_domain": true }
  ]
EOF
)
fi

cat > "$STAGE_DIR/wrangler.jsonc" <<EOF
{
  "name": "${CF_WORKER_NAME}",
  "compatibility_date": "${COMPAT_DATE}",
  "preview_urls": true,
  "assets": {
    "directory": "./website",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  }${ROUTES_BLOCK}
}
EOF

cd "$STAGE_DIR"
if [ "${1:-}" = "--prod" ]; then
  $WRANGLER_CMD deploy
else
  $WRANGLER_CMD versions upload
fi
