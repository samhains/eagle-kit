#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT_DIR"

python3 - "$@" <<'PY'
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


SCHEMA_SQL = r"""
create table if not exists public.eagle_items (
  eagle_id text primary key,
  name text,
  ext text,
  size bigint,
  btime bigint,
  mtime bigint,
  modification_time bigint,
  width integer,
  height integer,
  url text,
  annotation text,
  tags text[] not null default '{}',
  folders text[] not null default '{}',
  is_deleted boolean not null default false,
  raw jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);

alter table public.eagle_items enable row level security;

create index if not exists eagle_items_ext_idx on public.eagle_items (ext);
create index if not exists eagle_items_is_deleted_idx on public.eagle_items (is_deleted);
create index if not exists eagle_items_folders_idx on public.eagle_items using gin (folders);
create index if not exists eagle_items_tags_idx on public.eagle_items using gin (tags);
create index if not exists eagle_items_raw_idx on public.eagle_items using gin (raw);
"""


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


def request_json(
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    body: Any = None,
    timeout: float = 30.0,
) -> Any:
    data = None
    req_headers = dict(headers or {})
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers.setdefault("content-type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            if not raw:
                return None
            return json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {url} failed with HTTP {exc.code}: {detail}") from exc


def env(name: str, required: bool = True) -> str | None:
    value = os.getenv(name)
    if required and not value:
        raise SystemExit(f"Missing {name}. Add it to .env first.")
    return value


def eagle_get(base_url: str, endpoint: str, params: dict[str, Any] | None = None) -> Any:
    query = dict(params or {})
    token = os.getenv("EAGLE_TOKEN")
    if token:
        query["token"] = token
    url = f"{base_url.rstrip('/')}/api{endpoint}"
    if query:
        url += "?" + urllib.parse.urlencode(query)
    return request_json(url, timeout=30.0)


def eagle_success(res: Any) -> bool:
    return isinstance(res, dict) and (res.get("status") == "success" or "appVersion" in res)


def scan_library_items(library_path: str | None, *, limit: int, offset: int) -> list[dict[str, Any]]:
    if not library_path:
        return []
    images_dir = Path(library_path).expanduser() / "images"
    if not images_dir.exists():
        raise RuntimeError(f"EAGLE_LIBRARY_PATH does not contain an images directory: {images_dir}")
    paths = sorted(images_dir.glob("*.info/metadata.json"))
    selected = paths[offset : offset + limit]
    items: list[dict[str, Any]] = []
    for path in selected:
        try:
            item = json.loads(path.read_text())
            if isinstance(item, dict):
                item.setdefault("id", path.parent.name.removesuffix(".info"))
                items.append(item)
        except Exception as exc:
            print(f"Skipping unreadable metadata file {path}: {exc}", file=sys.stderr)
    return items


def list_eagle_items(base_url: str, *, limit: int, offset: int) -> list[dict[str, Any]]:
    params = {"limit": limit, "offset": offset, "orderBy": "CREATEDATE"}
    endpoints = ["/item/list", "/item/listAll"]
    errors: list[str] = []
    for endpoint in endpoints:
        try:
            res = eagle_get(base_url, endpoint, params)
            if res.get("status") == "success" and isinstance(res.get("data"), list):
                return [item for item in res["data"] if isinstance(item, dict)]
            errors.append(f"{endpoint}: unexpected response")
        except Exception as exc:
            errors.append(f"{endpoint}: {exc}")
    raise RuntimeError("Could not list Eagle items. " + " | ".join(errors))


def list_items(base_url: str, *, limit: int, offset: int) -> list[dict[str, Any]]:
    try:
        items = list_eagle_items(base_url, limit=limit, offset=offset)
        if items:
            return items
    except Exception as exc:
        library_path = os.getenv("EAGLE_LIBRARY_PATH")
        if not library_path:
            raise
        if offset == 0:
            print(f"Eagle item API unavailable; falling back to metadata files: {exc}")
    return scan_library_items(os.getenv("EAGLE_LIBRARY_PATH"), limit=limit, offset=offset)


def supabase_headers(key: str) -> dict[str, str]:
    return {
        "apikey": key,
        "authorization": f"Bearer {key}",
    }


def supabase_url(path: str) -> str:
    base = env("SUPABASE_URL").rstrip("/")
    return f"{base}{path}"


def check_supabase_table(key: str) -> bool:
    url = supabase_url("/rest/v1/eagle_items?select=eagle_id&limit=1")
    try:
        request_json(url, headers=supabase_headers(key), timeout=15.0)
        return True
    except RuntimeError as exc:
        if "PGRST205" in str(exc) or "Could not find the table" in str(exc):
            return False
        raise


def normalize_item(item: dict[str, Any]) -> dict[str, Any]:
    def to_int(value: Any) -> int | None:
        if value is None or value == "":
            return None
        try:
            return int(float(value))
        except (TypeError, ValueError):
            return None

    return {
        "eagle_id": item.get("id"),
        "name": item.get("name"),
        "ext": (item.get("ext") or "").lower(),
        "size": to_int(item.get("size")),
        "btime": to_int(item.get("btime")),
        "mtime": to_int(item.get("mtime")),
        "modification_time": to_int(item.get("modificationTime")),
        "width": to_int(item.get("width")),
        "height": to_int(item.get("height")),
        "url": item.get("url"),
        "annotation": item.get("annotation"),
        "tags": item.get("tags") or [],
        "folders": item.get("folders") or [],
        "is_deleted": bool(item.get("isDeleted", False)),
        "raw": item,
        "synced_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


def upsert_items(items: list[dict[str, Any]], key: str) -> None:
    if not items:
        return
    rows = [normalize_item(item) for item in items if item.get("id")]
    if not rows:
        return
    url = supabase_url("/rest/v1/eagle_items?on_conflict=eagle_id")
    headers = supabase_headers(key)
    headers["prefer"] = "resolution=merge-duplicates"
    request_json(url, method="POST", headers=headers, body=rows, timeout=60.0)


def main() -> int:
    parser = argparse.ArgumentParser(description="Mirror local Eagle metadata into Supabase.")
    parser.add_argument("--check-only", action="store_true", help="Check Eagle and Supabase connectivity without syncing.")
    parser.add_argument("--schema", action="store_true", help="Print the SQL schema required by the sync.")
    parser.add_argument("--limit", type=int, default=1000, help="Maximum number of Eagle items to sync.")
    parser.add_argument("--page-size", type=int, default=200, help="Items fetched/upserted per page.")
    args = parser.parse_args()

    load_dotenv(Path(".env"))

    if args.schema:
        print(SCHEMA_SQL.strip())
        return 0

    base_url = env("EAGLE_BASE_URL") or "http://localhost:41595"
    key = env("SUPABASE_SERVICE_ROLE_KEY")

    info = eagle_get(base_url, "/application/info")
    if not eagle_success(info):
        raise SystemExit("Eagle API did not return a success response.")
    sample = list_items(base_url, limit=1, offset=0)
    table_ready = check_supabase_table(key)

    print(f"Eagle API reachable at {base_url}")
    print(f"Eagle sample items: {len(sample)}")
    print(f"Supabase eagle_items table: {'ready' if table_ready else 'missing'}")

    if args.check_only:
        if not table_ready:
            print("Run --schema and paste the SQL into Supabase before syncing.")
            return 2
        return 0

    if not table_ready:
        raise SystemExit("Supabase table is missing. Run --schema and apply it before syncing.")

    page_size = max(1, min(args.page_size, 20000))
    remaining = max(0, args.limit)
    offset = 0
    synced = 0
    while remaining > 0:
        batch_limit = min(page_size, remaining)
        items = list_items(base_url, limit=batch_limit, offset=offset)
        if not items:
            break
        upsert_items(items, key)
        synced += len(items)
        remaining -= len(items)
        offset += len(items)
        print(f"Synced {synced} items...")
        if len(items) < batch_limit:
            break

    print(f"Done. Synced {synced} Eagle metadata rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
