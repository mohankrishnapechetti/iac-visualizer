
provider "aws" {
  region = var.aws_region
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "dev"
}

variable "github_token" {
  description = "GitHub personal access token"
  type        = string
  sensitive   = true
}

variable "github_webhook_secret" {
  description = "GitHub webhook secret"
  type        = string
  sensitive   = true
}

variable "slack_webhook_url" {
  description = "Slack webhook URL (optional)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "teams_webhook_url" {
  description = "Teams webhook URL (optional)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "anthropic_api_key" {
  description = "Anthropic Claude API key"
  type        = string
  sensitive   = true
}

# S3 bucket for diagrams
resource "aws_s3_bucket" "diagrams" {
  bucket = "iac-generator-diagrams-${var.environment}-${random_id.bucket_suffix.hex}"
}

resource "random_id" "bucket_suffix" {
  byte_length = 4
}

resource "aws_s3_bucket_versioning" "diagrams" {
  bucket = aws_s3_bucket.diagrams.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "diagrams" {
  bucket = aws_s3_bucket.diagrams.id

  block_public_acls       = false
  block_public_policy     = false
  ignore_public_acls      = false
  restrict_public_buckets = false
}

resource "aws_s3_bucket_policy" "diagrams_public_read" {
  bucket = aws_s3_bucket.diagrams.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Principal = "*"
        Action    = "s3:GetObject"
        Resource  = "${aws_s3_bucket.diagrams.arn}/diagrams/*"
      }
    ]
  })
  
  depends_on = [aws_s3_bucket_public_access_block.diagrams]
}

# IAM role for Lambda
resource "aws_iam_role" "lambda_role" {
  name = "iac-generator-lambda-role-${var.environment}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
}

# IAM policy for Lambda
resource "aws_iam_role_policy" "lambda_policy" {
  name = "iac-generator-lambda-policy"
  role = aws_iam_role.lambda_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:${var.aws_region}:*:log-group:/aws/lambda/iac-generator-*"
      },
      {
        Effect = "Allow"
        Action = [
          "s3:PutObject",
          "s3:GetObject",
          "s3:DeleteObject"
        ]
        Resource = "${aws_s3_bucket.diagrams.arn}/*"
      }
    ]
  })
}

# Attach basic execution role
resource "aws_iam_role_policy_attachment" "lambda_basic" {
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
  role       = aws_iam_role.lambda_role.name
}

# Lambda function
resource "aws_lambda_function" "iac_generator" {
  filename         = "${path.module}/../lambda-deployment.zip"
  function_name    = "iac-generator-${var.environment}"
  role            = aws_iam_role.lambda_role.arn
  handler         = "index.handler"
  runtime         = "nodejs18.x"
  timeout         = 60
  memory_size     = 512
  
  source_code_hash = filebase64sha256("${path.module}/../lambda-deployment.zip")

  environment {
    variables = {
      GITHUB_TOKEN           = var.github_token
      GITHUB_WEBHOOK_SECRET  = var.github_webhook_secret
      DIAGRAM_BUCKET        = aws_s3_bucket.diagrams.bucket
      SLACK_WEBHOOK_URL     = var.slack_webhook_url
      TEAMS_WEBHOOK_URL     = var.teams_webhook_url
      ANTHROPIC_API_KEY     = var.anthropic_api_key
    }
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_basic,
    aws_cloudwatch_log_group.lambda_logs,
  ]
}

# CloudWatch Log Group
resource "aws_cloudwatch_log_group" "lambda_logs" {
  name              = "/aws/lambda/iac-generator-${var.environment}"
  retention_in_days = 14
}

# API Gateway
resource "aws_api_gateway_rest_api" "iac_generator_api" {
  name        = "iac-generator-api-${var.environment}"
  description = "IaC Generator GitHub Webhook API"
  
  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

# API Gateway Resource
resource "aws_api_gateway_resource" "webhook" {
  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  parent_id   = aws_api_gateway_rest_api.iac_generator_api.root_resource_id
  path_part   = "webhook"
}

# API Gateway Method
resource "aws_api_gateway_method" "webhook_post" {
  rest_api_id   = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id   = aws_api_gateway_resource.webhook.id
  http_method   = "POST"
  authorization = "NONE"
}

# API Gateway Integration
resource "aws_api_gateway_integration" "webhook_integration" {
  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id = aws_api_gateway_resource.webhook.id
  http_method = aws_api_gateway_method.webhook_post.http_method

  integration_http_method = "POST"
  type                   = "AWS_PROXY"
  uri                    = aws_lambda_function.iac_generator.invoke_arn
}

# Lambda permission for API Gateway
resource "aws_lambda_permission" "api_gateway_invoke" {
  statement_id  = "AllowExecutionFromAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.iac_generator.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.iac_generator_api.execution_arn}/*/*"
}

# API Gateway Deployment
resource "aws_api_gateway_deployment" "iac_generator_deployment" {
  depends_on = [
    aws_api_gateway_method.webhook_post,
    aws_api_gateway_integration.webhook_integration,
  ]

  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  
  lifecycle {
    create_before_destroy = true
  }
}

# API Gateway Stage
resource "aws_api_gateway_stage" "iac_generator_stage" {
  deployment_id = aws_api_gateway_deployment.iac_generator_deployment.id
  rest_api_id   = aws_api_gateway_rest_api.iac_generator_api.id
  stage_name    = var.environment
}

# Health check endpoint
resource "aws_api_gateway_method" "health_get" {
  rest_api_id   = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id   = aws_api_gateway_rest_api.iac_generator_api.root_resource_id
  http_method   = "GET"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "health_integration" {
  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id = aws_api_gateway_rest_api.iac_generator_api.root_resource_id
  http_method = aws_api_gateway_method.health_get.http_method

  type = "MOCK"
  request_templates = {
    "application/json" = jsonencode({
      statusCode = 200
    })
  }
}

resource "aws_api_gateway_method_response" "health_response_200" {
  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id = aws_api_gateway_rest_api.iac_generator_api.root_resource_id
  http_method = aws_api_gateway_method.health_get.http_method
  status_code = "200"
  
  response_models = {
    "application/json" = "Empty"
  }
}

resource "aws_api_gateway_integration_response" "health_integration_response" {
  rest_api_id = aws_api_gateway_rest_api.iac_generator_api.id
  resource_id = aws_api_gateway_rest_api.iac_generator_api.root_resource_id
  http_method = aws_api_gateway_method.health_get.http_method
  status_code = aws_api_gateway_method_response.health_response_200.status_code

  response_templates = {
    "application/json" = jsonencode({
      message = "IaC Generator API is healthy"
      timestamp = "$context.requestTime"
      version = "1.0.0"
    })
  }
}

# Outputs
output "api_gateway_url" {
  description = "API Gateway webhook URL"
  value       = "https://${aws_api_gateway_rest_api.iac_generator_api.id}.execute-api.${var.aws_region}.amazonaws.com/${var.environment}/webhook"
}

output "health_check_url" {
  description = "Health check URL"
  value       = "https://${aws_api_gateway_rest_api.iac_generator_api.id}.execute-api.${var.aws_region}.amazonaws.com/${var.environment}/"
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = aws_lambda_function.iac_generator.function_name
}

output "s3_bucket_name" {
  description = "S3 bucket for diagrams"
  value       = aws_s3_bucket.diagrams.bucket
}

output "diagram_base_url" {
  description = "Base URL for diagram access"
  value       = "https://${aws_s3_bucket.diagrams.bucket}.s3.${var.aws_region}.amazonaws.com"
}