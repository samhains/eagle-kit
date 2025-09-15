#!/usr/bin/env python3
"""
Fixed simple client example that handles server responses properly.
"""

import asyncio
import json
import sys


async def simple_eagle_client():
    """Minimal example of using Eagle MCP server with better error handling"""

    # 1. Start the server
    print("🚀 Starting Eagle MCP server...")
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "src.eagle_mcp.mcp_server",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )

    try:
        # 2. Initialize
        print("🔗 Initializing connection...")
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
        init_response_line = await process.stdout.readline()
        if not init_response_line:
            print("❌ No initialization response")
            return

        init_response = json.loads(init_response_line.decode())
        if "result" in init_response:
            server_info = init_response["result"]["serverInfo"]
            print(f"✅ Connected to: {server_info['name']} v{server_info['version']}")
        else:
            print("❌ Initialization failed:", init_response.get("error", "Unknown error"))
            return

        # 3. Send initialized notification
        notification = {
            "jsonrpc": "2.0",
            "method": "notifications/initialized",
            "params": {}
        }
        process.stdin.write((json.dumps(notification) + "\n").encode())
        await process.stdin.drain()

        # 4. First try to list tools to see what's available
        print("\n📋 Listing available tools...")
        tools_request = {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list",
            "params": {}
        }

        process.stdin.write((json.dumps(tools_request) + "\n").encode())
        await process.stdin.drain()

        tools_response_line = await process.stdout.readline()
        if tools_response_line:
            tools_response = json.loads(tools_response_line.decode())
            if "result" in tools_response:
                tools = tools_response["result"]["tools"]
                print(f"✅ Found {len(tools)} tools:")
                for tool in tools:
                    print(f"  - {tool['name']}")
            else:
                print("❌ Tools list failed:", tools_response.get("error", "Unknown error"))

        # 5. Test eagle.get_stats
        print("\n🔧 Testing eagle.get_stats...")
        stats_request = {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "eagle.get_stats",
                "arguments": {}
            }
        }

        process.stdin.write((json.dumps(stats_request) + "\n").encode())
        await process.stdin.drain()

        stats_response_line = await process.stdout.readline()
        if stats_response_line:
            stats_response = json.loads(stats_response_line.decode())
            print("Raw stats response:", stats_response)

            if "result" in stats_response and not stats_response["result"].get("isError"):
                content = stats_response["result"]["content"]
                if content and content[0]["type"] == "text":
                    try:
                        stats = json.loads(content[0]["text"])
                        print("✅ Eagle Stats:")
                        print(f"  - Provider: {stats.get('provider')}")
                        print(f"  - Reachable: {'✅' if stats.get('reachable') else '❌'}")
                        print(f"  - URL: {stats.get('base_url')}")
                    except json.JSONDecodeError as e:
                        print(f"❌ Failed to parse stats JSON: {e}")
                        print(f"Raw text: {content[0]['text']}")
            else:
                error_info = stats_response.get("error") or stats_response.get("result", {})
                print(f"❌ Stats call failed: {error_info}")

        # 6. Test simple list_folders (less likely to have issues)
        print("\n📁 Testing eagle.list_folders...")
        folders_request = {
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {
                "name": "eagle.list_folders",
                "arguments": {}
            }
        }

        process.stdin.write((json.dumps(folders_request) + "\n").encode())
        await process.stdin.drain()

        folders_response_line = await process.stdout.readline()
        if folders_response_line:
            folders_response = json.loads(folders_response_line.decode())

            if "result" in folders_response and not folders_response["result"].get("isError"):
                content = folders_response["result"]["content"]
                if content and content[0]["type"] == "text":
                    try:
                        folders = json.loads(content[0]["text"])
                        print(f"✅ Found {len(folders)} folders:")
                        for folder in folders[:3]:  # Show first 3
                            print(f"  - {folder.get('name', 'Unnamed')} (ID: {folder.get('id', 'N/A')})")
                    except json.JSONDecodeError as e:
                        print(f"❌ Failed to parse folders JSON: {e}")
                        print(f"Raw text: {content[0]['text']}")
            else:
                error_info = folders_response.get("error") or folders_response.get("result", {})
                print(f"❌ Folders call failed: {error_info}")

        print("\n✅ Client test completed!")

    except Exception as e:
        print(f"❌ Client error: {e}")
        import traceback
        traceback.print_exc()

    finally:
        # Clean up
        print("\n🧹 Cleaning up...")
        process.terminate()
        await process.wait()
        print("✅ Done!")


if __name__ == "__main__":
    asyncio.run(simple_eagle_client())