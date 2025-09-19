# System Architecture

## High-Level Flow

```mermaid
graph TD
    A[GitHub PR Event] --> B[MCP Server Webhook Handler]
    B --> C[Fetch Changed IaC Files]
    C --> D[IaC Analyzer]
    D --> E[Extract Resources & Modules]
    D --> F[Security Analysis]
    D --> G[Cost Estimation]
    E --> H[Diagram Generator]
    F --> H
    G --> H
    H --> I[Render Diagram Image]
    I --> J[GitHub Integration]
    J --> K[Post PR Comment]
    K --> L[Notification Services]
    L --> M[Slack/Teams/Discord]
```

## Component Architecture

### Core Components

#### 1. MCP Server (`src/server.js`)
- **Purpose**: Main entry point and orchestrator
- **Responsibilities**: 
  - Handle MCP tool requests
  - Coordinate between different modules
  - Manage tool lifecycle
- **Tools Provided**:
  - `analyze_iac_changes`
  - `generate_architecture_diagram`
  - `post_pr_comment`

#### 2. IaC Analyzer (`src/analyzers/iac-analyzer.js`)
- **Purpose**: Parse and analyze Infrastructure as Code files
- **Supported Formats**:
  - Terraform (.tf)
  - Terraform JSON (.tf.json)
  - CDKTF TypeScript/JavaScript (.ts/.js)
- **Features**:
  - Resource extraction
  - Security vulnerability detection
  - Cost estimation
  - Dependency inference

#### 3. Diagram Generator (`src/generators/diagram-generator.js`)
- **Purpose**: Create visual architecture diagrams
- **Formats**:
  - Mermaid (primary)
  - PlantUML (optional)
- **Features**:
  - Automatic relationship inference
  - Color-coded resource types
  - PNG/SVG rendering
  - Styling and themes

#### 4. GitHub Integration (`src/integrations/github-integration.js`)
- **Purpose**: Interface with GitHub API
- **Features**:
  - Fetch PR file contents
  - Post/update PR comments
  - Upload images to Gists
  - Handle webhook events
  - Image hosting (Imgur fallback)

#### 5. Notification Integration (`src/integrations/notification-integration.js`)
- **Purpose**: Send notifications to team channels
- **Platforms**:
  - Slack (rich formatting)
  - Microsoft Teams (cards)
  - Discord (embeds)
- **Features**:
  - Customizable message templates
  - Security alerts
  - Cost summaries

## Data Flow

### 1. Trigger Phase
```
GitHub PR Event → Webhook → MCP Server
```
- GitHub webhook sends PR payload
- Server validates event type and action
- Filters for IaC file changes

### 2. Analysis Phase
```
File Fetching → Parsing → Analysis → Extraction
```
- Fetch changed files from GitHub API
- Parse different IaC formats
- Extract resources and configurations
- Run security and cost analysis

### 3. Generation Phase
```
Resource Data → Diagram Code → Image Rendering
```
- Convert resources to diagram syntax
- Apply styling and relationships
- Render to PNG/SVG using CLI tools

### 4. Integration Phase
```
Results → GitHub Comment → Notifications
```
- Format results for GitHub markdown
- Post/update PR comment
- Send team notifications

## Security Model

### Input Validation
- Webhook signature verification
- File type validation
- Content size limits
- Malicious pattern detection

### Analysis Security
- Read-only file access
- Sandboxed parsing
- No code execution
- Safe regex patterns

### API Security  
- Token-based authentication
- Rate limiting
- Error handling without data leakage
- Secure credential storage

## Extensibility Points

### 1. New IaC Formats
Add parsers in `IacAnalyzer`:
```javascript
analyzePulumiFile(content, filePath) {
  // Custom parsing logic
}
```

### 2. Custom Resources
Extend resource mappings:
```javascript
this.costEstimates['custom_resource'] = { monthly: 25.00 };
```

### 3. Security Rules
Add new security checks:
```javascript
case 'aws_custom_service':
  // Custom security validation
  break;
```

### 4. Diagram Formats
Add new renderers:
```javascript
generateD2Diagram(resources) {
  // D2 diagram generation
}
```

### 5. Notification Channels
Add new services:
```javascript
async sendSlashCommandNotification(data) {
  // Custom integration
}
```

## Performance Considerations

### Caching Strategy
- Parsed resource cache (1 hour TTL)
- Rendered diagram cache (24 hours)
- Cost estimation cache (weekly)

### Resource Optimization
- Streaming file processing
- Parallel API calls
- Background image rendering
- Cleanup old artifacts

### Scalability
- Stateless design
- Horizontal scaling ready
- Rate limiting per repository
- Queue-based processing option

## Monitoring & Observability

### Metrics
- Analysis success/failure rates
- Diagram generation time
- API response times
- Webhook delivery success

### Logging
- Structured JSON logs
- Error tracking with context
- Performance timing
- Security event logging

### Health Checks
- MCP server health endpoint
- External service connectivity
- GitHub API rate limits
- Disk space monitoring

## Deployment Architecture

### Development
```
Local Node.js → ngrok tunnel → GitHub webhook
```

### Production
```
GitHub → Load Balancer → MCP Server → Background Workers
                    ↓
                File Storage ← Image Renderer
```

### High Availability
- Multiple server instances
- Redis for session state
- Database for analysis history
- S3 for diagram storage