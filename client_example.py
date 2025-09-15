#!/usr/bin/env python3
"""
Complete example of how to use the Eagle MCP server as a client.

This example shows:
1. How to start the server
2. How to connect and initialize
3. How to call all available tools
4. How to handle responses

Run this example:
    python client_example.py
"""

import asyncio
import json
import sys
import os
from pathlib import Path
from typing import Any, Dict, List, Optional


class EagleMCPClient:
    """Simple client for Eagle MCP server"""

    def __init__(self, server_path: str = None):
        """
        Initialize client

        Args:
            server_path: Path to eagle-mcp directory (defaults to current directory)
        """
        self.server_path = server_path or os.getcwd()
        self.process = None
        self.request_id = 1

    async def start_server(self):
        """Start the Eagle MCP server process"""
        print("🚀 Starting Eagle MCP server...")

        # Start server process
        self.process = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "src.eagle_mcp.mcp_server",
            cwd=self.server_path,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )

        print("✅ Server started successfully")

    async def send_request(self, method: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """Send a JSON-RPC request to the server"""
        request = {
            "jsonrpc": "2.0",
            "id": self.request_id,
            "method": method,
            "params": params or {}
        }

        self.request_id += 1

        # Send request
        request_json = json.dumps(request) + "\n"
        self.process.stdin.write(request_json.encode())
        await self.process.stdin.drain()

        # Read response
        response_line = await self.process.stdout.readline()
        if not response_line:
            raise Exception("No response received from server")

        response = json.loads(response_line.decode())

        if "error" in response:
            raise Exception(f"Server error: {response['error']}")

        return response.get("result", {})

    async def send_notification(self, method: str, params: Dict[str, Any] = None):
        """Send a notification (no response expected)"""
        notification = {
            "jsonrpc": "2.0",
            "method": method,
            "params": params or {}
        }

        notification_json = json.dumps(notification) + "\n"
        self.process.stdin.write(notification_json.encode())
        await self.process.stdin.drain()

    async def initialize(self):
        """Initialize the MCP connection"""
        print("🔗 Initializing MCP connection...")

        # Send initialize request
        result = await self.send_request("initialize", {
            "protocolVersion": "2024-11-05",
            "capabilities": {
                "sampling": {}
            },
            "clientInfo": {
                "name": "eagle-client-example",
                "version": "1.0.0"
            }
        })

        print(f"✅ Initialized: {result['serverInfo']['name']} v{result['serverInfo']['version']}")

        # Send initialized notification
        await self.send_notification("notifications/initialized")

        return result

    async def list_tools(self) -> List[Dict[str, Any]]:
        """Get list of available tools"""
        print("📋 Listing available tools...")

        result = await self.send_request("tools/list")
        tools = result.get("tools", [])

        print(f"✅ Found {len(tools)} tools:")
        for tool in tools:
            print(f"  - {tool['name']}: {tool['description']}")

        return tools

    async def call_tool(self, name: str, arguments: Dict[str, Any] = None) -> Any:
        """Call a specific tool"""
        print(f"🔧 Calling tool: {name}")
        if arguments:
            print(f"   Arguments: {arguments}")

        result = await self.send_request("tools/call", {
            "name": name,
            "arguments": arguments or {}
        })

        # Extract content from result
        content = result.get("content", [])
        if content and content[0].get("type") == "text":
            text_content = content[0]["text"]
            try:
                # Try to parse as JSON for better display
                parsed = json.loads(text_content)
                print(f"✅ Result: {json.dumps(parsed, indent=2)}")
                return parsed
            except json.JSONDecodeError:
                print(f"✅ Result: {text_content}")
                return text_content

        print(f"✅ Raw result: {result}")
        return result

    async def cleanup(self):
        """Clean up the server process"""
        if self.process:
            print("🧹 Shutting down server...")
            self.process.terminate()
            await self.process.wait()
            print("✅ Server shut down")


async def demonstrate_eagle_mcp():
    """Complete demonstration of Eagle MCP usage"""

    print("=" * 50)
    print("🦅 Eagle MCP Client Example")
    print("=" * 50)

    # Initialize client
    client = EagleMCPClient()

    try:
        # 1. Start server
        await client.start_server()

        # 2. Initialize connection
        await client.initialize()

        # 3. List available tools
        tools = await client.list_tools()

        print("\n" + "=" * 50)
        print("🧪 Testing Eagle Tools")
        print("=" * 50)

        # 4. Test eagle.get_stats
        print("\n1. Getting Eagle library stats...")
        stats = await client.call_tool("eagle.get_stats")

        # 5. Test eagle.list_folders
        print("\n2. Listing Eagle folders...")
        folders = await client.call_tool("eagle.list_folders")

        # 6. Test eagle.list_items with filters
        print("\n3. Listing recent items (last 100, images only)...")
        items = await client.call_tool("eagle.list_items", {
            "ext": ["jpg", "jpeg", "png", "webp"],
            "limit": 100,
            "include_deleted": False
        })

        # 7. If we have items, test file path resolution
        if items and len(items) > 0:
            first_item = items[0]
            eagle_id = first_item.get("eagle_id")

            if eagle_id:
                print(f"\n4. Getting file path for item: {eagle_id}")
                file_path = await client.call_tool("eagle.get_file_path", {
                    "eagle_id": eagle_id
                })

                print(f"\n5. Getting thumbnail path for item: {eagle_id}")
                thumb_path = await client.call_tool("eagle.get_thumbnail_path", {
                    "eagle_id": eagle_id
                })

        # 8. Test with specific folder filter
        if folders and len(folders) > 0:
            first_folder = folders[0]["name"]
            print(f"\n6. Listing items in folder: {first_folder}")
            folder_items = await client.call_tool("eagle.list_items", {
                "folders": [first_folder],
                "limit": 10
            })

        print("\n" + "=" * 50)
        print("✅ All tests completed successfully!")
        print("=" * 50)

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

    finally:
        # Always clean up
        await client.cleanup()


# Example usage patterns for different scenarios
async def example_sync_workflow():
    """Example: Sync workflow using Eagle MCP"""
    print("\n" + "=" * 50)
    print("📁 Example: Sync Workflow")
    print("=" * 50)

    client = EagleMCPClient()

    try:
        await client.start_server()
        await client.initialize()

        # 1. Get all folders for organization
        folders = await client.call_tool("eagle.list_folders")
        print(f"Found {len(folders)} folders to sync")

        # 2. Get recently modified items
        recent_items = await client.call_tool("eagle.list_items", {
            "modified_since": "2024-01-01T00:00:00Z",
            "include_deleted": False,
            "limit": 1000
        })

        print(f"Found {len(recent_items)} recent items")

        # 3. Process each item
        sync_count = 0
        for item in recent_items[:5]:  # Just first 5 for demo
            eagle_id = item.get("eagle_id")
            if eagle_id:
                # Get file path for actual file
                file_path = await client.call_tool("eagle.get_file_path", {
                    "eagle_id": eagle_id
                })

                if file_path and Path(file_path).exists():
                    print(f"✅ Ready to sync: {item.get('title')} -> {file_path}")
                    sync_count += 1
                    # Here you would sync to your database/storage

        print(f"Processed {sync_count} items for sync")

    except Exception as e:
        print(f"❌ Sync error: {e}")
    finally:
        await client.cleanup()


async def example_search_workflow():
    """Example: Search and filter workflow"""
    print("\n" + "=" * 50)
    print("🔍 Example: Search Workflow")
    print("=" * 50)

    client = EagleMCPClient()

    try:
        await client.start_server()
        await client.initialize()

        # Search for specific file types
        image_types = ["jpg", "jpeg", "png", "webp", "gif"]

        print("Searching for images...")
        images = await client.call_tool("eagle.list_items", {
            "ext": image_types,
            "limit": 50
        })

        # Filter by size if available
        large_images = [
            img for img in images
            if img.get("width", 0) > 1920 or img.get("height", 0) > 1080
        ]

        print(f"Found {len(large_images)} large images (>1920x1080)")

        # Get actual file paths for processing
        for img in large_images[:3]:  # First 3 for demo
            file_path = await client.call_tool("eagle.get_file_path", {
                "eagle_id": img["eagle_id"]
            })
            print(f"Large image: {img.get('title')} ({img.get('width')}x{img.get('height')}) -> {file_path}")

    except Exception as e:
        print(f"❌ Search error: {e}")
    finally:
        await client.cleanup()


if __name__ == "__main__":
    print("Choose an example to run:")
    print("1. Full demonstration (default)")
    print("2. Sync workflow example")
    print("3. Search workflow example")

    choice = input("Enter choice (1-3, or press Enter for 1): ").strip() or "1"

    if choice == "2":
        asyncio.run(example_sync_workflow())
    elif choice == "3":
        asyncio.run(example_search_workflow())
    else:
        asyncio.run(demonstrate_eagle_mcp())