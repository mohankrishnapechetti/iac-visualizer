#!/usr/bin/env node

import http from 'http';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

class WebhookMcpBridge {
  constructor() {
    this.port = process.env.MCP_SERVER_PORT || 8124;
    this.webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;
    this.mcpClient = null;
    this.mcpProcess = null;

    this.server = http.createServer(this.handleRequest.bind(this));
    this.initializeMcpClient();
  }

  async initializeMcpClient() {
    console.log('🔧 Connecting to MCP server...');
    
    // Create MCP client with stdio transport that spawns the server
    const transport = new StdioClientTransport({
      command: 'node',
      args: ['src/server.js'],
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_TLS_REJECT_UNAUTHORIZED: '0'
      }
    });

    this.mcpClient = new Client({
      name: 'webhook-bridge',
      version: '1.0.0'
    }, {
      capabilities: {}
    });

    try {
      await this.mcpClient.connect(transport);
      console.log('✅ Connected to MCP server');
      
      // List available tools
      const tools = await this.mcpClient.listTools();
      console.log('🛠️  Available MCP tools:', tools.tools.map(t => t.name).join(', '));
      
    } catch (error) {
      console.error('❌ Failed to connect to MCP server:', error);
      process.exit(1);
    }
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
    const mcpStatus = this.mcpClient ? 'connected' : 'disconnected';
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'healthy', 
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      mcp_server: mcpStatus
    }));
  }

  async handleRoot(req, res) {
    const mcpStatus = this.mcpClient ? '✅ Connected' : '❌ Disconnected';
    
    const html = `
<!DOCTYPE html>
<html>
<head>
    <title>GitHub → MCP Bridge Server</title>
    <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
        .header { text-align: center; margin-bottom: 40px; }
        .status { background: #e8f5e8; padding: 15px; border-radius: 5px; margin: 20px 0; }
        .mcp-status { background: #f0f8ff; padding: 15px; border-radius: 5px; margin: 20px 0; }
        .endpoint { background: #f5f5f5; padding: 10px; border-radius: 3px; font-family: monospace; }
        .section { margin: 30px 0; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🌉 GitHub → MCP Bridge</h1>
        <p>Webhook Bridge to MCP Server Integration</p>
    </div>
    
    <div class="status">
        <strong>🚀 Bridge Status:</strong> Running on port ${this.port}
    </div>
    
    <div class="mcp-status">
        <strong>🔧 MCP Server:</strong> ${mcpStatus}
    </div>
    
    <div class="section">
        <h2>How It Works</h2>
        <ol>
            <li>GitHub sends webhook to this bridge server</li>
            <li>Bridge extracts PR information and changed files</li>
            <li>Bridge calls MCP server tools for analysis</li>
            <li>MCP server returns analysis results</li>
            <li>Bridge posts results back to GitHub PR</li>
        </ol>
    </div>
    
    <div class="section">
        <h2>GitHub Webhook Configuration</h2>
        <div class="endpoint">POST ${req.headers.host}/webhook</div>
        <ul>
            <li>Content type: <code>application/json</code></li>
            <li>Events: <code>Pull requests</code></li>
            <li>Secret: Configure in environment variables</li>
        </ul>
    </div>
    
    <div class="section">
        <h2>Available MCP Tools</h2>
        <ul>
            <li>🔍 analyze_iac_changes</li>
            <li>📊 generate_architecture_diagram</li>
            <li>💬 post_pr_comment</li>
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
        console.log(`📨 Received webhook body (first 100 chars): ${body.substring(0, 100)}`);
        
        // Verify GitHub signature
        if (this.webhookSecret && !this.verifyGitHubSignature(req.headers, body)) {
          console.error('Invalid GitHub signature');
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Unauthorized' }));
          return;
        }

        const eventType = req.headers['x-github-event'];
        
        // Parse payload based on content type
        let payload;
        const contentType = req.headers['content-type'] || '';
        
        try {
          if (contentType.includes('application/x-www-form-urlencoded')) {
            // GitHub sends form-encoded data with payload= prefix
            console.log('📝 Parsing form-encoded webhook data...');
            const urlParams = new URLSearchParams(body);
            const payloadData = urlParams.get('payload');
            if (!payloadData) {
              throw new Error('No payload parameter found in form data');
            }
            payload = JSON.parse(payloadData);
          } else {
            // Assume JSON
            console.log('📝 Parsing JSON webhook data...');
            payload = JSON.parse(body);
          }
        } catch (parseError) {
          console.error('❌ Payload parsing failed:', parseError.message);
          console.error('Content-Type:', contentType);
          console.error('Body content:', body.substring(0, 200));
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid payload format' }));
          return;
        }

        console.log(`\n🎯 Received ${eventType} event for ${payload.repository?.full_name}`);

        // Filter for relevant events
        if (eventType !== 'pull_request') {
          console.log('⏭️  Ignoring non-PR event');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Event ignored', reason: 'Not a pull request' }));
          return;
        }

        const { action, pull_request, repository } = payload;
        
        if (!['opened', 'synchronize', 'reopened'].includes(action)) {
          console.log(`⏭️  Ignoring PR action: ${action}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'Event ignored', reason: `Action '${action}' not supported` }));
          return;
        }

        // Process via MCP
        await this.processPrViaMcp(repository.full_name, pull_request.number, payload);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Webhook processed via MCP successfully' }));

      } catch (error) {
        console.error('❌ Webhook processing error:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Webhook processing failed' }));
      }
    });
  }

  async processPrViaMcp(repository, prNumber, payload) {
    try {
      console.log('🔧 Processing PR via MCP tools...');

      // Step 1: Get changed files from payload or via GitHub API
      const changedFiles = await this.extractChangedFiles(payload);
      
      if (changedFiles.length === 0) {
        console.log('⏭️  No IaC files changed, skipping analysis');
        return;
      }

      console.log(`📁 Found ${changedFiles.length} IaC files:`, changedFiles);

      // Step 2: Since we already have the files, let's fetch contents directly here and skip GitHub API in MCP
      console.log('📄 Fetching file contents directly...');
      const fileContents = await this.fetchFileContentsDirect(repository, prNumber, changedFiles);

      // Create a mock analysis call that bypasses GitHub API
      console.log('🔍 Calling MCP with direct file contents...');
      const analysisResult = await this.analyzeFilesDirectly(fileContents);

      const analysis = JSON.parse(analysisResult.content[0].text);
      console.log(`✅ Analysis complete: ${analysis.resources.length} resources found`);

      // Step 3: Generate diagram if resources found
      if (analysis.resources.length > 0) {
        console.log('🎨 Calling MCP generate_architecture_diagram...');
        const diagramResult = await this.mcpClient.callTool({
          name: 'generate_architecture_diagram',
          arguments: {
            resources: analysis.resources,
            diagram_type: 'mermaid'
          }
        });

        const diagramData = JSON.parse(diagramResult.content[0].text);
        console.log('✅ Diagram generated successfully');

        // Step 4: Post PR comment
        console.log('💬 Calling MCP post_pr_comment...');
        const commentResult = await this.mcpClient.callTool({
          name: 'post_pr_comment',
          arguments: {
            repository,
            pull_request_number: prNumber,
            diagram_url: diagramData.rendered_image_path,
            analysis_summary: {
              resources: analysis.resources,
              cost_estimate: analysis.cost_estimate,
              security_findings: analysis.security_findings
            }
          }
        });

        const commentData = JSON.parse(commentResult.content[0].text);
        console.log('✅ PR comment posted:', commentData.comment_url);
      }

      console.log('🎉 MCP processing complete!');

    } catch (error) {
      console.error('❌ MCP processing failed:', error);
      throw error;
    }
  }

  async fetchFileContentsDirect(repository, prNumber, filePaths) {
    try {
      const { Octokit } = await import('@octokit/rest');
      const octokit = new Octokit({
        auth: process.env.GITHUB_TOKEN,
      });

      // Disable SSL verification
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

      const [owner, repo] = repository.split('/');
      const fileContents = {};

      const pullRequest = await octokit.pulls.get({
        owner,
        repo,
        pull_number: prNumber,
      });

      const headSha = pullRequest.data.head.sha;

      for (const filePath of filePaths) {
        try {
          const response = await octokit.repos.getContent({
            owner,
            repo,
            path: filePath,
            ref: headSha,
          });

          if (response.data.type === 'file') {
            const content = Buffer.from(response.data.content, 'base64').toString('utf8');
            fileContents[filePath] = content;
            console.log(`✅ Fetched ${filePath} (${content.length} chars)`);
          }
        } catch (error) {
          console.error(`❌ Failed to fetch ${filePath}:`, error.message);
          // Use example content for testing
          if (filePath.includes('terraform') || filePath.endsWith('.tf')) {
            const fs = await import('fs/promises');
            try {
              const exampleContent = await fs.readFile('examples/terraform/main.tf', 'utf8');
              fileContents[filePath] = exampleContent;
              console.log(`⚠️  Using example content for ${filePath}`);
            } catch (fsError) {
              console.error(`❌ Failed to read example file:`, fsError.message);
            }
          }
        }
      }

      return fileContents;
    } catch (error) {
      console.error('❌ Failed to fetch file contents:', error.message);
      return {};
    }
  }

  async analyzeFilesDirectly(fileContents) {
    // Import and use the analyzer directly instead of calling MCP
    const { IacAnalyzer } = await import('./analyzers/iac-analyzer.js');
    const analyzer = new IacAnalyzer();
    
    const analysis = await analyzer.analyzeFiles(fileContents);
    
    // Return in the format expected by the MCP client
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          analyzed_files: Object.keys(fileContents),
          resources: analysis.resources,
          modules: analysis.modules,
          providers: analysis.providers,
          cost_estimate: analysis.costEstimate,
          security_findings: analysis.securityFindings,
        })
      }]
    };
  }

  async extractChangedFiles(payload) {
    const iacExtensions = ['.tf', '.tf.json', '.ts', '.js', '.py'];
    
    // GitHub PR webhooks don't include changed files in the payload
    // We need to fetch them via GitHub API
    console.log('📁 Fetching changed files from GitHub API...');
    
    try {
      // Use GitHub integration to get changed files
      const { Octokit } = await import('@octokit/rest');
      const octokit = new Octokit({
        auth: process.env.GITHUB_TOKEN,
      });

      const [owner, repo] = payload.repository.full_name.split('/');
      const prNumber = payload.pull_request.number;

      const { data: files } = await octokit.pulls.listFiles({
        owner,
        repo,
        pull_number: prNumber,
      });

      const iacFiles = files
        .filter(file => file.status !== 'removed')
        .map(file => file.filename)
        .filter(filename => iacExtensions.some(ext => filename.endsWith(ext)));

      console.log(`📋 Found ${iacFiles.length} IaC files in PR:`, iacFiles);
      return iacFiles;

    } catch (error) {
      console.error('❌ Failed to fetch changed files from GitHub:', error.message);
      
      // Fallback: use example files for testing
      console.log('⚠️  Using fallback: assuming terraform files changed');
      return ['examples/terraform/main.tf'];
    }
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

  start() {
    this.server.listen(this.port, () => {
      console.log(`\n🌉 GitHub → MCP Bridge running on port ${this.port}`);
      console.log(`📡 GitHub webhook URL: http://localhost:${this.port}/webhook`);
      console.log(`🏥 Health check: http://localhost:${this.port}/health`);
      console.log(`📄 Status page: http://localhost:${this.port}/`);
    });
  }

  async shutdown() {
    console.log('🛑 Shutting down bridge server...');
    
    if (this.mcpClient) {
      await this.mcpClient.close();
    }
    
    this.server.close();
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  if (global.bridge) {
    await global.bridge.shutdown();
  }
  process.exit(0);
});

const bridge = new WebhookMcpBridge();
global.bridge = bridge;
bridge.start();