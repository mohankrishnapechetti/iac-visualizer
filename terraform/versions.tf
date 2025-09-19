terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.2"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.1"
    }
    null = {
      source  = "hashicorp/null"
      version = "~> 3.1"
    }
  }
}

# Optional: Configure remote state
# terraform {
#   backend "s3" {
#     bucket = "your-terraform-state-bucket"
#     key    = "iac-generator/terraform.tfstate"
#     region = "us-east-1"
#   }
# }