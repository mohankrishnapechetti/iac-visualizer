# Source Code Structure

This directory contains the main source code organized into logical modules:

## Directories

- **`lib/`** - Centralized exports and shared utilities
- **`handlers/`** - AWS Lambda and request handlers
- **`analyzers/`** - Infrastructure analysis and dependency detection
- **`generators/`** - Diagram generation (Mermaid, PlantUML)
- **`integrations/`** - External service integrations (GitHub, Slack, etc.)

## Entry Points

- **`server.js`** - MCP server for Claude integration
- **`webhook-server.js`** - HTTP webhook server
- **`webhook-mcp-bridge.js`** - MCP bridge for webhook processing

## Usage

Import components from the centralized lib index:

```javascript
import { IacAnalyzer, DiagramGenerator, GithubIntegration } from './lib/index.js';
```

This ensures consistent imports and easier refactoring.