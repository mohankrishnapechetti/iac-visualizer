#!/usr/bin/env python3
"""
Simple script to update AWS Lambda function with new code
"""
import boto3
import os
import sys

def update_lambda_function():
    print("🚀 Updating Lambda function with new code...")
    
    # Check if zip file exists
    zip_file = "lambda-deployment.zip"
    if not os.path.exists(zip_file):
        print("❌ Lambda deployment zip file not found!")
        return False
    
    try:
        # Initialize boto3 client
        lambda_client = boto3.client('lambda', region_name='us-east-1')
        
        # Read the zip file
        with open(zip_file, 'rb') as zip_content:
            zip_data = zip_content.read()
        
        print(f"📦 Uploading {len(zip_data)} bytes to Lambda function...")
        
        # Update the function code
        response = lambda_client.update_function_code(
            FunctionName='iac-generator-dev',
            ZipFile=zip_data
        )
        
        print("✅ Lambda function updated successfully!")
        print(f"📋 Last Modified: {response.get('LastModified', 'Unknown')}")
        print(f"📋 Code SHA256: {response.get('CodeSha256', 'Unknown')}")
        
        return True
        
    except Exception as e:
        print(f"❌ Error updating Lambda function: {str(e)}")
        return False

if __name__ == "__main__":
    success = update_lambda_function()
    sys.exit(0 if success else 1)