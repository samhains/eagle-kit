#!/usr/bin/env python3
"""
Working full MCP protocol client with proper async handling.

This implements the complete MCP JSON-RPC protocol correctly.
"""

import asyncio
import json
import sys
import os
from typing import Any, Dict, List, Optional


class MCPClient:
    """Full MCP protocol client implementation"""

    def __init__(self, server_path: str = None):
        self.server_path = server_path or os.getcwd()
        self.process = None
        self.request_id = 1
        self.reader = None
        self.writer = None

    async def start_server(self):
        """Start the MCP server process"""
        print("🚀 Starting Eagle MCP server...")

        self.process = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "src.eagle_mcp.mcp_server",
            cwd=self.server_path,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )

        self.reader = self.process.stdout
        self.writer = self.process.stdin

        print("✅ Server process started")

    async def send_request(self, method: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """Send a JSON-RPC request and wait for response"""
        request = {
            "jsonrpc": "2.0",
            "id": self.request_id,
            "method": method,
            "params": params or {}
        }

        self.request_id += 1

        # Send request
        request_line = json.dumps(request) + "\n"
        self.writer.write(request_line.encode())
        await self.writer.drain()

        # Read response with timeout
        try:
            line = await asyncio.wait_for(self.reader.readline(), timeout=10.0)
            if not line:
                raise Exception("Server connection closed")

            line_str = line.decode().strip()

            # Skip empty lines or log messages
            while not line_str or line_str.startswith("INFO:") or line_str.startswith("DEBUG:"):
                line = await asyncio.wait_for(self.reader.readline(), timeout=5.0)
                if not line:
                    raise Exception("Server connection closed")
                line_str = line.decode().strip()

            response = json.loads(line_str)

            # Check if this is our response (matching ID)
            if response.get("id") == request["id"]:
                if "error" in response:
                    raise Exception(f"Server error: {response['error']}")
                return response.get("result", {})
            else:
                raise Exception(f"Unexpected response ID: expected {request['id']}, got {response.get('id')}")

        except asyncio.TimeoutError:
            raise Exception(f"Timeout waiting for response to {method}")
        except json.JSONDecodeError as e:
            raise Exception(f"Invalid JSON response: {e}, raw: {line_str}")

    async def send_notification(self, method: str, params: Dict[str, Any] = None):
        """Send a JSON-RPC notification (no response expected)"""
        notification = {
            "jsonrpc": "2.0",
            "method": method,
            "params": params or {}
        }

        notification_line = json.dumps(notification) + "\n"
        self.writer.write(notification_line.encode())
        await self.writer.drain()

        # Small delay to let notification process
        await asyncio.sleep(0.1)

    async def initialize(self) -> Dict[str, Any]:
        """Initialize MCP connection"""
        print("🔗 Initializing MCP connection...")

        result = await self.send_request("initialize", {
            "protocolVersion": "2024-11-05",
            "capabilities": {
                "sampling": {}
            },
            "clientInfo": {
                "name": "eagle-mcp-client",
                "version": "1.0.0"
            }
        })

        server_info = result.get("serverInfo", {})
        print(f"✅ Connected to: {server_info.get('name')} v{server_info.get('version')}")

        # Send initialized notification
        await self.send_notification("notifications/initialized")

        return result

    async def list_tools(self) -> List[Dict[str, Any]]:
        """List available tools"""
        print("📋 Listing available tools...")

        result = await self.send_request("tools/list")
        tools = result.get("tools", [])

        print(f"✅ Found {len(tools)} tools:")
        for tool in tools:
            print(f"  - {tool['name']}: {tool.get('description', 'No description')}")

        return tools

    async def call_tool(self, name: str, arguments: Dict[str, Any] = None) -> Any:
        """Call a specific tool"""
        print(f"🔧 Calling tool: {name}")
        if arguments:
            print(f"   Arguments: {json.dumps(arguments, indent=2)}")

        result = await self.send_request("tools/call", {
            "name": name,
            "arguments": arguments or {}
        })

        # Extract content from result
        content = result.get("content", [])
        if content and content[0].get("type") == "text":
            text_content = content[0]["text"]
            try:
                # Try to parse as JSON
                parsed = json.loads(text_content)
                print(f"✅ Result ({type(parsed).__name__}):")
                if isinstance(parsed, list):
                    print(f"   Items: {len(parsed)}")
                    # Show sample of list items
                    for item in parsed[:3]:
                        if isinstance(item, dict):
                            key_info = []
                            for key in ['name', 'title', 'id', 'eagle_id']:
                                if key in item:
                                    key_info.append(f"{key}={item[key]}")
                            print(f"   - {', '.join(key_info) if key_info else str(item)}")
                        else:
                            print(f"   - {item}")
                    if len(parsed) > 3:
                        print(f"   ... and {len(parsed) - 3} more")
                elif isinstance(parsed, dict):
                    for key, value in list(parsed.items())[:5]:  # Show first 5 keys
                        print(f"   {key}: {value}")
                    if len(parsed) > 5:
                        print(f"   ... and {len(parsed) - 5} more keys")
                else:
                    print(f"   Value: {parsed}")
                return parsed
            except json.JSONDecodeError:
                print(f"✅ Result (text): {text_content}")
                return text_content

        print(f"✅ Raw result: {result}")
        return result

    async def cleanup(self):
        """Clean up resources"""
        if self.process:
            print("🧹 Shutting down server...")
            self.process.terminate()
            await self.process.wait()
            print("✅ Server shut down")


async def demonstrate_full_mcp():
    """Complete demonstration of full MCP protocol"""

    print("=" * 60)
    print("🦅 Eagle MCP Full Protocol Client Demo")
    print("=" * 60)

    client = MCPClient()

    try:
        # 1. Start server
        await client.start_server()

        # 2. Initialize connection
        await client.initialize()

        # 3. List tools
        tools = await client.list_tools()

        print("\n" + "=" * 60)
        print("🧪 Testing All Eagle Tools")
        print("=" * 60)

        # 4. Test eagle.get_stats
        print("\n1. Getting Eagle library statistics...")
        stats = await client.call_tool("eagle.get_stats")

        # 5. Test eagle.list_folders
        print("\n2. Listing Eagle folders...")
        folders = await client.call_tool("eagle.list_folders")

        # 6. Test eagle.list_items with various filters
        print("\n3. Listing items (first 5)...")
        items = await client.call_tool("eagle.list_items", {
            "limit": 5,
            "include_deleted": False
        })

        # 7. Test with file type filter
        print("\n4. Listing image files only...")
        images = await client.call_tool("eagle.list_items", {
            "ext": ["jpg", "jpeg", "png", "webp"],
            "limit": 10
        })

        # 8. If we have items, test file path resolution
        if images and len(images) > 0:
            first_item = images[0]
            eagle_id = first_item.get("eagle_id")

            if eagle_id:
                print(f"\n5. Getting file path for item: {eagle_id}")
                file_path = await client.call_tool("eagle.get_file_path", {
                    "eagle_id": eagle_id
                })

                print(f"\n6. Getting thumbnail path for item: {eagle_id}")
                thumb_path = await client.call_tool("eagle.get_thumbnail_path", {
                    "eagle_id": eagle_id
                })

        # 9. Test folder filtering
        if folders and len(folders) > 0:
            first_folder = folders[0]["name"]
            print(f"\n7. Listing items in folder '{first_folder}'...")
            folder_items = await client.call_tool("eagle.list_items", {
                "folders": [first_folder],
                "limit": 5
            })

        print("\n" + "=" * 60)
        print("✅ All MCP protocol tests completed successfully!")
        print("✅ The full MCP client is working correctly!")
        print("=" * 60)

        return True

    except Exception as e:
        print(f"\n❌ Error during MCP demo: {e}")
        import traceback
        traceback.print_exc()
        return False

    finally:
        await client.cleanup()


async def test_specific_workflow():
    """Test a specific workflow scenario"""
    print("\n" + "=" * 60)
    print("🔄 Testing Specific Workflow: Recent Images")
    print("=" * 60)

    client = MCPClient()

    try:
        await client.start_server()
        await client.initialize()

        # Get recent image files with metadata
        print("📸 Getting recent image files...")
        recent_images = await client.call_tool("eagle.list_items", {
            "ext": ["jpg", "jpeg", "png", "webp", "gif"],
            "limit": 20,
            "include_deleted": False
        })

        if recent_images:
            print(f"\n📊 Processing {len(recent_images)} recent images...")

            # Process first few images
            for i, img in enumerate(recent_images[:3]):
                print(f"\n🖼️  Image {i+1}: {img.get('title', 'Untitled')}")

                # Get file path
                if img.get('eagle_id'):
                    file_path = await client.call_tool("eagle.get_file_path", {
                        "eagle_id": img['eagle_id']
                    })

                    print(f"   📁 File: {file_path}")
                    print(f"   📏 Size: {img.get('width', '?')}x{img.get('height', '?')}")
                    print(f"   🏷️  Tags: {', '.join(img.get('tags', [])) or 'None'}")
                    print(f"   📂 Folders: {', '.join(img.get('folders', [])) or 'None'}")

        print("\n✅ Workflow test completed!")

    except Exception as e:
        print(f"❌ Workflow error: {e}")

    finally:
        await client.cleanup()


if __name__ == "__main__":
    print("Choose test to run:")
    print("1. Full MCP protocol demo (default)")
    print("2. Specific workflow test")

    choice = input("Enter choice (1-2, or press Enter for 1): ").strip() or "1"

    if choice == "2":
        asyncio.run(test_specific_workflow())
    else:
        asyncio.run(demonstrate_full_mcp())