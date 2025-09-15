# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- Comprehensive MCP server testing and validation
- Verified MCP protocol handshake functionality
- Confirmed Eagle API connectivity and tool functionality
- Tested all 5 available MCP tools:
  - `eagle.list_folders` - List Eagle folders (regular and smart)
  - `eagle.list_items` - List Eagle items with filters
  - `eagle.get_file_path` - Resolve local absolute file path for an item
  - `eagle.get_thumbnail_path` - Get local thumbnail path for an Eagle item
  - `eagle.get_stats` - Basic stats about local Eagle library

### Tested
- MCP protocol initialization and handshake
- Connection to Eagle server at http://localhost:41595
- Tool listing and execution
- Sample data retrieval from Eagle library

## [Previous]
- Initial MCP server implementation with Eagle API integration
- Support for MCP protocol version 2024-11-05
- Basic logging and error handling
- Cross-platform compatibility fixes