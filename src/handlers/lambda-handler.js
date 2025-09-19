import crypto from 'crypto';
import { IacAnalyzer, DiagramGenerator, GithubIntegration, NotificationIntegration } from '../lib/index.js';

export const handler = async (event, context) => {
  console.log('🚀 Lambda Handler invoked');
  
  try {
    if (event.httpMethod === 'GET' && (event.path === '/' || event.path === '')) {
      return {
        statusCode: 200,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          message: 'IaC Generator Lambda is healthy',
          timestamp: new Date().toISOString(),
          version: '1.0.0'
        })
      };
    }

    if (event.httpMethod === 'POST' && event.path === '/webhook') {
      return await processWebhook(event, context);
    }

    return {
      statusCode: 404,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Not Found' })
    };

  } catch (error) {
    console.error('❌ Handler error:', error);
    
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: 'Internal server error',
        message: error.message,
        timestamp: new Date().toISOString()
      })
    };
  }
};

async function processWebhook(event, context) {
  console.log('🎯 Processing webhook...');

  try {
    const body = event.body;
    const headers = event.headers || {};

    if (!verifyGitHubSignature(headers, body, process.env.GITHUB_WEBHOOK_SECRET)) {
      return {
        statusCode: 401,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    let payload;
    const contentType = headers['content-type'] || headers['Content-Type'] || '';
    
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const urlParams = new URLSearchParams(body);
      payload = JSON.parse(urlParams.get('payload'));
    } else {
      payload = JSON.parse(body);
    }

    const eventType = headers['x-github-event'] || headers['X-GitHub-Event'];
    
    if (eventType !== 'pull_request') {
      return {
        statusCode: 200,
        body: JSON.stringify({ message: 'Event ignored', reason: 'Not a pull request' })
      };
    }

    const { action, pull_request, repository } = payload;
    
    if (!['opened', 'synchronize', 'reopened'].includes(action)) {
      return {
        statusCode: 200,
        body: JSON.stringify({ message: 'Event ignored', reason: `Action '${action}' not supported` })
      };
    }

    await processPullRequest(repository.full_name, pull_request.number, payload);
    
    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'Webhook processed successfully' })
    };

  } catch (error) {
    console.error('❌ Webhook processing error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        error: 'Webhook processing failed',
        message: error.message 
      })
    };
  }
}

async function processPullRequest(repository, prNumber, payload) {
  const analyzer = new IacAnalyzer();
  const diagramGenerator = new DiagramGenerator();
  const github = new GithubIntegration();
  const notifications = new NotificationIntegration();
  
  try {
    console.log(`🔍 Processing PR #${prNumber} in ${repository}`);
    
    const allIacFiles = await github.getAllIacFiles(repository, prNumber);
    
    if (allIacFiles.length === 0) {
      console.log('⏭️  No IaC files found');
      return;
    }
    
    console.log(`📁 Found ${allIacFiles.length} IaC files:`, allIacFiles.map(f => f.path));
    
    const fileContents = await github.fetchAllFileContents(repository, prNumber, allIacFiles);
    
    const analysis = await analyzer.analyzeFiles(fileContents);
    
    if (analysis.resources.length === 0) {
      console.log('⏭️  No resources found to analyze');
      return;
    }
    
    console.log(`✅ Found ${analysis.resources.length} resources`);
    
    const diagram = await diagramGenerator.generateDiagram(analysis.resources, 'mermaid');
    
    let diagramUrl;
    try {
      diagramUrl = await uploadDiagramToS3(diagram, `${repository}-pr-${prNumber}`);
    } catch (error) {
      console.warn('S3 upload failed, using GitHub Gist:', error.message);
      diagramUrl = await github.createGist({
        'diagram.mmd': diagram,
      }, `Infrastructure Diagram - PR #${prNumber}`);
    }
    
    const comment = formatPrComment(analysis, diagramUrl);
    await github.postComment(repository, prNumber, comment);
    
    const prDetails = await github.getPullRequestDetails(repository, prNumber);
    const notificationData = {
      repository,
      pull_request_number: prNumber,
      title: prDetails.title,
      author: prDetails.author,
      pr_url: `https://github.com/${repository}/pull/${prNumber}`,
    };
    
    await notifications.sendAllNotifications(analysis, notificationData);
    
    console.log('🎉 Processing complete!');
    
  } catch (error) {
    console.error('❌ Processing failed:', error);
    throw error;
  }
}

async function uploadDiagramToS3(diagram, key) {
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  
  const s3Client = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });
  const bucketName = process.env.DIAGRAM_BUCKET;
  
  if (!bucketName) {
    throw new Error('DIAGRAM_BUCKET not configured');
  }
  
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: `diagrams/${key}-${Date.now()}.mmd`,
    Body: diagram,
    ContentType: 'text/plain',
    CacheControl: 'max-age=86400'
  });
  
  await s3Client.send(command);
  
  return `https://${bucketName}.s3.amazonaws.com/diagrams/${key}-${Date.now()}.mmd`;
}

function formatPrComment(analysis, diagramUrl) {
  const { resources, costEstimate, securityFindings, resourceAnalysis } = analysis;
  
  let comment = '## 🔧 Infrastructure Preview\n\n';
  
  if (resources && resources.length > 0) {
    comment += '### Resources Affected:\n\n';
    resources.forEach(resource => {
      const emoji = getResourceEmoji(resource.type);
      comment += `${emoji} \`${resource.type}.${resource.name}\`\n`;
    });
    comment += '\n';
  }

  if (diagramUrl) {
    comment += '### Architecture Diagram:\n\n';
    comment += `[📊 View Architecture Diagram](${diagramUrl})\n\n`;
  }

  if (costEstimate) {
    comment += '### 💰 Cost Estimate:\n\n';
    comment += `**Monthly Cost**: ~$${costEstimate.monthly_total}\n\n`;
    comment += '| Resource | Type | Estimated Cost |\n';
    comment += '|----------|------|----------------|\n';
    costEstimate.resources.forEach(resource => {
      comment += `| ${resource.name} | ${resource.type} | $${resource.monthly_cost} |\n`;
    });
    comment += '\n';
  }

  if (securityFindings && securityFindings.length > 0) {
    comment += '### 🔒 Security Review:\n\n';
    securityFindings.forEach(finding => {
      const severity = finding.severity === 'high' ? '🔴' : finding.severity === 'medium' ? '🟡' : '🔵';
      comment += `${severity} **${finding.title}**: ${finding.description}\n`;
    });
    comment += '\n';
  }

  if (resourceAnalysis && resourceAnalysis.orphanedResources.length > 0) {
    comment += '### ⚠️  Orphaned Resources:\n\n';
    resourceAnalysis.orphanedResources.forEach(orphan => {
      const emoji = getResourceEmoji(orphan.type);
      comment += `${emoji} **\`${orphan.id}\`** - ${orphan.reason}\n`;
    });
    comment += '\n';
  }

  comment += '---\n';
  comment += '*Generated by IaC Architecture Generator*';

  return comment;
}

function getResourceEmoji(resourceType) {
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

function verifyGitHubSignature(headers, body, secret) {
  if (!secret) return true;
  
  const signature = headers['x-hub-signature-256'] || headers['X-Hub-Signature-256'];
  if (!signature) return false;

  const expectedSignature = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(body, 'utf8')
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}