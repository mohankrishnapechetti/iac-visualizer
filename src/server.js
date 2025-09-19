#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';

import { IacAnalyzer } from './analyzers/iac-analyzer.js';
import { DiagramGenerator } from './generators/diagram-generator.js';
import { GithubIntegration } from './integrations/github-integration.js';

export class IacGeneratorServer {
  constructor() {
    this.server = new Server(
      {
        name: 'iac-generator',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.iacAnalyzer = new IacAnalyzer();
    this.diagramGenerator = new DiagramGenerator();
    this.githubIntegration = new GithubIntegration();

    this.setupToolHandlers();
  }

  setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'analyze_iac_changes',
            description: 'Analyze Infrastructure as Code changes from GitHub PR',
            inputSchema: {
              type: 'object',
              properties: {
                repository: {
                  type: 'string',
                  description: 'GitHub repository (owner/repo)',
                },
                pull_request_number: {
                  type: 'number',
                  description: 'Pull request number',
                },
                changed_files: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of changed file paths',
                },
              },
              required: ['repository', 'pull_request_number', 'changed_files'],
            },
          },
          {
            name: 'generate_architecture_diagram',
            description: 'Generate architecture diagram from IaC resources',
            inputSchema: {
              type: 'object',
              properties: {
                resources: {
                  type: 'array',
                  description: 'Extracted IaC resources',
                },
                diagram_type: {
                  type: 'string',
                  enum: ['mermaid', 'plantuml'],
                  default: 'mermaid',
                },
              },
              required: ['resources'],
            },
          },
          {
            name: 'post_pr_comment',
            description: 'Post analysis results as GitHub PR comment',
            inputSchema: {
              type: 'object',
              properties: {
                repository: { type: 'string' },
                pull_request_number: { type: 'number' },
                diagram_url: { type: 'string' },
                analysis_summary: { type: 'object' },
              },
              required: ['repository', 'pull_request_number', 'analysis_summary'],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'analyze_iac_changes':
            return await this.handleAnalyzeIacChanges(args);
          
          case 'generate_architecture_diagram':
            return await this.handleGenerateDiagram(args);
          
          case 'post_pr_comment':
            return await this.handlePostPrComment(args);
          
          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        throw new McpError(
          ErrorCode.InternalError,
          `Error executing ${name}: ${error.message}`
        );
      }
    });
  }

  async handleAnalyzeIacChanges({ repository, pull_request_number, changed_files }) {
    const iacFiles = changed_files.filter(file => 
      file.endsWith('.tf') || 
      file.endsWith('.ts') || 
      file.endsWith('.py') ||
      file.match(/\.tf\.json$/)
    );

    if (iacFiles.length === 0) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            message: 'No Infrastructure as Code files detected in changes',
            analyzed_files: [],
            resources: [],
          }),
        }],
      };
    }

    const fileContents = await this.githubIntegration.fetchFileContents(
      repository, 
      pull_request_number, 
      iacFiles
    );

    const analysis = await this.iacAnalyzer.analyzeFiles(fileContents);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          analyzed_files: iacFiles,
          resources: analysis.resources,
          modules: analysis.modules,
          providers: analysis.providers,
          cost_estimate: analysis.costEstimate,
          security_findings: analysis.securityFindings,
        }),
      }],
    };
  }

  async handleGenerateDiagram({ resources, diagram_type = 'mermaid' }) {
    const diagram = await this.diagramGenerator.generateDiagram(resources, diagram_type);
    const renderedImage = await this.diagramGenerator.renderDiagram(diagram, diagram_type);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          diagram_code: diagram,
          rendered_image_path: renderedImage,
        }),
      }],
    };
  }

  async handlePostPrComment({ repository, pull_request_number, diagram_url, analysis_summary }) {
    const comment = this.formatPrComment(analysis_summary, diagram_url);
    const result = await this.githubIntegration.postComment(
      repository, 
      pull_request_number, 
      comment
    );

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          comment_posted: true,
          comment_url: result.html_url,
        }),
      }],
    };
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
      comment += `![Infrastructure Diagram](${diagramUrl})\n\n`;
    }

    if (cost_estimate) {
      comment += '### Cost Estimate:\n\n';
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

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('IaC Generator MCP server running on stdio');
  }
}

const server = new IacGeneratorServer();
server.run().catch(console.error);