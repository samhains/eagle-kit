#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

AUDIT_LIMIT="${EAGLE_AUDIT_LIMIT:-1000000}"
PAGE_SIZE="${EAGLE_AUDIT_PAGE_SIZE:-500}"
ENRICH_LIMIT="${EAGLE_ENRICH_LIMIT:-0}"
CONCURRENCY="${EAGLE_ENRICH_CONCURRENCY:-6}"
APPLY=0

usage() {
  cat <<'EOF'
Run the first-pass Eagle metadata workflow.

This is conservative by default:
  1. Publish the taxonomy to Supabase.
  2. Audit existing synced metadata.
  3. Optionally run a Gemini metadata proposal batch.

Usage:
  scripts/first-pass-metadata.sh [options]

Options:
  --audit-limit N       Max Supabase assets to audit. Default: 1000000
  --page-size N         Supabase page size. Default: 500
  --enrich-limit N      Run Gemini proposal batch for N Eagle items. Default: 0
  --concurrency N       Parallel Gemini requests. Default: 6
  --apply               Allow high-confidence writes back to Eagle during enrich
  -h, --help            Show this help

Examples:
  scripts/first-pass-metadata.sh
  scripts/first-pass-metadata.sh --enrich-limit 250 --concurrency 6
  scripts/first-pass-metadata.sh --enrich-limit 250 --apply
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --audit-limit)
      AUDIT_LIMIT="$2"
      shift 2
      ;;
    --page-size)
      PAGE_SIZE="$2"
      shift 2
      ;;
    --enrich-limit)
      ENRICH_LIMIT="$2"
      shift 2
      ;;
    --concurrency)
      CONCURRENCY="$2"
      shift 2
      ;;
    --apply)
      APPLY=1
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

if [[ ! -f ".env" ]]; then
  cp .env.example .env
  echo "Created .env from .env.example."
  echo "Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and OPENROUTER_API_KEY before enrichment." >&2
  exit 1
fi

set -a
source .env
set +a

if [[ -z "${SUPABASE_URL:-}" || -z "${SUPABASE_SERVICE_ROLE_KEY:-${SUPABASE_KEY:-}}" ]]; then
  echo "Missing SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env." >&2
  exit 1
fi

echo "Publishing taxonomy..."
node bin/eagle-kit.js taxonomy --supabase

echo
echo "Auditing synced Eagle metadata..."
node bin/eagle-kit.js audit --limit "$AUDIT_LIMIT" --page-size "$PAGE_SIZE" --supabase

if [[ "$ENRICH_LIMIT" -gt 0 ]]; then
  if [[ -z "${OPENROUTER_API_KEY:-}" ]]; then
    echo "OPENROUTER_API_KEY is required for enrichment." >&2
    exit 1
  fi

  echo
  echo "Checking local Eagle before enrichment..."
  node bin/eagle-kit.js check

  ARGS=(enrich --all --limit "$ENRICH_LIMIT" --concurrency "$CONCURRENCY" --supabase --min-confidence 0.85)
  if [[ "$APPLY" == "1" ]]; then
    ARGS+=(--apply)
  fi

  echo
  echo "Running Gemini metadata proposal batch..."
  node bin/eagle-kit.js "${ARGS[@]}"

  echo
  echo "Re-auditing after enrichment proposals..."
  node bin/eagle-kit.js audit --limit "$AUDIT_LIMIT" --page-size "$PAGE_SIZE" --supabase
fi
