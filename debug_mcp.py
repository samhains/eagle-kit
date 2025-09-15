#!/usr/bin/env python3
"""
Debug version to see what's happening with MCP communication
"""

import asyncio
import json
import sys


async def debug_mcp_communication():
    """Debug the MCP communication step by step"""

    print("🔍 Debugging MCP Communication")
    print("=" * 40)

    # Start server
    print("1. Starting server...")
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "src.eagle_mcp.mcp_server",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )

    try:
        # Send init request
        print("2. Sending initialize request...")
        init_request = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"sampling": {}},
                "clientInfo": {"name": "debug-client", "version": "1.0.0"}
            }
        }

        request_json = json.dumps(init_request) + "\n"
        print(f"   Sending: {request_json.strip()}")

        process.stdin.write(request_json.encode())
        await process.stdin.drain()

        print("3. Waiting for response...")

        # Read with timeout
        try:
            response_line = await asyncio.wait_for(process.stdout.readline(), timeout=5.0)
            if response_line:
                response_str = response_line.decode().strip()
                print(f"   Received: {response_str}")

                try:
                    response = json.loads(response_str)
                    if "result" in response:
                        print("✅ Initialize successful!")
                        server_info = response["result"]["serverInfo"]
                        print(f"   Server: {server_info['name']} v{server_info['version']}")
                    else:
                        print("❌ Initialize failed:", response.get("error"))
                except json.JSONDecodeError as e:
                    print(f"❌ Invalid JSON response: {e}")
            else:
                print("❌ No response received")

        except asyncio.TimeoutError:
            print("❌ Timeout waiting for response")

        # Check stderr for any error messages
        print("\n4. Checking server stderr...")
        try:
            stderr_data = await asyncio.wait_for(process.stderr.read(1024), timeout=1.0)
            if stderr_data:
                stderr_str = stderr_data.decode()
                print(f"   Server stderr: {stderr_str}")
            else:
                print("   No stderr output")
        except asyncio.TimeoutError:
            print("   No stderr data (timeout)")

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

    finally:
        print("\n5. Cleaning up...")
        process.terminate()
        await process.wait()
        print("✅ Done")


if __name__ == "__main__":
    asyncio.run(debug_mcp_communication())