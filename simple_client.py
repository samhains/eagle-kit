#!/usr/bin/env python3
"""
Simple minimal example of connecting to Eagle MCP server.

This is the most basic implementation - copy and modify this for your needs.
"""

import asyncio
import json
import sys


async def simple_eagle_client():
    """Minimal example of using Eagle MCP server"""

    # 1. Start the server
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "src.eagle_mcp.mcp_server",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )

    try:
        # 2. Initialize
        init_request = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"sampling": {}},
                "clientInfo": {"name": "simple-client", "version": "1.0.0"}
            }
        }

        process.stdin.write((json.dumps(init_request) + "\n").encode())
        await process.stdin.drain()

        # Read init response
        response = json.loads((await process.stdout.readline()).decode())
        print("Server initialized:", response["result"]["serverInfo"]["name"])

        # 3. Send initialized notification
        notification = {
            "jsonrpc": "2.0",
            "method": "notifications/initialized",
            "params": {}
        }
        process.stdin.write((json.dumps(notification) + "\n").encode())
        await process.stdin.drain()

        # 4. Call a tool - get Eagle stats
        tool_request = {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/call",
            "params": {
                "name": "eagle.get_stats",
                "arguments": {}
            }
        }

        process.stdin.write((json.dumps(tool_request) + "\n").encode())
        await process.stdin.drain()

        # Read tool response
        tool_response_line = await process.stdout.readline()
        if not tool_response_line:
            print("❌ No response received for tool call")
            return

        tool_response = json.loads(tool_response_line.decode())
        print("Tool response:", tool_response)

        if "result" in tool_response and "content" in tool_response["result"]:
            stats_text = tool_response["result"]["content"][0]["text"]
            stats = json.loads(stats_text)
            print("Eagle connection status:", "✅ Connected" if stats["reachable"] else "❌ Disconnected")
            print("Eagle URL:", stats["base_url"])
        else:
            print("❌ Unexpected tool response format")

        # 5. List some items
        list_request = {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "eagle.list_items",
                "arguments": {"limit": 5}
            }
        }

        process.stdin.write((json.dumps(list_request) + "\n").encode())
        await process.stdin.drain()

        list_response_line = await process.stdout.readline()
        if list_response_line:
            list_response = json.loads(list_response_line.decode())
            if "result" in list_response and "content" in list_response["result"]:
                items_text = list_response["result"]["content"][0]["text"]
                items = json.loads(items_text)
                print(f"Found {len(items)} items in Eagle library")
                for item in items[:3]:  # Show first 3
                    print(f"  - {item['title']} ({item['ext']})")
            else:
                print("❌ Unexpected list response format")
        else:
            print("❌ No response received for list items")

    finally:
        # Clean up
        process.terminate()
        await process.wait()


if __name__ == "__main__":
    asyncio.run(simple_eagle_client())