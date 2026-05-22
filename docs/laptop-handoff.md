# Laptop Handoff

Use this when moving the workflow to the MacBook Air with the up-to-date Eagle library.

## Setup

```sh
git clone git@github.com:samhains/eagle-kit.git
cd eagle-kit
cp .env.example .env
```

Fill in:

```sh
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=google/gemini-3.5-flash
```

Optional for reverse image search embeddings:

```sh
VERTEX_PROJECT=
VERTEX_LOCATION=us-central1
VERTEX_IMAGE_EMBED_MODEL=multimodalembedding
```

## First Run

Open Eagle, then:

```sh
scripts/sync-local-eagle.sh --check-only
scripts/sync-local-eagle.sh --schema
```

Paste the schema output into the Supabase SQL editor and run it.

Then:

```sh
scripts/sync-local-eagle.sh --limit 1000000 --page-size 200
scripts/first-pass-metadata.sh
```

## First AI Batch

```sh
scripts/first-pass-metadata.sh --enrich-limit 250 --concurrency 6
```

Review audit output and Supabase proposals before increasing the limit or using `--apply`.

## Reverse Image Search

After sync and schema:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r tools/requirements-embeddings.txt
python tools/embed-eagle-assets.py --limit 100 --dry-run
python tools/embed-eagle-assets.py --limit 1000
```

Then use the ai-sandbox compatibility SQL/RPC for the existing similar-image interface.
