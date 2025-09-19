#!/usr/bin/env node

import { IacAnalyzer } from './src/analyzers/iac-analyzer.js';
import { DiagramGenerator } from './src/generators/diagram-generator.js';
import { promises as fs } from 'fs';

async function testFullFlow() {
  console.log('🧪 Testing Complete IaC Analysis Flow\n');

  const analyzer = new IacAnalyzer();
  const diagramGenerator = new DiagramGenerator();

  try {
    // Step 1: Simulate changed files
    console.log('1️⃣ Simulating GitHub PR with changed IaC files...');
    const changedFiles = [
      'examples/terraform/main.tf',
      // You can add more files here to test
    ];
    
    console.log(`   Changed files: ${changedFiles.join(', ')}`);

    // Step 2: Read file contents (simulating GitHub API fetch)
    console.log('\n2️⃣ Fetching file contents...');
    const fileContents = {};
    for (const file of changedFiles) {
      try {
        const content = await fs.readFile(file, 'utf8');
        fileContents[file] = content;
        console.log(`   ✅ Read ${file} (${content.length} chars)`);
      } catch (error) {
        console.log(`   ❌ Failed to read ${file}: ${error.message}`);
      }
    }

    // Step 3: Analyze IaC files
    console.log('\n3️⃣ Analyzing Infrastructure as Code...');
    const analysis = await analyzer.analyzeFiles(fileContents);
    
    console.log(`   Resources found: ${analysis.resources.length}`);
    console.log(`   Providers: ${analysis.providers.join(', ')}`);
    console.log(`   Security findings: ${analysis.securityFindings.length}`);
    console.log(`   Monthly cost estimate: $${analysis.costEstimate.monthly_total}`);

    // Step 4: Generate diagram
    console.log('\n4️⃣ Generating architecture diagram...');
    const diagram = await diagramGenerator.generateDiagram(analysis.resources, 'mermaid');
    console.log('   ✅ Mermaid diagram generated');

    // Step 5: Simulate PR comment formatting
    console.log('\n5️⃣ Formatting GitHub PR comment...');
    const prComment = formatPrComment(analysis, 'https://example.com/diagram.png');
    
    // Save outputs for inspection
    await fs.writeFile('./output/test-diagram.mmd', diagram);
    await fs.writeFile('./output/test-pr-comment.md', prComment);
    
    console.log('   ✅ PR comment formatted');
    console.log('   📄 Saved to ./output/test-pr-comment.md');
    console.log('   🎨 Saved to ./output/test-diagram.mmd');

    // Step 6: Display results
    console.log('\n6️⃣ Analysis Results Summary:');
    console.log('┌─────────────────────────────────────┐');
    console.log('│               RESOURCES             │');
    console.log('├─────────────────────────────────────┤');
    analysis.resources.forEach(resource => {
      const emoji = getResourceEmoji(resource.type);
      console.log(`│ ${emoji} ${resource.type.padEnd(25)} │`);
      console.log(`│    └─ ${resource.name.padEnd(23)} │`);
    });
    console.log('└─────────────────────────────────────┘');

    if (analysis.securityFindings.length > 0) {
      console.log('\n🔒 Security Findings:');
      analysis.securityFindings.forEach((finding, i) => {
        const severity = finding.severity === 'high' ? '🔴' : 
                        finding.severity === 'medium' ? '🟡' : '🔵';
        console.log(`   ${severity} ${finding.title}`);
        console.log(`      └─ ${finding.description}`);
      });
    }

    console.log('\n💰 Cost Breakdown:');
    analysis.costEstimate.resources.forEach(resource => {
      console.log(`   💵 ${resource.name}: $${resource.monthly_cost}/month`);
    });
    console.log(`   📊 Total: $${analysis.costEstimate.monthly_total}/month`);

    console.log('\n✅ Flow test completed successfully!');
    console.log('\nNext steps:');
    console.log('   • Set up GitHub token in .env file');
    console.log('   • Configure webhook with public URL (ngrok/deployed server)');
    console.log('   • Test with real GitHub repository');

  } catch (error) {
    console.error('\n❌ Flow test failed:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
}

function formatPrComment(analysis, diagramUrl) {
  const { resources, cost_estimate, security_findings } = analysis;
  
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
    comment += `![Infrastructure Diagram](${diagramUrl})\n\n`;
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

// Run the test
testFullFlow();