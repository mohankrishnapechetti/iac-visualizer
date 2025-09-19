# IaC Generator - AWS Terraform Deployment

This Terraform configuration deploys the IaC Generator as a serverless application on AWS using Lambda and API Gateway.

## Architecture

```
GitHub Webhook → API Gateway → Lambda Function → GitHub API
                     ↓
                S3 Bucket (Diagrams)
```

## Resources Created

- **AWS Lambda Function** - Processes GitHub webhooks
- **API Gateway** - Receives webhook requests with HTTPS endpoint
- **S3 Bucket** - Stores generated architecture diagrams
- **IAM Roles & Policies** - Secure permissions
- **CloudWatch Log Group** - Function logging

## Prerequisites

1. **AWS CLI** configured with appropriate permissions
2. **Terraform** >= 1.0 installed
3. **GitHub Personal Access Token** with repo permissions
4. **Webhook Secret** for GitHub webhook security

## Deployment Steps

### 1. Configure Variables

```bash
cd terraform/
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars`:
```hcl
aws_region            = "us-east-1"
environment          = "prod"
github_token         = "ghp_your_token_here"
github_webhook_secret = "your-webhook-secret"
slack_webhook_url    = "https://hooks.slack.com/services/..."  # Optional
teams_webhook_url    = "https://your-tenant.webhook.office.com/..."  # Optional
```

### 2. Initialize Terraform

```bash
terraform init
```

### 3. Plan Deployment

```bash
terraform plan
```

### 4. Deploy Infrastructure

```bash
terraform apply
```

### 5. Configure GitHub Webhook

After deployment, Terraform will output the webhook URL:

```
api_gateway_url = "https://abc123.execute-api.us-east-1.amazonaws.com/dev/webhook"
```

**Configure GitHub Repository Webhook:**
1. Go to your repository → Settings → Webhooks
2. **Payload URL**: Use the `api_gateway_url` from Terraform output
3. **Content type**: `application/json`  
4. **Secret**: Same value as `github_webhook_secret`
5. **Events**: Select "Pull requests"
6. **Active**: ✅ Check this box

### 6. Test the Deployment

Test health check:
```bash
curl https://your-api-gateway-url.amazonaws.com/dev/
```

Test with a Pull Request in your GitHub repository.

## Environment Variables

The Lambda function uses these environment variables:

| Variable | Description | Required |
|----------|-------------|----------|
| `GITHUB_TOKEN` | GitHub Personal Access Token | ✅ |
| `GITHUB_WEBHOOK_SECRET` | Webhook signature verification | ✅ |
| `DIAGRAM_BUCKET` | S3 bucket for diagrams | ✅ (auto-set) |
| `SLACK_WEBHOOK_URL` | Slack notifications | ❌ |
| `TEAMS_WEBHOOK_URL` | Teams notifications | ❌ |
| `AWS_REGION` | AWS region | ✅ (auto-set) |

## Outputs

| Output | Description |
|--------|-------------|
| `api_gateway_url` | GitHub webhook endpoint |
| `health_check_url` | Health check endpoint |
| `lambda_function_name` | Lambda function name |
| `s3_bucket_name` | S3 bucket for diagrams |
| `diagram_base_url` | Base URL for diagram access |

## Cost Estimation

**Monthly costs for moderate usage:**

- **Lambda**: ~$1-5 (1000 requests/month)
- **API Gateway**: ~$1-3 (1000 requests/month)  
- **S3**: ~$0.50-2 (storage + requests)
- **CloudWatch Logs**: ~$0.50-1

**Total**: ~$3-11/month

## Security Features

- ✅ **GitHub Signature Verification** - Validates webhook authenticity
- ✅ **IAM Least Privilege** - Lambda has minimal required permissions
- ✅ **VPC-less Deployment** - No network complexity
- ✅ **Encrypted Environment Variables** - Sensitive data protection
- ✅ **HTTPS Only** - API Gateway enforces TLS

## Monitoring & Debugging

### CloudWatch Logs
```bash
aws logs tail /aws/lambda/iac-generator-dev --follow
```

### Lambda Metrics
- Invocations, Duration, Errors available in CloudWatch

### API Gateway Logs
Enable in AWS Console → API Gateway → Stage → Logs/Tracing

## Cleanup

To destroy all resources:
```bash
terraform destroy
```

## Troubleshooting

### Common Issues

**1. Lambda Timeout**
- Increase `timeout` in `main.tf` (currently 60s)

**2. Permission Denied**  
- Check IAM policies in `aws_iam_role_policy`

**3. GitHub API Rate Limits**
- Use authenticated token (higher limits)
- Add retry logic if needed

**4. S3 Access Denied**
- Verify bucket policy allows public read for diagrams

### Debug Commands

```bash
# Test Lambda directly
aws lambda invoke --function-name iac-generator-dev response.json

# Check API Gateway
aws apigateway test-invoke-method --rest-api-id YOUR_API_ID --resource-id YOUR_RESOURCE_ID --http-method POST

# Monitor logs
aws logs describe-log-streams --log-group-name /aws/lambda/iac-generator-dev
```

## Advanced Configuration

### Custom Domain (Optional)
```hcl
# Add to main.tf
resource "aws_api_gateway_domain_name" "custom_domain" {
  domain_name = "iac-webhook.yourdomain.com"
  certificate_arn = aws_acm_certificate.cert.arn
}
```

### VPC Configuration (Optional)
```hcl
# Add to lambda function
vpc_config {
  subnet_ids         = [aws_subnet.private.id]
  security_group_ids = [aws_security_group.lambda.id]
}
```

## Production Considerations

1. **State Backend** - Use S3 + DynamoDB for state locking
2. **Multiple Environments** - Use workspaces or separate configs  
3. **Monitoring** - Set up CloudWatch alarms
4. **Backup** - Enable S3 versioning for diagrams
5. **Access Logging** - Enable API Gateway access logs