import { promises as fs } from 'fs';
import path from 'path';

export class IacAnalyzer {
  constructor() {
    this.resources = new Map();
    this.dependencies = new Map();
    this.references = new Map();
    
    this.resourcePatterns = {
      terraform: {
        resource: /resource\s+"([^"]+)"\s+"([^"]+)"\s*{([^{}]*(?:{[^{}]*}[^{}]*)*)}/g,
        data: /data\s+"([^"]+)"\s+"([^"]+)"\s*{([^{}]*(?:{[^{}]*}[^{}]*)*)}/g,
        module: /module\s+"([^"]+)"\s*{([^{}]*(?:{[^{}]*}[^{}]*)*)}/g,
        provider: /provider\s+"([^"]+)"\s*{([^{}]*(?:{[^{}]*}[^{}]*)*)}/g,
        variable: /variable\s+"([^"]+)"\s*{([^{}]*(?:{[^{}]*}[^{}]*)*)}/g,
      },
      cdktf: {
        awsResource: /new\s+(\w+)\(this,\s*['"]([^'"]+)['"],\s*{([^}]*)}/g,
        construct: /class\s+(\w+)\s+extends\s+(\w+)/g,
      },
    };

    this.costEstimates = {
      aws_s3_bucket: { base: 0, per_gb: 0.023, monthly: 2.3 },
      aws_lambda_function: { base: 0.20, per_request: 0.0000002, monthly: 0.40 },
      aws_dynamodb_table: { base: 1.25, per_rcu: 0.25, monthly: 4.8 },
      aws_ec2_instance: { 
        't3.micro': 8.76, 't3.small': 17.52, 't3.medium': 35.04,
        'm5.large': 87.60, 'm5.xlarge': 175.20 
      },
      aws_rds_instance: { 
        'db.t3.micro': 15.33, 'db.t3.small': 30.66, 'db.t3.medium': 61.32 
      },
    };
  }

  async analyzeFiles(fileContents) {
    const analysis = {
      resources: [],
      modules: [],
      providers: new Set(),
      variables: [],
      costEstimate: { monthly_total: 0, resources: [] },
      securityFindings: [],
    };

    for (const [filePath, content] of Object.entries(fileContents)) {
      const fileAnalysis = this.analyzeFile(filePath, content);
      
      analysis.resources.push(...fileAnalysis.resources);
      analysis.modules.push(...fileAnalysis.modules);
      fileAnalysis.providers.forEach(p => analysis.providers.add(p));
      analysis.variables.push(...fileAnalysis.variables);
      analysis.securityFindings.push(...fileAnalysis.securityFindings);
    }

    analysis.providers = Array.from(analysis.providers);
    analysis.costEstimate = this.calculateCostEstimate(analysis.resources);
    
    // Add resource dependency analysis
    analysis.resourceAnalysis = await this.analyzeResourceDependencies(fileContents);

    return analysis;
  }

  analyzeFile(filePath, content) {
    const fileExt = path.extname(filePath);
    const analysis = {
      resources: [],
      modules: [],
      providers: [],
      variables: [],
      securityFindings: [],
    };

    if (fileExt === '.tf' || filePath.endsWith('.tf.json')) {
      return this.analyzeTerraformFile(content, filePath);
    } else if (fileExt === '.ts' || fileExt === '.js') {
      return this.analyzeCdktfFile(content, filePath);
    }

    return analysis;
  }

  analyzeTerraformFile(content, filePath) {
    const analysis = {
      resources: [],
      modules: [],
      providers: [],
      variables: [],
      securityFindings: [],
    };

    const patterns = this.resourcePatterns.terraform;

    let match;
    while ((match = patterns.resource.exec(content)) !== null) {
      const [, resourceType, resourceName, resourceBody] = match;
      const resource = {
        type: resourceType,
        name: resourceName,
        file: filePath,
        line: this.getLineNumber(content, match.index),
        config: this.parseResourceConfig(resourceBody),
      };

      analysis.resources.push(resource);
      
      const securityFindings = this.analyzeResourceSecurity(resource);
      analysis.securityFindings.push(...securityFindings);
    }

    patterns.resource.lastIndex = 0;

    while ((match = patterns.module.exec(content)) !== null) {
      const [, moduleName, moduleBody] = match;
      analysis.modules.push({
        name: moduleName,
        config: this.parseResourceConfig(moduleBody),
        file: filePath,
        line: this.getLineNumber(content, match.index),
      });
    }

    patterns.module.lastIndex = 0;

    while ((match = patterns.provider.exec(content)) !== null) {
      const [, providerName] = match;
      analysis.providers.push(providerName);
    }

    patterns.provider.lastIndex = 0;

    while ((match = patterns.variable.exec(content)) !== null) {
      const [, variableName, variableBody] = match;
      analysis.variables.push({
        name: variableName,
        config: this.parseResourceConfig(variableBody),
        file: filePath,
      });
    }

    patterns.variable.lastIndex = 0;

    return analysis;
  }

  analyzeCdktfFile(content, filePath) {
    const analysis = {
      resources: [],
      modules: [],
      providers: ['aws'],
      variables: [],
      securityFindings: [],
    };

    const patterns = this.resourcePatterns.cdktf;
    let match;

    while ((match = patterns.awsResource.exec(content)) !== null) {
      const [, resourceClass, resourceName, resourceConfig] = match;
      const resourceType = this.cdktfClassToTerraformType(resourceClass);
      
      if (resourceType) {
        const resource = {
          type: resourceType,
          name: resourceName,
          file: filePath,
          line: this.getLineNumber(content, match.index),
          config: this.parseJsConfig(resourceConfig),
        };

        analysis.resources.push(resource);
        
        const securityFindings = this.analyzeResourceSecurity(resource);
        analysis.securityFindings.push(...securityFindings);
      }
    }

    patterns.awsResource.lastIndex = 0;

    return analysis;
  }

  cdktfClassToTerraformType(className) {
    const mapping = {
      'S3Bucket': 'aws_s3_bucket',
      'LambdaFunction': 'aws_lambda_function',
      'DynamodbTable': 'aws_dynamodb_table',
      'Instance': 'aws_ec2_instance',
      'DbInstance': 'aws_rds_instance',
      'Vpc': 'aws_vpc',
      'SecurityGroup': 'aws_security_group',
      'IamRole': 'aws_iam_role',
      'CloudfrontDistribution': 'aws_cloudfront_distribution',
      'ApiGatewayRestApi': 'aws_api_gateway_rest_api',
    };
    return mapping[className];
  }

  parseResourceConfig(configString) {
    const config = {};
    const lines = configString.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('//')) {
        const match = trimmed.match(/(\w+)\s*=\s*(.+)/);
        if (match) {
          const [, key, value] = match;
          config[key] = value.replace(/['"]/g, '').trim();
        }
      }
    }
    
    return config;
  }

  parseJsConfig(configString) {
    const config = {};
    const lines = configString.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('//')) {
        const match = trimmed.match(/(\w+):\s*(.+),?/);
        if (match) {
          const [, key, value] = match;
          config[key] = value.replace(/['"]/g, '').trim().replace(',', '');
        }
      }
    }
    
    return config;
  }

  analyzeResourceSecurity(resource) {
    const findings = [];
    
    switch (resource.type) {
      case 'aws_s3_bucket':
        if (!resource.config.versioning || resource.config.versioning !== 'true') {
          findings.push({
            severity: 'medium',
            title: 'S3 Bucket Versioning Disabled',
            description: `Bucket ${resource.name} should have versioning enabled for data protection`,
            resource: resource.name,
          });
        }
        
        if (resource.config.acl === 'public-read' || resource.config.acl === 'public-read-write') {
          findings.push({
            severity: 'high',
            title: 'Public S3 Bucket',
            description: `Bucket ${resource.name} has public access enabled`,
            resource: resource.name,
          });
        }
        break;

      case 'aws_security_group':
        if (resource.config.ingress && resource.config.ingress.includes('0.0.0.0/0')) {
          findings.push({
            severity: 'high',
            title: 'Security Group Open to Internet',
            description: `Security group ${resource.name} allows traffic from 0.0.0.0/0`,
            resource: resource.name,
          });
        }
        break;

      case 'aws_db_instance':
        if (resource.config.publicly_accessible === 'true') {
          findings.push({
            severity: 'high',
            title: 'Publicly Accessible Database',
            description: `RDS instance ${resource.name} is publicly accessible`,
            resource: resource.name,
          });
        }
        break;
    }
    
    return findings;
  }

  calculateCostEstimate(resources) {
    const estimate = {
      monthly_total: 0,
      resources: [],
    };

    for (const resource of resources) {
      const resourceCost = this.getResourceCost(resource);
      if (resourceCost > 0) {
        estimate.resources.push({
          name: resource.name,
          type: resource.type,
          monthly_cost: resourceCost.toFixed(2),
        });
        estimate.monthly_total += resourceCost;
      }
    }

    estimate.monthly_total = estimate.monthly_total.toFixed(2);
    return estimate;
  }

  getResourceCost(resource) {
    const costData = this.costEstimates[resource.type];
    if (!costData) return 0;

    switch (resource.type) {
      case 'aws_ec2_instance':
        const instanceType = resource.config.instance_type || 't3.micro';
        return costData[instanceType] || costData['t3.micro'];
        
      case 'aws_rds_instance':
        const dbInstanceClass = resource.config.instance_class || 'db.t3.micro';
        return costData[dbInstanceClass] || costData['db.t3.micro'];
        
      default:
        return costData.monthly || 0;
    }
  }

  getLineNumber(content, index) {
    return content.substring(0, index).split('\n').length;
  }

  // Resource dependency analysis methods
  async analyzeResourceDependencies(fileContents) {
    console.log('🔍 Starting resource dependency analysis...');
    
    this.resources.clear();
    this.dependencies.clear();
    this.references.clear();

    for (const [filePath, content] of Object.entries(fileContents)) {
      if (!content) continue;
      
      if (filePath.endsWith('.tf')) {
        await this.parseTerraformFileForDependencies(filePath, content);
      } else if (filePath.endsWith('.tf.json')) {
        await this.parseTerraformJsonFileForDependencies(filePath, content);
      }
    }

    this.buildDependencyGraph();
    const orphanedResources = this.detectOrphanedResources();
    
    console.log(`📊 Dependency analysis complete: ${this.resources.size} resources, ${orphanedResources.length} orphaned`);
    
    return {
      totalResources: this.resources.size,
      orphanedResources,
      resourceMap: Object.fromEntries(this.resources),
      dependencyGraph: Object.fromEntries(this.dependencies)
    };
  }

  async parseTerraformFileForDependencies(filePath, content) {
    const resourcePattern = /resource\s+"([^"]+)"\s+"([^"]+)"\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gs;
    const dataPattern = /data\s+"([^"]+)"\s+"([^"]+)"\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gs;
    const outputPattern = /output\s+"([^"]+)"\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gs;

    let match;
    while ((match = resourcePattern.exec(content)) !== null) {
      const [, resourceType, resourceName, resourceBody] = match;
      const resourceId = `${resourceType}.${resourceName}`;
      
      this.resources.set(resourceId, {
        type: resourceType,
        name: resourceName,
        file: filePath,
        category: 'resource',
        body: resourceBody.trim(),
        references: this.extractResourceReferences(resourceBody)
      });
    }

    while ((match = dataPattern.exec(content)) !== null) {
      const [, dataType, dataName, dataBody] = match;
      const dataId = `data.${dataType}.${dataName}`;
      
      this.resources.set(dataId, {
        type: dataType,
        name: dataName,
        file: filePath,
        category: 'data',
        body: dataBody.trim(),
        references: this.extractResourceReferences(dataBody)
      });
    }

    while ((match = outputPattern.exec(content)) !== null) {
      const [, outputName, outputBody] = match;
      const outputId = `output.${outputName}`;
      
      this.resources.set(outputId, {
        type: 'output',
        name: outputName,
        file: filePath,
        category: 'output',
        body: outputBody.trim(),
        references: this.extractResourceReferences(outputBody)
      });
    }
  }

  async parseTerraformJsonFileForDependencies(filePath, content) {
    try {
      const tfJson = JSON.parse(content);
      
      if (tfJson.resource) {
        for (const [resourceType, resources] of Object.entries(tfJson.resource)) {
          for (const [resourceName, resourceConfig] of Object.entries(resources)) {
            const resourceId = `${resourceType}.${resourceName}`;
            
            this.resources.set(resourceId, {
              type: resourceType,
              name: resourceName,
              file: filePath,
              category: 'resource',
              body: JSON.stringify(resourceConfig, null, 2),
              references: this.extractReferencesFromJson(resourceConfig)
            });
          }
        }
      }
    } catch (error) {
      console.error(`Failed to parse JSON file ${filePath}:`, error.message);
    }
  }

  extractResourceReferences(content) {
    const references = new Set();
    
    const patterns = [
      /(?:^|[^.\w])((?:aws_|google_|azurerm_|data\.)\w+\.\w+)/g,
      /var\.(\w+)/g,
      /local\.(\w+)/g,
      /module\.(\w+)/g
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        references.add(match[1]);
      }
    }

    return Array.from(references);
  }

  extractReferencesFromJson(obj) {
    const references = new Set();
    
    const extractFromValue = (value) => {
      if (typeof value === 'string') {
        const interpolationPattern = /\$\{([^}]+)\}/g;
        let match;
        while ((match = interpolationPattern.exec(value)) !== null) {
          const expr = match[1].trim();
          if (expr.match(/^(aws_|google_|azurerm_|data\.|var\.|local\.|module\.)/)) {
            references.add(expr);
          }
        }
      } else if (Array.isArray(value)) {
        value.forEach(extractFromValue);
      } else if (typeof value === 'object' && value !== null) {
        Object.values(value).forEach(extractFromValue);
      }
    };

    extractFromValue(obj);
    return Array.from(references);
  }

  buildDependencyGraph() {
    for (const [resourceId] of this.resources) {
      this.dependencies.set(resourceId, {
        dependsOn: [],
        referencedBy: []
      });
    }

    for (const [resourceId, resource] of this.resources) {
      for (const reference of resource.references) {
        if (this.resources.has(reference)) {
          this.dependencies.get(resourceId).dependsOn.push(reference);
          this.dependencies.get(reference).referencedBy.push(resourceId);
        }
      }
    }
  }

  detectOrphanedResources() {
    const orphaned = [];
    
    for (const [resourceId, resource] of this.resources) {
      const deps = this.dependencies.get(resourceId);
      
      if (['variable', 'output', 'data'].includes(resource.category)) {
        continue;
      }
      
      const isRootResource = this.isRootResourceType(resource.type);
      const hasIncomingRefs = deps.referencedBy.length > 0;
      
      if (!hasIncomingRefs && !isRootResource) {
        orphaned.push({
          id: resourceId,
          type: resource.type,
          name: resource.name,
          file: resource.file,
          category: resource.category,
          reason: 'No resources reference this resource',
          severity: 'warning'
        });
      }
    }
    
    return orphaned;
  }

  isRootResourceType(resourceType) {
    const rootResourceTypes = [
      'aws_api_gateway_rest_api',
      'aws_lb', 'aws_alb', 'aws_elb',
      'aws_cloudfront_distribution',
      'aws_route53_zone',
      'aws_vpc',
      'aws_s3_bucket',
      'aws_lambda_function',
      'aws_iam_role'
    ];
    
    return rootResourceTypes.includes(resourceType);
  }
}