# MCP Client Bug Report

## Issue Summary
Clients that write/read newline-delimited JSON hang on multi-request flows. The MCP server is healthy; the issue is a transport/framing mismatch and response handling on the client side.

## What's Working ✅

- Server starts and initializes; returns valid MCP responses
- Direct function access via `list_tools`/`call_tool` works
- Single request-invocation via subprocess works
- Eagle HTTP API connectivity is stable (server-side)

## What's Breaking ❌

- Multi-request sequences using ad-hoc newline JSON framing hang after the first response
- Subsequent `tools/list` or `tools/call` await forever because the client read loop isn’t MCP-framing aware and doesn’t route responses by `id`

## Root Cause (Likely)

- Framing mismatch: MCP stdio uses header framing (Content-Length) per MCP/JSON-RPC. The example clients send and read newline JSON. This may work for one message but is not reliable for sequential requests.
- Response routing: Clients read a single line and assume it’s the entire JSON response, and don’t handle interleaved messages or headers. They also don’t consistently match `id`s.
- Mixed stdout content: Any non-protocol output on stdout can confuse line-based readers. MCP requires stdout to be reserved for the protocol; logging should go to stderr. Our server uses logging (default is stderr), so this is OK, but line-based clients still risk misreads.

## Evidence and Signals

- First `initialize` succeeds; follow-up calls hang waiting for a line that never arrives (because the server is speaking framed messages, not newline JSON)
- Swapping libraries and timeouts doesn’t help; switching to one-shot subprocess works (no multiplexing, no framing needed)

## Verified Workarounds

- Use direct server functions in-process: `from src.eagle_mcp.mcp_server import list_tools, call_tool`
- Use one-shot subprocess for a single request

## Recommended Fixes

- Use the official MCP Python client for stdio (best): it handles framing, IDs, and concurrency
- Or implement proper stdio framing and a simple response dispatcher

### Correct Stdio Framing (Content-Length) Example
See `mcp_stdio_client.py` added in this repo. It:
- Starts the server via `python -m eagle_mcp.mcp_server` (after install) or `python -m src.eagle_mcp.mcp_server` (from repo)
- Writes requests with `Content-Length: <n>\r\n\r\n<body>`
- Reads headers, parses `Content-Length`, reads exact body bytes
- Routes responses by `id` and supports multiple sequential calls

## Action Items

- Adopt `mcp_stdio_client.py` as the baseline for MCP interactions
- If integrating with external MCP clients (Claude Desktop, editors), keep server stdout protocol-only and log to stderr
- Optionally migrate custom clients to the official `mcp` client library APIs

## Current File Status

- `src/eagle_mcp/mcp_server.py` — OK
- `mcp_stdio_client.py` — New example with correct framing
- `working_simple_client.py` — OK as a direct-function workaround
- `client_example.py`, `simple_client.py` — Line-based readers; prone to hangs on multi-call flows

## Conclusion
The server is healthy. The observed hangs are due to client-side stdio framing and response handling. Switch to proper MCP stdio framing or the official client library to unblock multi-request flows.

Severity: Medium (workaround available)
Priority: Medium (required for MCP compatibility)
Impact: Limited to line-based custom clients

— Report updated: 2025-09-15
