#!/usr/bin/env node

import { IacAnalyzer, DiagramGenerator } from '../src/lib/index.js';
import { promises as fs } from 'fs';

async function testAnalysis() {
  console.log('🔍 Testing IaC Analysis...\n');

  const analyzer = new IacAnalyzer();
  const diagramGenerator = new DiagramGenerator();

  try {
    // Read the example Terraform file
    const terraformContent = await fs.readFile('../examples/terraform/main.tf', 'utf8');
    
    // Analyze the file
    const analysis = await analyzer.analyzeFiles({
      'examples/terraform/main.tf': terraformContent
    });

    console.log('📊 Analysis Results:');
    console.log(`Found ${analysis.resources.length} resources:`);
    analysis.resources.forEach(resource => {
      console.log(`  - ${resource.type}.${resource.name}`);
    });

    console.log(`\nProviders: ${analysis.providers.join(', ')}`);
    
    console.log('\n💰 Cost Estimate:');
    console.log(`Monthly Total: $${analysis.costEstimate.monthly_total}`);
    analysis.costEstimate.resources.forEach(resource => {
      console.log(`  - ${resource.name}: $${resource.monthly_cost}/month`);
    });

    if (analysis.securityFindings.length > 0) {
      console.log('\n🔒 Security Findings:');
      analysis.securityFindings.forEach(finding => {
        console.log(`  - [${finding.severity.toUpperCase()}] ${finding.title}: ${finding.description}`);
      });
    }

    // Generate diagram
    console.log('\n🎨 Generating Mermaid Diagram...');
    const diagram = await diagramGenerator.generateDiagram(analysis.resources, 'mermaid');
    
    console.log('\nGenerated Diagram:');
    console.log('```mermaid');
    console.log(diagram);
    console.log('```');

    // Save diagram to file
    await fs.writeFile('../output/example-diagram.mmd', diagram);
    console.log('\n✅ Diagram saved to ./output/example-diagram.mmd');

    console.log('\n🎉 Analysis complete! The system is working correctly.');

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

// Run the test
testAnalysis();