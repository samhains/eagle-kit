# eagle-mcp

A supabase-free MCP server for interfacing with your local Eagle library.

- Talks only to the local Eagle app via HTTP (default: http://localhost:41595) and the filesystem.
- Exposes MCP tools to enumerate items and resolve file paths for syncing.
- No database code; your main project handles syncing to Supabase.

## Tools

- `eagle.list_folders` — List regular and smart folders.
- `eagle.list_items` — List items with filters (folders, ext, modified_since, include_deleted, limit, offset).
- `eagle.get_file_path` — Resolve local absolute file path from `eagle_id` or `storage_path`.
- `eagle.get_thumbnail_path` — Resolve local thumbnail path for an item.
- `eagle.get_stats` — Basic stats about the library (counts, provider info).

## Environment

- `EAGLE_BASE_URL` — Default `http://localhost:41595`.
- `EAGLE_TOKEN` — Optional token if your Eagle API requires it.
- `EAGLE_LIBRARY_PATH` — Default macOS path: `~/Library/Application Support/Eagle/Eagle.app`.

Copy `.env.example` to `.env` and adjust if needed.

## Usage (MCP stdio)

Run the server via Python:

```bash
python -m eagle_mcp.mcp_server
```

Integrate with your MCP client (e.g., via `.mcp.json`) as a stdio server command.

## Notes

- `list_items` maps folder names when possible by querying folders and resolving provided names to IDs.
- `modified_since` filtering is applied client-side if Eagle items do not expose a clear modified timestamp.
- `get_file_path` tries info/thumbnail endpoints and falls back to composing a path from `EAGLE_LIBRARY_PATH` + `storage_path` if provided.
