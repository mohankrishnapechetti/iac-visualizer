# Claude Code Configuration

This file contains configuration and commands for Claude Code to understand and work with this project efficiently.

## Project Overview
This is an Infrastructure as Code (IaC) Architecture Diagram Generator that automatically analyzes Terraform and CDKTF files, generates architecture diagrams, performs security analysis, and estimates costs for infrastructure changes in GitHub Pull Requests.

## Architecture
- **MCP Server**: Model Context Protocol server for tool integration
- **Webhook Server**: HTTP server for GitHub webhook processing  
- **IaC Analyzer**: Parses Terraform, CDKTF, and JSON configurations
- **Diagram Generator**: Creates Mermaid and PlantUML architecture diagrams
- **Security Scanner**: Detects common infrastructure security issues
- **Cost Calculator**: Estimates monthly AWS resource costs
- **GitHub Integration**: Posts rich PR comments with analysis results
- **Notifications**: Sends alerts to Slack, Teams, and Discord

## Key Commands

### Development
```bash
npm run dev              # Start MCP server in watch mode
npm run dev:webhook      # Start webhook server in watch mode
npm run webhook          # Start webhook server on port 8140
node test-analysis.js    # Test analysis with example Terraform file
```

### Production
```bash
npm start               # Start MCP server
npm run webhook         # Start webhook server for GitHub integration
```

### Testing
```bash
npm test                             # Run analysis tests
npm run test:webhook                 # Test webhook functionality
curl http://localhost:8140/health    # Health check
curl http://localhost:8140/          # Status page
```

## File Structure
```
src/
├── server.js                          # MCP server (stdio transport)
├── webhook-server.js                  # HTTP webhook server (port 8140)
├── webhook-mcp-bridge.js              # MCP bridge for webhooks
├── lib/
│   └── index.js                       # Centralized exports
├── handlers/
│   └── lambda-handler.js              # Consolidated AWS Lambda handler
├── analyzers/
│   └── iac-analyzer.js                # IaC parsing, security analysis, and dependency detection
├── generators/
│   └── diagram-generator.js           # Mermaid/PlantUML diagram generation
└── integrations/
    ├── github-integration.js          # GitHub API client
    └── notification-integration.js    # Slack/Teams/Discord notifications
tests/
├── test-analysis.js                   # Analysis testing
├── test-webhook.js                    # Webhook testing
├── test-full-flow.js                  # End-to-end testing
└── test-github-token.js               # GitHub API testing
```

## Environment Variables
```bash
GITHUB_TOKEN=<github_pat>              # Required for GitHub API
GITHUB_WEBHOOK_SECRET=<webhook_secret> # Required for webhook security
IMGUR_CLIENT_ID=<imgur_client>         # Optional for image hosting
SLACK_WEBHOOK_URL=<slack_url>          # Optional for Slack notifications
TEAMS_WEBHOOK_URL=<teams_url>          # Optional for Teams notifications
MCP_SERVER_PORT=8140                   # Webhook server port
```

## Supported File Types
- `.tf` - Terraform configuration files
- `.tf.json` - Terraform JSON configuration
- `.ts` - CDKTF TypeScript files  
- `.js` - CDKTF JavaScript files

## Supported AWS Resources
- S3 Buckets, Lambda Functions, DynamoDB Tables
- EC2 Instances, RDS Databases, VPCs
- Security Groups, IAM Roles, API Gateway
- CloudFront Distributions

## Security Checks
- Public S3 buckets
- Open security groups (0.0.0.0/0)
- Publicly accessible databases
- Missing S3 versioning
- Weak IAM policies

## Cost Estimation
Provides monthly cost estimates for:
- EC2 instances (by type: t3.micro, m5.large, etc.)
- RDS instances (by class: db.t3.micro, etc.) 
- Lambda functions (requests + duration)
- S3 storage and requests
- DynamoDB read/write capacity

## GitHub Integration
Posts rich PR comments with:
- 📦 Resource inventory with emoji icons
- 📊 Architecture diagram (Mermaid/PNG)
- 💰 Monthly cost breakdown table
- 🔒 Security findings with severity levels
- 📱 Team notification links

## Common Issues & Debugging

### Webhook Server Won't Start
- Check if port 8140 is available: `lsof -i :8140`
- Verify environment variables are set
- Check GitHub token permissions

### Diagram Rendering Fails
- Install Mermaid CLI globally: `npm install -g @mermaid-js/mermaid-cli`
- Verify output directory exists: `mkdir -p output`
- Check file permissions

### GitHub API Rate Limits
- Use authenticated token with higher limits
- Implement caching for repeated requests
- Add retry logic with exponential backoff

### Security Analysis False Positives
- Update security rules in `iac-analyzer.js`
- Add resource-specific exceptions
- Tune severity levels

## Extending the System

### Adding New Resource Types
1. Update `costEstimates` in `iac-analyzer.js`
2. Add parsing patterns for the resource type
3. Update emoji mappings in integrations
4. Add security rules if applicable

### Adding New Diagram Types
1. Implement new generator method in `diagram-generator.js`
2. Add rendering support for the format
3. Update tool schema in `server.js`

### Adding New Notification Channels
1. Add new method to `notification-integration.js`  
2. Format message for platform requirements
3. Add webhook URL to environment variables
4. Update `sendAllNotifications` method

## Performance Optimization
- Use caching for repeated file analysis
- Implement background job processing
- Add database for historical analysis
- Optimize diagram rendering pipeline

## Monitoring & Observability
- Health check endpoint: `/health`
- Structured logging throughout codebase
- Error tracking with context
- Performance timing measurements

## Security Considerations
- Webhook signature verification
- Input validation and sanitization  
- Secure credential storage
- Rate limiting per repository
- Read-only file system access