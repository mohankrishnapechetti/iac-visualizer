#!/bin/bash

# IaC Generator AWS Deployment Script
set -e

echo "🚀 Deploying IaC Generator to AWS..."

# Check prerequisites
check_prerequisites() {
    echo "🔍 Checking prerequisites..."
    
    if ! command -v terraform &> /dev/null; then
        echo "❌ Terraform not found. Please install Terraform >= 1.0"
        exit 1
    fi
    
    if ! command -v aws &> /dev/null; then
        echo "❌ AWS CLI not found. Please install AWS CLI"
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        echo "❌ AWS credentials not configured. Run 'aws configure'"
        exit 1
    fi
    
    echo "✅ Prerequisites check passed"
}

# Setup Terraform variables
setup_variables() {
    echo "📝 Setting up Terraform variables..."
    
    if [ ! -f "terraform/terraform.tfvars" ]; then
        echo "⚠️  terraform.tfvars not found. Creating from example..."
        cp terraform/terraform.tfvars.example terraform/terraform.tfvars
        
        echo ""
        echo "📋 Please edit terraform/terraform.tfvars with your values:"
        echo "   - github_token: Your GitHub Personal Access Token"
        echo "   - github_webhook_secret: A secret for webhook verification"
        echo "   - slack_webhook_url (optional): For Slack notifications"
        echo "   - teams_webhook_url (optional): For Teams notifications"
        echo ""
        echo "Press Enter after editing terraform.tfvars to continue..."
        read
    fi
    
    echo "✅ Variables setup complete"
}

# Deploy infrastructure
deploy_infrastructure() {
    echo "🏗️  Deploying infrastructure..."
    
    cd terraform/
    
    # Initialize Terraform
    echo "📦 Initializing Terraform..."
    terraform init
    
    # Plan deployment
    echo "📋 Planning deployment..."
    terraform plan -out=tfplan
    
    # Ask for confirmation
    echo ""
    echo "🤔 Do you want to apply this plan? (y/N)"
    read -r response
    
    if [[ "$response" =~ ^[Yy]$ ]]; then
        echo "🚀 Applying Terraform configuration..."
        terraform apply tfplan
        
        # Clean up plan file
        rm -f tfplan
        
        echo "✅ Infrastructure deployed successfully!"
        
        # Show outputs
        echo ""
        echo "📊 Deployment Information:"
        terraform output
        
    else
        echo "❌ Deployment cancelled"
        exit 1
    fi
    
    cd ..
}

# Configure GitHub webhook
configure_github_webhook() {
    echo ""
    echo "🔗 Next Steps: Configure GitHub Webhook"
    echo ""
    
    # Get the webhook URL from Terraform output
    cd terraform/
    WEBHOOK_URL=$(terraform output -raw api_gateway_url 2>/dev/null || echo "Not available")
    HEALTH_URL=$(terraform output -raw health_check_url 2>/dev/null || echo "Not available")
    cd ..
    
    echo "📋 GitHub Webhook Configuration:"
    echo "   1. Go to your GitHub repository → Settings → Webhooks"
    echo "   2. Click 'Add webhook'"
    echo "   3. Payload URL: ${WEBHOOK_URL}"
    echo "   4. Content type: application/json"
    echo "   5. Secret: Use the same value as github_webhook_secret in terraform.tfvars"
    echo "   6. Events: Select 'Pull requests'"
    echo "   7. Active: ✅ Check this box"
    echo ""
    echo "🏥 Health Check URL: ${HEALTH_URL}"
    echo ""
    echo "🎯 Test the deployment by creating a Pull Request with .tf files!"
}

# Main deployment flow
main() {
    echo "🔧 IaC Generator AWS Deployment"
    echo "==============================="
    echo ""
    
    check_prerequisites
    setup_variables
    deploy_infrastructure
    configure_github_webhook
    
    echo ""
    echo "🎉 Deployment completed successfully!"
    echo ""
    echo "📚 For more information, see:"
    echo "   - terraform/README.md - Detailed deployment guide"
    echo "   - AWS Lambda Console - Monitor function execution"
    echo "   - CloudWatch Logs - Debug issues"
}

# Run main function
main "$@"