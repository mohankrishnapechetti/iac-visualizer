# IaC Architecture Diagram Generator (MCP-Powered)

An advanced Infrastructure as Code analyzer that leverages **MCP (Model Context Protocol)** architecture and **Claude AI** to automatically generate intelligent architecture diagrams, detect orphaned resources, and provide cost analysis for GitHub Pull Requests.

## 🚀 Features

- **🤖 MCP-Powered AI Analysis**: Uses Claude AI through Model Context Protocol for intelligent infrastructure analysis
- **🔍 Orphaned Resource Detection**: Advanced dependency analysis to find unused/disconnected resources  
- **📊 Complete Infrastructure View**: Analyzes entire repository (not just PR changes) for comprehensive architecture diagrams
- **💰 Intelligent Cost Estimation**: Claude AI provides realistic AWS cost estimates with optimization suggestions
- **🎨 Smart Diagram Generation**: Auto-generates Mermaid diagrams with orphaned resources highlighted in red
- **🛡️ Security Analysis**: AI-powered security review with actionable recommendations
- **🔧 AWS Lambda Serverless**: Deployed as serverless Lambda function with API Gateway
- **📱 Rich GitHub Comments**: Detailed PR comments with diagrams, costs, and cleanup suggestions
- **🚀 Free Image Generation**: Uses Mermaid.ink for zero-cost diagram image hosting

## 📋 Prerequisites

- **AWS Account** with Lambda and API Gateway permissions
- **Terraform** for infrastructure deployment
- **GitHub Personal Access Token** with repo permissions
- **Anthropic Claude API Key** for AI-powered analysis
- Node.js 18+ (for local development)

## 🚀 Quick Start (AWS Lambda Deployment)

1. **Clone and configure**:
```bash
git clone <your-repo>
cd iac-generator
cp .env.example .env
# Edit .env with your API keys and secrets
```

2. **Build and deploy to AWS**:
```bash
./build-lambda.sh
cd terraform
terraform init
terraform apply
```

3. **Get your webhook URL**:
```bash
# After deployment, use the API Gateway URL:
# https://your-api-id.execute-api.us-east-1.amazonaws.com/dev/webhook
```

4. **Setup GitHub webhook**:
   - Go to repository Settings → Webhooks
   - **Payload URL**: Your API Gateway URL from step 3
   - **Content type**: `application/json`  
   - **Secret**: Same as `GITHUB_WEBHOOK_SECRET` in your .env
   - **Events**: Pull requests

## 🔧 Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GITHUB_TOKEN` | ✅ Yes | GitHub Personal Access Token with repo permissions |
| `GITHUB_WEBHOOK_SECRET` | ✅ Yes | Secret for validating webhook payloads |
| `ANTHROPIC_API_KEY` | ✅ Yes | Claude AI API key for intelligent analysis |
| `SLACK_WEBHOOK_URL` | ❌ No | Slack incoming webhook URL |
| `TEAMS_WEBHOOK_URL` | ❌ No | Microsoft Teams webhook URL |

## 🏗️ Complete PR-to-Analysis Flow

### 📋 **Step-by-Step Flow**

1. **🔄 PR Event Triggered**
   ```
   Developer creates/updates PR → GitHub sends webhook → AWS API Gateway → Lambda
   ```

2. **🤖 MCP Tool 1: `analyze_iac_changes`**
   ```
   ✅ Fetch ALL IaC files from target branch (complete infrastructure view)
   ✅ Parse Terraform (.tf), JSON (.tf.json), CDK (.ts/.js), Python (.py) files
   ✅ Build resource dependency graph
   ✅ Detect orphaned resources (no incoming/outgoing dependencies)
   ✅ Extract resource configurations and relationships
   ```

3. **🧠 Claude AI Integration (MCP-Powered)**
   ```
   ✅ Send resource data + orphan analysis to Claude AI API
   ✅ Claude generates intelligent Mermaid diagram with:
      • Resource relationships and data flow
      • Orphaned resources highlighted in RED with dashed borders  
      • AWS cost estimations with regional pricing
      • Security recommendations and optimization tips
   ```

4. **🎨 MCP Tool 2: `generate_architecture_diagram`**
   ```
   ✅ Convert Claude's Mermaid code to visual diagram
   ✅ Upload to Mermaid.ink for free image hosting
   ✅ Generate publicly accessible diagram URL
   ```

