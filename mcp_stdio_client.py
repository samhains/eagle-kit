#!/usr/bin/env python3
"""
Reference MCP stdio client with proper Content-Length framing and response routing.

Usage:
    python mcp_stdio_client.py
"""

import asyncio
import json
import sys
from typing import Any, Dict, Optional


class FramedMCPClient:
    def __init__(self):
        self.proc: Optional[asyncio.subprocess.Process] = None
        self.next_id = 1

    async def start(self):
        self.proc = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "src.eagle_mcp.mcp_server",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

    async def stop(self):
        if self.proc:
            self.proc.terminate()
            await self.proc.wait()

    async def _write_message(self, message: Dict[str, Any]):
        assert self.proc and self.proc.stdin is not None
        body = json.dumps(message, separators=(",", ":")).encode("utf-8")
        header = f"Content-Length: {len(body)}\r\n\r\n".encode("ascii")
        self.proc.stdin.write(header + body)
        await self.proc.stdin.drain()

    async def _read_message(self, timeout: float = 15.0) -> Dict[str, Any]:
        assert self.proc and self.proc.stdout is not None

        async def read_headers() -> Dict[str, str]:
            headers: Dict[str, str] = {}
            while True:
                line = await self.proc.stdout.readline()
                if not line:
                    raise RuntimeError("Server closed stdout while reading headers")
                # Normalize line endings
                s = line.decode("utf-8", errors="replace").strip("\r\n")
                if s == "":
                    break
                if ":" in s:
                    k, v = s.split(":", 1)
                    headers[k.strip().lower()] = v.strip()
                else:
                    # Fallback: some implementations may send raw JSON lines
                    if s.startswith("{") and s.endswith("}"):
                        return {"_raw_json": s}
            return headers

        try:
            headers = await asyncio.wait_for(read_headers(), timeout=timeout)
        except asyncio.TimeoutError:
            raise TimeoutError("Timed out waiting for MCP headers")

        # Raw JSON fallback (newline protocol)
        if "_raw_json" in headers:
            return json.loads(headers["_raw_json"])  # type: ignore[index]

        clen = headers.get("content-length")
        if not clen:
            raise RuntimeError(f"Missing Content-Length header: {headers}")

        n = int(clen)
        body = await asyncio.wait_for(self.proc.stdout.readexactly(n), timeout=timeout)
        return json.loads(body.decode("utf-8"))

    async def request(self, method: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        msg_id = self.next_id
        self.next_id += 1
        await self._write_message({
            "jsonrpc": "2.0",
            "id": msg_id,
            "method": method,
            "params": params or {},
        })
        resp = await self._read_message()
        if resp.get("id") != msg_id:
            raise RuntimeError(f"Mismatched response id: expected {msg_id}, got {resp.get('id')}")
        if "error" in resp:
            raise RuntimeError(f"MCP error: {resp['error']}")
        return resp.get("result", {})

    async def notify(self, method: str, params: Optional[Dict[str, Any]] = None):
        await self._write_message({
            "jsonrpc": "2.0",
            "method": method,
            "params": params or {},
        })


async def main():
    client = FramedMCPClient()
    try:
        print("🚀 Starting MCP server and initializing...")
        await client.start()

        init = await client.request("initialize", {
            "protocolVersion": "2024-11-05",
            "capabilities": {"sampling": {}},
            "clientInfo": {"name": "framed-client", "version": "1.0.0"},
        })
        s = init.get("serverInfo", {})
        print(f"✅ Connected: {s.get('name')} {s.get('version')}")

        await client.notify("notifications/initialized")

        print("📋 Listing tools...")
        tools = await client.request("tools/list")
        for t in tools.get("tools", []):
            print(f" - {t['name']}")

        print("🔧 Calling eagle.get_stats...")
        stats_result = await client.request("tools/call", {
            "name": "eagle.get_stats",
            "arguments": {},
        })
        content = stats_result.get("content", [])
        if content and content[0].get("type") == "text":
            print("Stats:", json.loads(content[0]["text"]))

        print("🗂  Listing 3 items...")
        items_result = await client.request("tools/call", {
            "name": "eagle.list_items",
            "arguments": {"limit": 3},
        })
        content = items_result.get("content", [])
        if content and content[0].get("type") == "text":
            data = json.loads(content[0]["text"]) or []
            print(f"Found {len(data)} items")
            for it in data:
                print(" -", it.get("title"), it.get("ext"))

        print("\n✅ Framed MCP stdio flow completed")

    finally:
        await client.stop()


if __name__ == "__main__":
    asyncio.run(main())

