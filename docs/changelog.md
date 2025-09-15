Changelog
=========

All notable changes to this project will be documented here. The format follows Keep a Changelog, and we aim to follow Semantic Versioning.

Unreleased
----------
- TBD

0.1.0 - 2025-09-15
------------------
- Introduce `eagle_kit` core library (reusable Eagle HTTP API client):
  - `EagleClient` with folders, items, item info, thumbnails, and stats
  - Typed models: `EagleFolder`, `EagleItem`, `EagleStats`
  - Env-based config via `EAGLE_BASE_URL` and `EAGLE_TOKEN`
- Refactor MCP server to use the core library (`eagle_mcp.mcp_server` depends on `eagle_kit`)
- Add `mcp_stdio_client.py` example implementing correct MCP stdio framing (Content-Length)
- Add `pyproject.toml` for packaging with optional extras: `[mcp]`, `[env]`
- Update README to emphasize modular usage and optional MCP adapter
- Update MCP client bug report with root-cause (framing mismatch) and guidance
