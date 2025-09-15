#!/usr/bin/env python3
"""
Minimal working MCP client that actually works with the protocol.
"""

import asyncio
import json
import sys


async def minimal_mcp_test():
    """Minimal MCP test that works"""

    print("🚀 Minimal MCP Client Test")
    print("=" * 30)

    # Start server
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "src.eagle_mcp.mcp_server",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )

    try:
        # Step 1: Initialize
        print("1. Initializing...")
        init_msg = json.dumps({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"sampling": {}},
                "clientInfo": {"name": "minimal-client", "version": "1.0.0"}
            }
        }) + "\n"

        process.stdin.write(init_msg.encode())
        await process.stdin.drain()

        # Read init response
        response = await process.stdout.readline()
        init_result = json.loads(response.decode())
        print(f"✅ Connected to {init_result['result']['serverInfo']['name']}")

        # Step 2: Send initialized notification
        print("2. Sending initialized notification...")
        notify_msg = json.dumps({
            "jsonrpc": "2.0",
            "method": "notifications/initialized",
            "params": {}
        }) + "\n"

        process.stdin.write(notify_msg.encode())
        await process.stdin.drain()

        # Small delay for notification to process
        await asyncio.sleep(0.2)

        # Step 3: List tools
        print("3. Listing tools...")
        tools_msg = json.dumps({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list",
            "params": {}
        }) + "\n"

        process.stdin.write(tools_msg.encode())
        await process.stdin.drain()

        # Read tools response
        tools_response = await process.stdout.readline()
        tools_result = json.loads(tools_response.decode())

        if "result" in tools_result:
            tools = tools_result["result"]["tools"]
            print(f"✅ Found {len(tools)} tools:")
            for tool in tools:
                print(f"  - {tool['name']}")
        else:
            print(f"❌ Tools error: {tools_result}")

        # Step 4: Call get_stats tool
        print("4. Testing eagle.get_stats...")
        stats_msg = json.dumps({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "eagle.get_stats",
                "arguments": {}
            }
        }) + "\n"

        process.stdin.write(stats_msg.encode())
        await process.stdin.drain()

        # Read stats response
        stats_response = await process.stdout.readline()
        stats_result = json.loads(stats_response.decode())

        if "result" in stats_result and not stats_result["result"].get("isError"):
            content = stats_result["result"]["content"][0]["text"]
            stats = json.loads(content)
            print(f"✅ Eagle Stats: {stats['provider']}, reachable: {stats['reachable']}")
        else:
            print(f"❌ Stats error: {stats_result}")

        # Step 5: List some items
        print("5. Testing eagle.list_items...")
        items_msg = json.dumps({
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {
                "name": "eagle.list_items",
                "arguments": {"limit": 3}
            }
        }) + "\n"

        process.stdin.write(items_msg.encode())
        await process.stdin.drain()

        # Read items response
        items_response = await process.stdout.readline()
        items_result = json.loads(items_response.decode())

        if "result" in items_result and not items_result["result"].get("isError"):
            content = items_result["result"]["content"][0]["text"]
            items = json.loads(content)
            print(f"✅ Found {len(items)} items:")
            for item in items:
                print(f"  - {item.get('title')} ({item.get('ext')})")
        else:
            print(f"❌ Items error: {items_result}")

        print("\n✅ Minimal MCP test completed!")

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

    finally:
        process.terminate()
        await process.wait()


if __name__ == "__main__":
    asyncio.run(minimal_mcp_test())