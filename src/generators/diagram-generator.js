import { exec } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

export class DiagramGenerator {
  constructor() {
    this.outputDir = path.join(process.cwd(), 'output');
    this.ensureOutputDir();
  }

  async ensureOutputDir() {
    try {
      await fs.mkdir(this.outputDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create output directory:', error);
    }
  }

  async generateDiagram(resources, diagramType = 'mermaid') {
    if (diagramType === 'mermaid') {
      return this.generateMermaidDiagram(resources);
    } else if (diagramType === 'plantuml') {
      return this.generatePlantUMLDiagram(resources);
    }
    throw new Error(`Unsupported diagram type: ${diagramType}`);
  }

  generateMermaidDiagram(resources) {
    const diagram = ['graph TD'];
    const nodes = new Map();
    const edges = [];
    
    let nodeId = 'A';

    for (const resource of resources) {
      const displayName = this.getResourceDisplayName(resource);
      const nodeKey = `${resource.type}_${resource.name}`;
      
      if (!nodes.has(nodeKey)) {
        nodes.set(nodeKey, {
          id: nodeId,
          label: displayName,
          resource: resource,
        });
        nodeId = String.fromCharCode(nodeId.charCodeAt(0) + 1);
      }
    }

    for (const [nodeKey, node] of nodes) {
      const style = this.getMermaidNodeStyle(node.resource.type);
      diagram.push(`    ${node.id}[${node.label}]${style}`);
    }

    const relationships = this.inferRelationships(resources, nodes);
    for (const relationship of relationships) {
      diagram.push(`    ${relationship.from} --> ${relationship.to}`);
    }

    const styling = this.getMermaidStyling();
    diagram.push(...styling);

    return diagram.join('\n');
  }

  generatePlantUMLDiagram(resources) {
    const diagram = ['@startuml', '!theme aws-orange'];
    
    const components = [];
    const relationships = [];

    for (const resource of resources) {
      const component = this.getPlantUMLComponent(resource);
      components.push(component);
    }

    diagram.push(...components);
    
    const inferredRelationships = this.inferRelationshipsPlantUML(resources);
    diagram.push(...inferredRelationships);

    diagram.push('@enduml');
    return diagram.join('\n');
  }

  getResourceDisplayName(resource) {
    const typeMap = {
      aws_s3_bucket: 'S3 Bucket',
      aws_lambda_function: 'Lambda',
      aws_dynamodb_table: 'DynamoDB',
      aws_ec2_instance: 'EC2',
      aws_rds_instance: 'RDS',
      aws_vpc: 'VPC',
      aws_security_group: 'Security Group',
      aws_iam_role: 'IAM Role',
      aws_cloudfront_distribution: 'CloudFront',
      aws_api_gateway_rest_api: 'API Gateway',
      aws_ecs_service: 'ECS Service',
      aws_ecs_cluster: 'ECS Cluster',
      aws_load_balancer: 'Load Balancer',
    };

    const typeName = typeMap[resource.type] || resource.type.replace(/^aws_/, '').replace(/_/g, ' ');
    return `${typeName}:\\n${resource.name}`;
  }

  getMermaidNodeStyle(resourceType) {
    const styleMap = {
      aws_s3_bucket: ':::storage',
      aws_lambda_function: ':::compute',
      aws_dynamodb_table: ':::database',
      aws_ec2_instance: ':::compute',
      aws_rds_instance: ':::database',
      aws_vpc: ':::network',
      aws_security_group: ':::security',
      aws_iam_role: ':::security',
      aws_cloudfront_distribution: ':::network',
      aws_api_gateway_rest_api: ':::api',
    };
    return styleMap[resourceType] || '';
  }

  getMermaidStyling() {
    return [
      '',
      '    classDef storage fill:#ff9999,stroke:#333,stroke-width:2px',
      '    classDef compute fill:#99ccff,stroke:#333,stroke-width:2px',
      '    classDef database fill:#99ff99,stroke:#333,stroke-width:2px',
      '    classDef network fill:#ffcc99,stroke:#333,stroke-width:2px',
      '    classDef security fill:#ff99cc,stroke:#333,stroke-width:2px',
      '    classDef api fill:#ccccff,stroke:#333,stroke-width:2px',
    ];
  }

  getPlantUMLComponent(resource) {
    const iconMap = {
      aws_s3_bucket: 'AmazonS3',
      aws_lambda_function: 'AWSLambda',
      aws_dynamodb_table: 'AmazonDynamoDB',
      aws_ec2_instance: 'AmazonEC2',
      aws_rds_instance: 'AmazonRDS',
      aws_vpc: 'AmazonVPC',
      aws_api_gateway_rest_api: 'AmazonAPIGateway',
    };

    const icon = iconMap[resource.type] || 'AWSGeneric';
    const cleanName = resource.name.replace(/[^a-zA-Z0-9]/g, '_');
    
    return `${icon}(${cleanName}, "${resource.name}", "")`;
  }

  inferRelationships(resources, nodes) {
    const relationships = [];
    
    for (const resource of resources) {
      const resourceNode = this.findNodeByResource(nodes, resource);
      if (!resourceNode) continue;

      switch (resource.type) {
        case 'aws_lambda_function':
          const s3Buckets = resources.filter(r => r.type === 'aws_s3_bucket');
          const dynamoTables = resources.filter(r => r.type === 'aws_dynamodb_table');
          
          for (const bucket of s3Buckets) {
            const bucketNode = this.findNodeByResource(nodes, bucket);
            if (bucketNode) {
              relationships.push({
                from: bucketNode.id,
                to: resourceNode.id,
                label: 'triggers',
              });
            }
          }
          
          for (const table of dynamoTables) {
            const tableNode = this.findNodeByResource(nodes, table);
            if (tableNode) {
              relationships.push({
                from: resourceNode.id,
                to: tableNode.id,
                label: 'writes to',
              });
            }
          }
          break;

        case 'aws_api_gateway_rest_api':
          const lambdas = resources.filter(r => r.type === 'aws_lambda_function');
          for (const lambda of lambdas) {
            const lambdaNode = this.findNodeByResource(nodes, lambda);
            if (lambdaNode) {
              relationships.push({
                from: resourceNode.id,
                to: lambdaNode.id,
                label: 'invokes',
              });
            }
          }
          break;

        case 'aws_ec2_instance':
          const rdInstances = resources.filter(r => r.type === 'aws_rds_instance');
          for (const rds of rdInstances) {
            const rdsNode = this.findNodeByResource(nodes, rds);
            if (rdsNode) {
              relationships.push({
                from: resourceNode.id,
                to: rdsNode.id,
                label: 'connects to',
              });
            }
          }
          break;
      }
    }

    return relationships;
  }

  inferRelationshipsPlantUML(resources) {
    const relationships = [];
    
    for (const resource of resources) {
      const cleanName = resource.name.replace(/[^a-zA-Z0-9]/g, '_');
      
      switch (resource.type) {
        case 'aws_lambda_function':
          const s3Buckets = resources.filter(r => r.type === 'aws_s3_bucket');
          const dynamoTables = resources.filter(r => r.type === 'aws_dynamodb_table');
          
          s3Buckets.forEach(bucket => {
            const bucketCleanName = bucket.name.replace(/[^a-zA-Z0-9]/g, '_');
            relationships.push(`${bucketCleanName} --> ${cleanName} : triggers`);
          });
          
          dynamoTables.forEach(table => {
            const tableCleanName = table.name.replace(/[^a-zA-Z0-9]/g, '_');
            relationships.push(`${cleanName} --> ${tableCleanName} : writes to`);
          });
          break;
      }
    }
    
    return relationships;
  }

  findNodeByResource(nodes, resource) {
    const nodeKey = `${resource.type}_${resource.name}`;
    return nodes.get(nodeKey);
  }

  async renderDiagram(diagramCode, diagramType = 'mermaid') {
    const timestamp = Date.now();
    const inputFile = path.join(this.outputDir, `diagram_${timestamp}.${diagramType === 'mermaid' ? 'mmd' : 'puml'}`);
    const outputFile = path.join(this.outputDir, `diagram_${timestamp}.png`);

    try {
      await fs.writeFile(inputFile, diagramCode);

      if (diagramType === 'mermaid') {
        await this.renderMermaidDiagram(inputFile, outputFile);
      } else if (diagramType === 'plantuml') {
        await this.renderPlantUMLDiagram(inputFile, outputFile);
      }

      await fs.unlink(inputFile);

      return outputFile;
    } catch (error) {
      console.error('Failed to render diagram:', error);
      throw error;
    }
  }

  async renderMermaidDiagram(inputFile, outputFile) {
    const command = `npx @mermaid-js/mermaid-cli -i "${inputFile}" -o "${outputFile}" -t neutral -b white`;
    
    try {
      const { stdout, stderr } = await execAsync(command);
      if (stderr && !stderr.includes('info')) {
        console.warn('Mermaid CLI warnings:', stderr);
      }
    } catch (error) {
      console.error('Mermaid rendering failed:', error);
      throw new Error(`Failed to render Mermaid diagram: ${error.message}`);
    }
  }

  async renderPlantUMLDiagram(inputFile, outputFile) {
    const command = `java -jar plantuml.jar -tpng "${inputFile}" -o "${path.dirname(outputFile)}"`;
    
    try {
      await execAsync(command);
      
      const originalOutput = inputFile.replace('.puml', '.png');
      if (originalOutput !== outputFile) {
        await fs.rename(originalOutput, outputFile);
      }
    } catch (error) {
      console.error('PlantUML rendering failed:', error);
      throw new Error(`Failed to render PlantUML diagram: ${error.message}`);
    }
  }

  async getDiagramUrl(filePath) {
    return `file://${path.resolve(filePath)}`;
  }
}