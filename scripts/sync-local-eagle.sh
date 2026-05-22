#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

LIMIT="${EAGLE_SYNC_LIMIT:-1000000}"
PAGE_SIZE="${EAGLE_SYNC_PAGE_SIZE:-200}"
WITH_THUMBNAILS=0
PRINT_SCHEMA=0
CHECK_ONLY=0

usage() {
  cat <<'EOF'
Sync the Eagle library on this Mac into Supabase.

Run this on the machine where Eagle is open.

Usage:
  scripts/sync-local-eagle.sh [options]

Options:
  --limit N            Max Eagle items to sync. Default: 1000000
  --page-size N        Items per page. Default: 200
  --with-thumbnails    Ask Eagle for thumbnail paths during sync
  --schema             Print the Supabase schema and exit
  --check-only         Check local requirements without syncing
  -h, --help           Show this help

Required .env values:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Before first sync:
  1. Open Eagle on this Mac.
  2. Make sure the Eagle API is available at http://localhost:41595.
  3. Run the SQL in supabase/schema.sql in your Supabase SQL editor.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --limit)
      LIMIT="$2"
      shift 2
      ;;
    --page-size)
      PAGE_SIZE="$2"
      shift 2
      ;;
    --with-thumbnails)
      WITH_THUMBNAILS=1
      shift
      ;;
    --schema)
      PRINT_SCHEMA=1
      shift
      ;;
    --check-only)
      CHECK_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "$PRINT_SCHEMA" == "1" ]]; then
  node bin/eagle-kit.js schema --print
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ is required. Install it on this Mac first." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "Node.js 20+ is required. Current version: $(node -v)" >&2
  exit 1
fi

if [[ ! -f ".env" ]]; then
  cp .env.example .env
  echo "Created .env from .env.example."
  echo "Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then run this again." >&2
  exit 1
fi

set -a
source .env
set +a

if [[ -z "${SUPABASE_URL:-}" || -z "${SUPABASE_SERVICE_ROLE_KEY:-${SUPABASE_KEY:-}}" ]]; then
  echo "Missing SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env." >&2
  exit 1
fi

echo "Checking local Eagle API..."
node bin/eagle-kit.js check

if [[ "$CHECK_ONLY" == "1" ]]; then
  echo "Check complete. No sync was run."
  exit 0
fi

echo
echo "About to sync this Mac's Eagle library to Supabase."
echo "Limit: $LIMIT"
echo "Page size: $PAGE_SIZE"
if [[ "$WITH_THUMBNAILS" == "1" ]]; then
  echo "Thumbnail paths: enabled"
else
  echo "Thumbnail paths: disabled"
fi
echo
echo "If this is your first run, make sure supabase/schema.sql has already been applied."
echo

ARGS=(sync --limit "$LIMIT" --page-size "$PAGE_SIZE")
if [[ "$WITH_THUMBNAILS" == "1" ]]; then
  ARGS+=(--with-thumbnails)
fi

node bin/eagle-kit.js "${ARGS[@]}"
