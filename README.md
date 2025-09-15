# eagle-mcp

An Eagle integration toolkit with an optional MCP adapter.

- `eagle_kit` — reusable Python client library for Eagle's HTTP API
- `eagle-mcp` — MCP (Model Context Protocol) server that exposes Eagle tools over stdio

- Connects to local Eagle app via HTTP API (default: http://localhost:41595)
- Exposes Eagle functionality through MCP protocol
- No database dependencies - communicates directly with Eagle
- Perfect for integrating Eagle into AI workflows and automation

## Prerequisites

1. **Eagle App** - Must be running locally with API enabled
2. **Python 3.8+** with required dependencies
3. **MCP Client** - Any MCP-compatible client or framework

## Installation

1. Clone this repository
2. Install in editable mode with optional extras:
   ```bash
   pip install -e .[mcp,env]
   ```
3. Configure environment (optional):
   ```bash
   cp .env.example .env
   # Edit .env if needed (default settings work for most setups)
   ```

## Available Tools (MCP)

- **`eagle.list_folders`** — List all Eagle folders (regular and smart)
- **`eagle.list_items`** — List items with advanced filtering:
  - `folders`: Filter by folder names (array)
  - `folder_ids`: Filter by folder IDs (array)
  - `ext`: Filter by file extensions (array)
  - `include_deleted`: Include deleted items (boolean)
  - `modified_since`: Filter by modification date (ISO8601)
  - `limit`: Maximum items to return (integer)
  - `offset`: Skip items for pagination (integer)
- **`eagle.get_file_path`** — Resolve absolute file path from Eagle item ID
- **`eagle.get_thumbnail_path`** — Get thumbnail path for an Eagle item
- **`eagle.get_stats`** — Get library statistics and connection status

## Usage

### 1. Using the Core Library (recommended)

Install locally (editable):
```bash
pip install -e .[mcp,env]
```

Import the reusable client in any project:
```python
from eagle_kit import EagleClient

client = EagleClient()  # uses EAGLE_BASE_URL by default
folders = client.list_folders()
items = client.list_items(ext=["jpg", "png"], limit=50)
stats = client.get_stats()

print(len(folders), len(items), stats.reachable)
```

### 2. Running the MCP Server (optional)

Start the MCP server (after `pip install -e .[mcp]`):
```bash
python -m eagle_mcp.mcp_server
```

The server communicates via stdio and follows the MCP protocol.

### 3. MCP Client Integration

#### Option A: MCP Configuration File
Add to your `.mcp.json` or MCP client config:
```json
{
  "servers": {
    "eagle": {
      "command": "python",
      "args": ["-m", "eagle_mcp.mcp_server"],
      "cwd": "/path/to/eagle-mcp"
    }
  }
}
```

#### Option B: Direct Integration
For custom clients, connect via stdio and use standard MCP protocol:

1. **Initialize**: Send MCP initialize request
2. **List Tools**: Call `tools/list` to get available tools
3. **Execute**: Call `tools/call` with tool name and parameters

### 4. Example Tool Calls

#### Get Library Stats
```json
{
  "name": "eagle.get_stats",
  "arguments": {}
}
```

#### List All Folders
```json
{
  "name": "eagle.list_folders",
  "arguments": {}
}
```

#### List Recent Images
```json
{
  "name": "eagle.list_items",
  "arguments": {
    "ext": ["jpg", "png", "webp"],
    "modified_since": "2024-01-01T00:00:00Z",
    "limit": 50
  }
}
```

#### Get File Path for Specific Item
```json
{
  "name": "eagle.get_file_path",
  "arguments": {
    "eagle_id": "ITEM_ID_HERE"
  }
}
```

## Configuration

### Environment Variables

- **`EAGLE_BASE_URL`** - Eagle API endpoint (default: `http://localhost:41595`)
- **`EAGLE_TOKEN`** - API token if required (optional)

### Eagle API Setup

Ensure Eagle is running with API enabled:
1. Open Eagle preferences
2. Enable "Plugin API Server"
3. Note the port (usually 41595)

## Testing

Verify the server works:
```bash
# Test basic functionality
python -c "
from eagle_mcp.mcp_server import list_tools, call_tool
import json
tools = list_tools()
print(f'Available tools: {len(tools)}')
result = call_tool('eagle.get_stats', {})
print('Stats:', json.loads(result.content[0].text))
"
```

## Client Examples

**📁 Complete Examples Available:**
- `client_example.py` - Full-featured client with all tools demonstrated
- `simple_client.py` - Minimal implementation for quick start

### Quick Start (Minimal Client)
```bash
# Run the simple example
python simple_client.py
```

### Full MCP Client Example
```bash
# Run comprehensive example with all features
python client_example.py
```

Or use the framed stdio client example that implements correct MCP framing (works without install from repo root):
```bash
python mcp_stdio_client.py
```

### Python Integration Template
```python
import asyncio
import json
import sys

async def use_eagle_mcp():
    # Start server
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "eagle_mcp.mcp_server",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE
    )

    # Initialize
    init_request = {
        "jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {"sampling": {}},
            "clientInfo": {"name": "your-client", "version": "1.0.0"}
        }
    }

    process.stdin.write((json.dumps(init_request) + "\n").encode())
    await process.stdin.drain()

    # Read response and continue...
```

## Changelog

See `docs/changelog.md` for notable changes and version history.

### Integration with AI Frameworks
This MCP server can be integrated with:
- **Claude Desktop** - Add to MCP configuration
- **LangChain** - Use as MCP tool provider
- **Custom AI Agents** - Standard MCP protocol support
- **Automation Scripts** - Direct stdio communication

## Troubleshooting

- **Connection Issues**: Verify Eagle is running and API is enabled
- **Port Conflicts**: Check `EAGLE_BASE_URL` matches Eagle's API port
- **Permission Errors**: Ensure Eagle library is accessible
- **Tool Errors**: Check Eagle API responses and error logs

## Notes

- `list_items` automatically maps folder names to IDs when possible
- `modified_since` filtering is applied client-side for compatibility
- `get_file_path` intelligently resolves paths from Eagle's API responses
- Server maintains no state - each tool call is independent
## Using In Another Project

There are several ways to consume this module from another project:

- Editable local install (best for active development):
  - `pip install -e /path/to/eagle-mcp[mcp,env]`
  - Then in your code: `from eagle_kit import EagleClient`

- VCS install from Git (no publish needed):
  - `pip install "eagle-kit @ git+https://github.com/your-org/eagle-mcp.git#subdirectory=."`
  - Replace URL with your repo path. After this, import `eagle_kit` as usual.

- Vendor a minimal client file (not recommended):
  - If packaging isn’t possible, you can copy `src/eagle_kit/client.py` and `models.py`, but this loses updates.

To run the MCP server from another project after install:
- `python -m eagle_mcp.mcp_server`

## Running Tests

Unit tests mock the Eagle HTTP API (no network or Eagle app required):

- Using unittest (preinstalled with Python):
  - `python -m unittest discover -s tests -p "test_*.py"`

- Or with pytest (if installed):
  - `pytest -q`
