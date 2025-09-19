#!/bin/bash

# Build Lambda deployment package
set -e

echo "🔧 Building Lambda deployment package..."

# Clean up previous build
rm -rf lambda-build lambda-deployment.zip

# Create build directory
mkdir -p lambda-build

# Copy MCP-style handler file as index.js
echo "📄 Copying MCP-style handler file..."
cp aws-lambda-simple-mcp.js lambda-build/index.js

# Copy source directories
echo "📁 Copying source files..."
cp -r src lambda-build/
cp -r examples lambda-build/

# Create package.json with MCP dependencies
echo "📦 Creating package.json with MCP support..."
cat > lambda-build/package.json << 'EOF'
{
  "name": "iac-generator-lambda-mcp",
  "version": "1.0.0",
  "type": "module",
  "main": "index.js",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "@octokit/rest": "^21.1.1",
    "@aws-sdk/client-s3": "^3.0.0",
    "node-fetch": "^3.3.2"
  }
}
EOF

# Install dependencies
echo "📥 Installing npm dependencies..."
cd lambda-build
npm install --production
cd ..

# Create zip file using Python (more portable)
echo "🗜️  Creating deployment zip..."
cd lambda-build

# List files being packaged
echo "📋 Files to package:"
find . -type f | head -10

python3 -c "
import zipfile
import os

def should_include(filename):
    exclude_extensions = ['.git', '.log', '.md', '.DS_Store']
    return not any(filename.endswith(ext) for ext in exclude_extensions)

with zipfile.ZipFile('../lambda-deployment.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk('.'):
        for file in files:
            if should_include(file):
                file_path = os.path.join(root, file)
                arc_path = os.path.relpath(file_path, '.')
                print(f'Adding: {arc_path}')
                zipf.write(file_path, arc_path)
"

cd ..
echo "✅ Lambda package created: lambda-deployment.zip ($(du -h lambda-deployment.zip | cut -f1))"

# Verify zip contents
echo "📋 Zip file contents:"
python3 -c "import zipfile; z=zipfile.ZipFile('lambda-deployment.zip'); [print(f'  {f}') for f in sorted(z.namelist()[:10])]"

# Clean up build directory
rm -rf lambda-build

echo "🎉 Build complete!"