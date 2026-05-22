#!/usr/bin/env python3
"""
Index Eagle assets for reverse image search.

Reads `eagle_assets` from Supabase, embeds local image paths with Vertex AI's
multimodal embedding model, and upserts rows into `eagle_asset_embeddings`.
Run this on a machine that can access the paths stored by the Eagle sync.
"""

import argparse
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


def load_env():
    try:
        from dotenv import load_dotenv
        load_dotenv(REPO_ROOT / ".env")
    except Exception:
        pass


def config():
    load_env()
    return {
        "supabase_url": (os.environ.get("SUPABASE_URL") or "").rstrip("/"),
        "supabase_key": os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_KEY") or "",
        "vertex_project": os.environ.get("VERTEX_PROJECT") or os.environ.get("GOOGLE_VERTEX_PROJECT") or "",
        "vertex_location": os.environ.get("VERTEX_LOCATION", "us-central1"),
        "vertex_model": os.environ.get("VERTEX_IMAGE_EMBED_MODEL", "multimodalembedding"),
    }


def supabase_request(path, *, method="GET", body=None):
    cfg = config()
    if not cfg["supabase_url"] or not cfg["supabase_key"]:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.")

    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        f"{cfg['supabase_url']}/rest/v1/{path}",
        method=method,
        data=data,
        headers={
            "apikey": cfg["supabase_key"],
            "Authorization": f"Bearer {cfg['supabase_key']}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    with urllib.request.urlopen(req) as response:
        text = response.read().decode("utf-8")
        return json.loads(text) if text else None


def fetch_assets(limit, offset):
    params = urllib.parse.urlencode({
        "select": "eagle_id,name,file_path,thumbnail_path",
        "limit": str(limit),
        "offset": str(offset),
        "order": "synced_at.desc",
    })
    return supabase_request(f"eagle_assets?{params}") or []


def resolve_asset_path(asset):
    for key in ("file_path", "thumbnail_path"):
        raw = asset.get(key)
        if not raw:
            continue
        path = Path(str(raw).replace("file://", ""))
        if path.exists() and path.is_file():
            return path
    return None


def embed_image(path):
    cfg = config()
    if not cfg["vertex_project"]:
        raise SystemExit("VERTEX_PROJECT or GOOGLE_VERTEX_PROJECT is required for image embeddings.")

    import vertexai
    try:
        from vertexai.vision_models import Image as VertexImage
        from vertexai.vision_models import MultiModalEmbeddingModel
    except ImportError:
        from vertexai.preview.vision_models import Image as VertexImage
        from vertexai.preview.vision_models import MultiModalEmbeddingModel

    vertexai.init(project=cfg["vertex_project"], location=cfg["vertex_location"])
    model = MultiModalEmbeddingModel.from_pretrained(cfg["vertex_model"])
    image = VertexImage.load_from_file(str(path))
    embeddings = model.get_embeddings(image=image)
    vector = getattr(embeddings, "image_embedding", None)
    if vector is None:
        raise RuntimeError(f"No image embedding returned for {path}")
    return vector.tolist() if hasattr(vector, "tolist") else list(vector)


def upsert_embedding(asset, embedding, model):
    vector = "[" + ",".join(f"{float(value):.9g}" for value in embedding) + "]"
    supabase_request(
        "eagle_asset_embeddings?on_conflict=eagle_id,embedding_model,embedding_type",
        method="POST",
        body=[{
            "eagle_id": asset["eagle_id"],
            "embedding_model": model,
            "embedding_type": "image",
            "embedding": vector,
            "source": "eagle-kit",
        }],
    )


def main():
    parser = argparse.ArgumentParser(description="Index Eagle image embeddings for reverse image search.")
    parser.add_argument("--limit", type=int, default=100, help="Max assets to inspect")
    parser.add_argument("--page-size", type=int, default=50, help="Supabase page size")
    parser.add_argument("--dry-run", action="store_true", help="Resolve image paths without embedding/upserting")
    args = parser.parse_args()

    cfg = config()
    indexed = 0
    skipped = 0
    offset = 0

    while indexed + skipped < args.limit:
        page_limit = min(args.page_size, args.limit - indexed - skipped)
        assets = fetch_assets(page_limit, offset)
        if not assets:
            break
        for asset in assets:
            path = resolve_asset_path(asset)
            if not path:
                skipped += 1
                print(json.dumps({"skipped": asset.get("eagle_id"), "reason": "missing_local_path"}))
                continue
            if args.dry_run:
                indexed += 1
                print(json.dumps({"ready": asset.get("eagle_id"), "path": str(path)}))
                continue
            try:
                embedding = embed_image(path)
                upsert_embedding(asset, embedding, cfg["vertex_model"])
                indexed += 1
                print(json.dumps({"indexed": asset.get("eagle_id"), "path": str(path)}))
            except Exception as exc:
                skipped += 1
                print(json.dumps({"skipped": asset.get("eagle_id"), "error": str(exc)}), file=sys.stderr)
        offset += len(assets)

    print(json.dumps({"done": True, "indexed": indexed, "skipped": skipped}))


if __name__ == "__main__":
    main()
