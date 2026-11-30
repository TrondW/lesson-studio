#!/usr/bin/env bash
# Lesson Studio · Dedicated Heavy Media CDN Deploy Template (Cloudflare Workers Static Assets)
#
# Publishes heavy lesson media (audio voiceovers, archival plates, thumbnails, 360° clips)
# from an assembled site folder to a dedicated Cloudflare Worker so app deploys remain fast.
#
# Required environment variables:
#   CF_CDN_WORKER_NAME  Cloudflare Worker name for media CDN (e.g. "my-course-assets")
#
# Optional environment variables:
#   ASSETS_SUBDIR       Relative asset path inside assembled site (default: "assets/lessons")
#   CDN_STAGE_DIR       Staging directory (default: "./.deploy/cf-cdn")
#   WRANGLER            Path to wrangler binary (default: "npx wrangler")
#   COMPAT_DATE         Cloudflare Workers compatibility date (default: "2026-11-27")
#
# Usage:
#   CF_CDN_WORKER_NAME=my-course-assets bash packages/scripts/deploy_cdn.sh <assembled-site-dir>
set -euo pipefail

SITE="${1:?Pass an assembled site directory (from assemble.mjs --out <dir>)}"
CF_CDN_WORKER_NAME="${CF_CDN_WORKER_NAME:?Set CF_CDN_WORKER_NAME to your CDN Cloudflare Worker name}"
ASSETS_SUBDIR="${ASSETS_SUBDIR:-assets/lessons}"
STAGE_DIR="${CDN_STAGE_DIR:-$(pwd)/.deploy/cf-cdn}"
COMPAT_DATE="${COMPAT_DATE:-2026-11-27}"
WRANGLER_CMD="${WRANGLER:-npx wrangler}"

SRC_ASSETS="$SITE/$ASSETS_SUBDIR"
if [ ! -d "$SRC_ASSETS" ]; then
  echo "Error: $SRC_ASSETS not found — refusing to publish an empty media CDN." >&2
  exit 1
fi

rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR/public/$(dirname "$ASSETS_SUBDIR")"
cp -R "$SRC_ASSETS" "$STAGE_DIR/public/$ASSETS_SUBDIR"

cat > "$STAGE_DIR/public/_headers" <<EOF
/${ASSETS_SUBDIR}/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=86400, must-revalidate
EOF

cat > "$STAGE_DIR/wrangler.jsonc" <<EOF
{
  "name": "${CF_CDN_WORKER_NAME}",
  "compatibility_date": "${COMPAT_DATE}",
  "assets": { "directory": "./public" }
}
EOF

cd "$STAGE_DIR"
$WRANGLER_CMD deploy
