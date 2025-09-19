#!/usr/bin/env node

import http from 'http';
import crypto from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

import { IacAnalyzer } from './analyzers/iac-analyzer.js';
import { DiagramGenerator } from './generators/diagram-generator.js';
import { GithubIntegration } from './integrations/github-integration.js';
import { NotificationIntegration } from './integrations/notification-integration.js';

class WebhookServer {
  constructor() {
    this.port = process.env.MCP_SERVER_PORT || 8124;
    this.webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;
    
    this.iacAnalyzer = new IacAnalyzer();
    this.diagramGenerator = new DiagramGenerator();
    this.githubIntegration = new GithubIntegration();
    this.notifications = new NotificationIntegration();

    this.server = http.createServer(this.handleRequest.bind(this));
  }

  async handleRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-GitHub-Event, X-Hub-Signature-256');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        await this.handleHealthCheck(req, res);
      } else if (req.method === 'POST' && url.pathname === '/webhook') {
        await this.handleWebhook(req, res);
      } else if (req.method === 'GET' && url.pathname === '/') {
        await this.handleRoot(req, res);
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not Found' }));
      }
    } catch (error) {
      console.error('Request handling error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal Server Error' }));
    }
  }

  async handleHealthCheck(req, res) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'healthy', 
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }));
  }

  async handleRoot(req, res) {
    const html = `
<!DOCTYPE html>
<html>
<head>
    <title>IaC Generator Webhook Server</title>
    <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
        .header { text-align: center; margin-bottom: 40px; }
        .status { background: #e8f5e8; padding: 15px; border-radius: 5px; margin: 20px 0; }
        .endpoint { background: #f5f5f5; padding: 10px; border-radius: 3px; font-family: monospace; }
        .section { margin: 30px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🔧 IaC Generator Webhook Server</h1>
        <p>Infrastructure as Code Architecture Diagram Generator</p>
    </div>
    
    <div class="status">
        <strong>✅ Server Status:</strong> Running on port ${this.port}
    </div>
    
    <div class="section">
        <h2>GitHub Webhook Configuration</h2>
        <p>Configure your GitHub repository webhook with:</p>
        <div class="endpoint">POST ${req.headers.host}/webhook</div>
        <ul>
            <li>Content type: <code>application/json</code></li>
            <li>Events: <code>Pull requests</code></li>
            <li>Secret: Configure in environment variables</li>
        </ul>
    </div>
    
    <div class="section">
        <h2>Health Check</h2>
        <div class="endpoint">GET ${req.headers.host}/health</div>
    </div>
    
    <div class="section">
        <h2>Features</h2>
        <ul>
            <li>🔍 Automatic IaC file detection</li>
            <li>📊 Architecture diagram generation</li>
            <li>💰 Cost estimation</li>
            <li>🔒 Security analysis</li>
            <li>📱 Team notifications</li>
        </ul>
    </div>
</body>
</html>
    `;
    
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  }

  async handleWebhook(req, res) {
    let body = '';
    
    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', async () => {
      try {
        // Verify GitHub signature
        if (this.webhookSecret && !this.verifyGitHubSignature(req.headers, body)) {
          console.error('Invalid GitHub signature');
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Unauthorized' }));
          return;
        }

        const eventType = req.headers['x-github-event'];
        const payload = JSON.parse(body);

        console.log(`Received ${eventType} event for ${payload.repository?.full_name}`);

        // Process the webhook event
        const result = await this.githubIntegration.processWebhookEvent(eventType, payload);
        
        if (!result.processed) {
          console.log(`Skipping event: ${result.reason}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Event ignored', reason: result.reason }));
          return;
        }

        // Process the IaC analysis
        await this.processIacAnalysis(result);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Webhook processed successfully' }));

      } catch (error) {
        console.error('Webhook processing error:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Webhook processing failed' }));
      }
    });
  }

  verifyGitHubSignature(headers, body) {
    const signature = headers['x-hub-signature-256'];
    if (!signature) return false;

    const expectedSignature = 'sha256=' + crypto
      .createHmac('sha256', this.webhookSecret)
      .update(body, 'utf8')
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  async processIacAnalysis(webhookResult) {
    const { repository, pull_request_number, changed_files } = webhookResult;

    try {
      console.log('🔍 Starting IaC analysis...');

      // Fetch file contents
      const fileContents = await this.githubIntegration.fetchFileContents(
        repository,
        pull_request_number,
        changed_files
      );

      // Analyze IaC files
      const analysis = await this.iacAnalyzer.analyzeFiles(fileContents);
      
      if (analysis.resources.length === 0) {
        console.log('No resources found to analyze');
        return;
      }

      console.log(`Found ${analysis.resources.length} resources`);

      // Generate diagram
      const diagram = await this.diagramGenerator.generateDiagram(analysis.resources, 'mermaid');
      const renderedImagePath = await this.diagramGenerator.renderDiagram(diagram, 'mermaid');

      // Upload diagram image
      let diagramUrl;
      try {
        diagramUrl = await this.githubIntegration.uploadImageToImgur(renderedImagePath);
      } catch (error) {
        console.warn('Imgur upload failed, using Gist fallback:', error.message);
        diagramUrl = await this.githubIntegration.createGist({
          'diagram.mmd': diagram,
        }, 'Infrastructure Diagram');
      }

      // Get PR details for notifications
      const prDetails = await this.githubIntegration.getPullRequestDetails(repository, pull_request_number);

      // Post GitHub comment
      const comment = this.formatPrComment(analysis, diagramUrl);
      await this.githubIntegration.postComment(repository, pull_request_number, comment);

      console.log('✅ Posted GitHub comment');

      // Send notifications
      const notificationData = {
        repository,
        pull_request_number,
        title: prDetails.title,
        author: prDetails.author,
        pr_url: `https://github.com/${repository}/pull/${pull_request_number}`,
      };

      await this.notifications.sendAllNotifications(analysis, notificationData);

      console.log('🎉 Analysis complete!');

      // Cleanup
      try {
        await fs.unlink(renderedImagePath);
      } catch (error) {
        console.warn('Failed to cleanup image file:', error.message);
      }

    } catch (error) {
      console.error('Analysis processing failed:', error);
      
      // Post error comment
      const errorComment = `## ❌ IaC Analysis Failed
      
Sorry, there was an error analyzing the infrastructure changes:

\`\`\`
${error.message}
\`\`\`

Please check the server logs for more details.

---
*Generated by IaC Architecture Generator*`;

      try {
        await this.githubIntegration.postComment(repository, pull_request_number, errorComment);
      } catch (commentError) {
        console.error('Failed to post error comment:', commentError);
      }
    }
  }

  formatPrComment(analysis, diagramUrl) {
    const { resources, cost_estimate, security_findings } = analysis;
    
    let comment = '## 🔧 Infrastructure Preview\n\n';
    
    if (resources && resources.length > 0) {
      comment += '### Resources Affected:\n\n';
      resources.forEach(resource => {
        const emoji = this.getResourceEmoji(resource.type);
        comment += `${emoji} \`${resource.type}.${resource.name}\`\n`;
      });
      comment += '\n';
    }

    if (diagramUrl) {
      comment += '### Architecture Diagram:\n\n';
      if (diagramUrl.includes('imgur.com')) {
        comment += `![Infrastructure Diagram](${diagramUrl})\n\n`;
      } else {
        comment += `[📊 View Architecture Diagram](${diagramUrl})\n\n`;
      }
    }

    if (cost_estimate) {
      comment += '### 💰 Cost Estimate:\n\n';
      comment += `**Monthly Cost**: ~$${cost_estimate.monthly_total}\n\n`;
      comment += '| Resource | Type | Estimated Cost |\n';
      comment += '|----------|------|----------------|\n';
      cost_estimate.resources.forEach(resource => {
        comment += `| ${resource.name} | ${resource.type} | $${resource.monthly_cost} |\n`;
      });
      comment += '\n';
    }

    if (security_findings && security_findings.length > 0) {
      comment += '### 🔒 Security Review:\n\n';
      security_findings.forEach(finding => {
        const severity = finding.severity === 'high' ? '🔴' : finding.severity === 'medium' ? '🟡' : '🔵';
        comment += `${severity} **${finding.title}**: ${finding.description}\n`;
      });
      comment += '\n';
    }

    comment += '---\n';
    comment += '*Generated by IaC Architecture Generator*';

    return comment;
  }

  getResourceEmoji(resourceType) {
    const emojiMap = {
      'aws_s3_bucket': '🪣',
      'aws_lambda_function': '⚡',
      'aws_dynamodb_table': '🗄️',
      'aws_ec2_instance': '🖥️',
      'aws_rds_instance': '🗃️',
      'aws_vpc': '🌐',
      'aws_security_group': '🔒',
      'aws_iam_role': '👤',
      'aws_cloudfront_distribution': '🌍',
      'aws_api_gateway': '🚪',
    };
    return emojiMap[resourceType] || '📦';
  }

  start() {
    this.server.listen(this.port, () => {
      console.log(`🚀 Webhook server running on port ${this.port}`);
      console.log(`📡 GitHub webhook URL: http://localhost:${this.port}/webhook`);
      console.log(`🏥 Health check: http://localhost:${this.port}/health`);
      console.log(`📄 Status page: http://localhost:${this.port}/`);
    });
  }
}

const server = new WebhookServer();
server.start();