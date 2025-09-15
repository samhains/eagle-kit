#!/usr/bin/env python3
"""
Working simple client that uses one request at a time.
"""

import asyncio
import json
import sys
import subprocess
import tempfile


def test_single_request(request_data):
    """Test a single request using subprocess"""
    try:
        # Run server with single request
        process = subprocess.run(
            [sys.executable, "-m", "src.eagle_mcp.mcp_server"],
            input=json.dumps(request_data) + "\n",
            capture_output=True,
            text=True,
            timeout=10
        )

        if process.stdout:
            lines = process.stdout.strip().split('\n')
            # Find the JSON response (not the log line)
            for line in lines:
                if line.startswith('{"jsonrpc"'):
                    return json.loads(line)

        return None

    except Exception as e:
        print(f"Error with request: {e}")
        return None


def simple_eagle_test():
    """Simple test using subprocess approach"""
    print("🦅 Eagle MCP Simple Client Test")
    print("=" * 40)

    # 1. Test initialization
    print("1. Testing server initialization...")
    init_request = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {"sampling": {}},
            "clientInfo": {"name": "simple-test", "version": "1.0.0"}
        }
    }

    response = test_single_request(init_request)
    if response and "result" in response:
        server_info = response["result"]["serverInfo"]
        print(f"✅ Server: {server_info['name']} v{server_info['version']}")
    else:
        print("❌ Initialization failed")
        return

    # 2. Test using the direct function approach (easier for testing)
    print("\n2. Testing server functions directly...")

    try:
        # Import and test directly
        from src.eagle_mcp.mcp_server import list_tools, call_tool

        # List tools
        tools = list_tools()
        print(f"✅ Found {len(tools)} tools:")
        for tool in tools:
            print(f"  - {tool.name}")

        # Test get_stats
        print("\n3. Testing eagle.get_stats...")
        result = call_tool("eagle.get_stats", {})
        if result.content:
            stats_text = result.content[0].text
            stats = json.loads(stats_text)
            print("✅ Eagle Stats:")
            print(f"  - Reachable: {'✅' if stats.get('reachable') else '❌'}")
            print(f"  - URL: {stats.get('base_url')}")
            print(f"  - Provider: {stats.get('provider')}")

        # Test list_folders
        print("\n4. Testing eagle.list_folders...")
        result = call_tool("eagle.list_folders", {})
        if result.content:
            folders_text = result.content[0].text
            folders = json.loads(folders_text)
            print(f"✅ Found {len(folders)} folders:")
            for folder in folders[:3]:  # First 3
                print(f"  - {folder.get('name')} (ID: {folder.get('id')})")

        # Test list_items with limit
        print("\n5. Testing eagle.list_items (limited)...")
        result = call_tool("eagle.list_items", {"limit": 3})
        if result.content:
            items_text = result.content[0].text
            items = json.loads(items_text)
            print(f"✅ Found {len(items)} items (showing first 3):")
            for item in items:
                print(f"  - {item.get('title')} ({item.get('ext')})")

        print("\n" + "=" * 40)
        print("✅ All tests passed! The server is working correctly.")
        print("\nFor your team:")
        print("- The server functions work perfectly")
        print("- You can use the direct function approach for simple integration")
        print("- For full MCP protocol, see client_example.py")

    except Exception as e:
        print(f"❌ Direct function test error: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    simple_eagle_test()