5. **💬 MCP Tool 3: `post_pr_comment`**
   ```
   ✅ Format comprehensive PR comment with:
      • Complete infrastructure architecture diagram
      • Resource summary (total vs orphaned vs connected)
      • Cost breakdown with monthly estimates  
      • ⚠️ Orphaned resources section with cleanup suggestions
      • 🔒 Security analysis with actionable recommendations
   ```

### 🧩 **How MCP (Model Context Protocol) Works Here**

**MCP Architecture Pattern:**
```javascript
// MCP-Style Tool 1: Analyze Infrastructure  
const analysisResult = await mcpToolAnalyzeIacChanges({
  repository: 'owner/repo',
  pull_request_number: 123
});

// MCP-Style Tool 2: Generate Diagram
const diagramResult = await mcpToolGenerateArchitectureDiagram({
  mermaid_diagram: analysisResult.mermaid_diagram,
  claude_output: analysisResult.claude_output  
});

// MCP-Style Tool 3: Post Results
const commentResult = await mcpToolPostPrComment({
  repository: 'owner/repo',
  pull_request_number: 123,
  diagram_url: diagramResult.diagram_url
});
```

**🔄 MCP Data Flow:**
```
GitHub Webhook → Lambda Handler → MCP Tools Chain → Claude AI → GitHub Comment
                    ↓
   Tool 1: analyze_iac_changes  (Repository scanning + orphan detection)
                    ↓  
   Tool 2: generate_architecture_diagram  (Claude AI + Mermaid.ink)
                    ↓
   Tool 3: post_pr_comment  (Rich GitHub comment with insights)
```

**🎯 Why MCP Architecture?**
- **🔧 Modular**: Each tool has single responsibility  
- **🔄 Chainable**: Tools pass structured data between each other
- **🛡️ Error Handling**: Each tool has independent error boundaries
- **🧠 AI-First**: Direct integration with Claude AI for intelligent analysis
- **♻️ Reusable**: Tools can be called independently or in sequence

## 📊 Supported Resources

### AWS Resources
- S3 Buckets
- Lambda Functions  
- DynamoDB Tables
- EC2 Instances
- RDS Instances
- VPCs & Security Groups
- IAM Roles
- CloudFront Distributions
- API Gateway

### Diagram Features
- **Resource Relationships**: Automatically infers connections between resources
- **Color Coding**: Different colors for storage, compute, database, network components
- **Cost Annotations**: Shows estimated monthly costs
- **Security Highlights**: Flags security issues in diagrams

## 🔒 Security Analysis

The system scans for common security issues:

- Public S3 buckets
- Overly permissive security groups
- Publicly accessible databases  
- Missing encryption
- Weak IAM policies

## 💰 Cost Estimation

Provides realistic cost estimates based on:
- Instance types and sizes
- Storage allocations
- Data transfer estimates
- Regional pricing (configurable)

## 📈 Example Output

### 🎯 **Actual GitHub PR Comment Example**
```markdown
## 🔧 Complete Infrastructure Architecture (MCP-Powered with Orphan Detection)

### Mermaid Diagram
![Infrastructure Diagram](https://mermaid.ink/img/pako:eNpVkMFOwzAMRf8l8nm...)

```mermaid
graph TD
    A[EC2 Instance] --> B[RDS Database]
    A --> C[S3 Bucket]
    D((Orphaned SQS Queue)):::orphan
    E[Lambda Function] --> A
    
    classDef orphan fill:#ffe6e6,stroke:#ff0000,stroke-width:2px,stroke-dasharray: 5 5;
```

### Resources
| Resource | Type | Purpose | Status |
|----------|------|---------|---------|
| web_server | aws_instance | Web application server | ✅ Connected |
| app_database | aws_rds_instance | Application database | ✅ Connected |
| file_storage | aws_s3_bucket | File storage | ✅ Connected |
| unused_queue | aws_sqs_queue | Message queue | ⚠️ Orphaned |
| processor | aws_lambda_function | Data processor | ✅ Connected |

### Cost Estimation
**Monthly Cost Breakdown:**
- EC2 t3.medium: ~$30.40
- RDS db.t3.micro: ~$12.60  
- S3 storage (10GB): ~$0.25
- Lambda (minimal usage): ~$0.20
- **Total: ~$43.45/month**

### ⚠️ Orphaned Resources Detected:
The following resources appear to be unused and could potentially be removed to reduce costs:

🗂️ **`aws_sqs_queue.unused_queue`** (aws_sqs_queue)
   - File: `terraform/messaging.tf`
   - Reason: No resources reference this resource
   - 💡 *Consider removing if not needed*

### 📊 Resource Summary:
- **Total Resources**: 5
- **Orphaned Resources**: 1
- **Connected Resources**: 4

### Summary
Complete infrastructure analysis showing web application stack with EC2, RDS, S3, and Lambda. Identified 1 orphaned SQS queue that could be removed for cost optimization.

---
🤖 Generated with Claude AI via MCP | [View Details](https://your-api-url.com)
```

