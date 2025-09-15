from __future__ import annotations

import json
import os
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import CFG
from .eagle_api import EagleAPI
import anyio
from mcp.server import InitializationOptions
from mcp.types import (
    ServerCapabilities,
    ToolsCapability,
    InitializeRequest,
    InitializeResult,
    Implementation,
    DEFAULT_NEGOTIATED_VERSION,
)
import logging

# MCP server imports (support older mcp versions without JsonContent)
try:
    from mcp.server import Server
    from mcp.server.stdio import stdio_server
    from mcp.types import Tool, TextContent, CallToolResult
except Exception as e:
    raise RuntimeError("mcp package is required to run eagle-mcp server") from e


server = Server("eagle-mcp")
api = EagleAPI()


def _now_iso() -> str:
    return datetime.utcnow().isoformat() + "Z"


def _bool_arg(obj: Dict[str, Any], key: str, default: bool = False) -> bool:
    v = obj.get(key, default)
    if isinstance(v, bool):
        return v
    if isinstance(v, str):
        return v.lower() in ("1", "true", "yes", "y", "on")
    return bool(v)


@server.list_tools()
def list_tools() -> List[Tool]:
    return [
        Tool(name="eagle.list_folders", description="List Eagle folders (regular and smart)", inputSchema={"type": "object", "properties": {}}),
        Tool(name="eagle.list_items", description="List Eagle items with filters", inputSchema={
            "type": "object",
            "properties": {
                "folders": {"type": "array", "items": {"type": "string"}},
                "folder_ids": {"type": "array", "items": {"type": "string"}},
                "ext": {"type": "array", "items": {"type": "string"}},
                "include_deleted": {"type": "boolean"},
                "modified_since": {"type": "string", "description": "ISO8601 timestamp (best-effort filter)"},
                "limit": {"type": "integer"},
                "offset": {"type": "integer"},
            },
        }),
        Tool(name="eagle.get_file_path", description="Resolve local absolute file path for an item (by eagle_id)", inputSchema={
            "type": "object",
            "properties": {"eagle_id": {"type": "string"}},
            "required": ["eagle_id"]
        }),
        Tool(name="eagle.get_thumbnail_path", description="Get local thumbnail path for an Eagle item", inputSchema={
            "type": "object",
            "properties": {"eagle_id": {"type": "string"}},
            "required": ["eagle_id"]
        }),
        Tool(name="eagle.get_stats", description="Basic stats about local Eagle library", inputSchema={"type": "object", "properties": {}}),
    ]


@server.call_tool()
def call_tool(name: str, arguments: Dict[str, Any] | None = None) -> CallToolResult:
    args = arguments or {}

    if name == "eagle.list_folders":
        folders = api.list_folders()
        return CallToolResult(content=[TextContent(type="text", text=json.dumps(folders))])

    if name == "eagle.list_items":
        folders = args.get("folders") or []
        folder_ids = args.get("folder_ids") or []
        exts = args.get("ext") or []
        include_deleted = _bool_arg(args, "include_deleted", False)
        modified_since = args.get("modified_since")
        limit = int(args.get("limit", 1000))
        offset = int(args.get("offset", 0))

        items = api.list_items(folders=folders, folder_ids=folder_ids, ext=exts, limit=limit, offset=offset)

        # Filter client-side where needed
        out: List[Dict[str, Any]] = []
        for it in items:
            if not include_deleted and it.get("isDeleted"):
                continue
            if modified_since:
                # Best effort: check create/modify time fields if present
                ok = True
                try:
                    ts = datetime.fromisoformat(modified_since.replace("Z", "+00:00")).timestamp()
                    # Use the max of created/modified-like fields we find
                    candidates = []
                    for k in ("modifyTime", "modificationTime", "modifiedAt", "updatedAt", "createTime", "createdAt"):
                        v = it.get(k)
                        if isinstance(v, (int, float)):
                            candidates.append(float(v) / (1000.0 if v > 1e12 else 1.0))
                    if candidates and max(candidates) < ts:
                        ok = False
                except Exception:
                    pass
                if not ok:
                    continue
            # Map to stable shape with pass-through raw
            mapped = {
                "eagle_id": it.get("id"),
                "title": it.get("name"),
                "tags": it.get("tags") or [],
                "folders": it.get("folders") or [],
                "ext": (it.get("ext") or "").lower(),
                "width": it.get("width"),
                "height": it.get("height"),
                "is_deleted": bool(it.get("isDeleted", False)),
                "raw": it,
            }
            out.append(mapped)
        return CallToolResult(content=[TextContent(type="text", text=json.dumps(out))])

    if name == "eagle.get_thumbnail_path":
        eid = args.get("eagle_id")
        path = api.get_thumbnail_path(eid)
        return CallToolResult(content=[TextContent(type="text", text=path or "")])

    if name == "eagle.get_file_path":
        eid = args.get("eagle_id")
        resolved: Optional[str] = None
        info = api.get_item_info(eid)
        if info:
            for key in ("path", "filePath", "file", "url"):
                v = info.get(key)
                if isinstance(v, str) and v:
                    if v.startswith("file://"):
                        v = v[7:]
                    resolved = v
                    break
        if not resolved:
            thumb = api.get_thumbnail_path(eid)
            if thumb:
                base = thumb.replace("_thumbnail", "")
                candidate_exts = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"]
                p = Path(base)
                # Use base if it already looks like a full image and exists
                if Path(str(p)).exists() and any(str(p).lower().endswith(ext) for ext in candidate_exts):
                    resolved = str(p)
                else:
                    for ext in candidate_exts:
                        cand = str(p.with_suffix(ext))
                        if Path(cand).exists():
                            resolved = cand
                            break
                if not resolved and Path(thumb).exists():
                    resolved = thumb
        return CallToolResult(content=[TextContent(type="text", text=resolved or "")])

    if name == "eagle.get_stats":
        # Minimal stats without scanning entire library
        try:
            # Try one small request to check reachability
            sample = api.list_items(limit=1, offset=0)
            reachable = True
        except Exception:
            sample = []
            reachable = False
        info = {
            "provider": "eagle-api",
            "reachable": reachable,
            "sample_item_present": bool(sample),
            "base_url": CFG.eagle_base_url,
            "timestamp": _now_iso(),
        }
        return CallToolResult(content=[TextContent(type="text", text=json.dumps(info))])

    return CallToolResult(content=[TextContent(type="text", text=f"Unknown tool: {name}")])


@server.initialize()
def initialize(params: InitializeRequest) -> InitializeResult:
    caps = ServerCapabilities(tools=ToolsCapability(listChanged=False))
    info = Implementation(name="eagle-mcp", version="0.1.0")
    return InitializeResult(
        protocolVersion=DEFAULT_NEGOTIATED_VERSION,
        capabilities=caps,
        serverInfo=info,
        instructions=None,
    )

async def _amain() -> None:
    logging.basicConfig(level=logging.INFO)
    log = logging.getLogger("eagle-mcp")
    async with stdio_server() as (read_stream, write_stream):
        caps = ServerCapabilities(tools=ToolsCapability(listChanged=False))
        init = InitializationOptions(
            server_name="eagle-mcp",
            server_version="0.1.0",
            capabilities=caps,
            instructions=None,
        )
        log.info("Server starting with capabilities: %s", caps)
        await server.run(read_stream, write_stream, init, True)


if __name__ == "__main__":
    anyio.run(_amain)