## 🎯 **Key Differentiators**

### 🔥 **What Makes This Different**
- **🧠 AI-First Architecture**: Uses Claude AI for intelligent analysis instead of static rules
- **👻 Orphan Detection**: First-of-its-kind dependency analysis to find unused resources  
- **📊 Complete View**: Analyzes entire repo infrastructure, not just PR changes
- **💸 Cost Optimization**: AI suggests actual savings by identifying waste
- **🚀 Serverless**: Zero-maintenance AWS Lambda deployment
- **💰 Cost-Effective**: Free Mermaid.ink hosting vs expensive chart services

### 🔬 **Technical Innovation**
- **MCP Protocol**: Modular tool-based architecture for AI integration
- **Graph Analysis**: Builds resource dependency graphs to detect isolation
- **Multi-Format Support**: Terraform HCL, JSON, CDK TypeScript/JavaScript
- **Zero Dependencies**: No external diagram rendering services required

## 🛠️ **Architecture Details**

### 📁 **Project Structure**
```
iac-generator/
├── aws-lambda-simple-mcp.js     # Main Lambda handler with MCP tools
├── src/
│   ├── integrations/
│   │   └── github-integration.js # GitHub API + repo scanning
│   └── analysis/
│       └── resource-analyzer.js  # Dependency graph + orphan detection  
├── terraform/
│   └── main.tf                  # AWS infrastructure deployment
└── build-lambda.sh             # Serverless packaging script
```

### 🔧 **Customization**

**Add Custom Resource Types:**
```javascript
// In resource-analyzer.js
const iacExtensions = ['.tf', '.tf.json', '.ts', '.js', '.py', '.yaml'];
```

**Extend Orphan Detection:**
```javascript  
// Add new root resource types that shouldn't be flagged as orphaned
const rootResourceTypes = [
  'aws_api_gateway_rest_api',
  'aws_cloudfront_distribution', 
  'your_custom_entry_point'
];
```

**Custom Claude AI Prompts:**
```javascript
// In aws-lambda-simple-mcp.js
system: `You are an expert cloud architect specialized in [YOUR_DOMAIN].
Generate diagrams optimized for [YOUR_USE_CASE]...`
```

## 🧪 **Testing Your Setup**

1. **Health Check**: Visit your API Gateway health endpoint
   ```bash
   curl https://your-api-id.execute-api.us-east-1.amazonaws.com/dev/
   # Should return: {"message": "IaC Generator API is healthy"}
   ```

2. **Test with Sample PR**: Create a PR with `.tf` files in your repository

3. **Check Logs**: Monitor CloudWatch logs at `/aws/lambda/iac-generator-dev`

## 🚨 **Troubleshooting**

| Issue | Solution |
|-------|----------|
| "No IaC files found" | Verify files have `.tf`, `.ts`, `.js`, or `.py` extensions |
| "Claude API error" | Check `ANTHROPIC_API_KEY` is valid and has credits |
| "GitHub webhook failed" | Verify `GITHUB_TOKEN` has repo permissions |
| "Terraform deploy fails" | Ensure AWS credentials are configured |

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/orphan-detection`)  
3. Test with real Terraform files
4. Submit PR with example output

**🎯 Feature Ideas:**
- Support for Azure/GCP resources
- Integration with Terraform Cloud
- Slack/Teams notifications
- Custom cost models per organization

## 📝 License

MIT License - feel free to use in commercial projects.

## 🙏 **Acknowledgments**

- **Anthropic Claude AI** for intelligent infrastructure analysis
- **Mermaid.ink** for free diagram hosting  
- **Model Context Protocol (MCP)** for the tool-based architecture pattern
- **Terraform** for the incredible IaC ecosystem

---

## 🚀 **Ready to Deploy?**

```bash
git clone <this-repo>
cd iac-generator  
cp .env.example .env  # Add your API keys
./build-lambda.sh && cd terraform && terraform apply
```

**Built with 🤖 AI + ☁️ Cloud for the DevOps community**