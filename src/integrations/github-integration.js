import { Octokit } from '@octokit/rest';
import fetch from 'node-fetch';

export class GithubIntegration {
  constructor() {
    this.octokit = new Octokit({
      auth: process.env.GITHUB_TOKEN,
      request: {
        // Disable SSL certificate verification for development
        // Remove this in production!
        agent: process.env.NODE_ENV === 'development' ? undefined : undefined,
      }
    });
  }

  // **NEW: Get ALL IaC files from target branch for complete infrastructure view**
  async getAllIacFiles(repository, pullRequestNumber) {
    const [owner, repo] = repository.split('/');
    const iacExtensions = ['.tf', '.tf.json', '.ts', '.js', '.py'];
    
    try {
      // Get target branch (usually main/master) to analyze complete infrastructure
      const pullRequest = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: pullRequestNumber,
      });
      
      const targetBranch = pullRequest.data.base.ref;
      console.log(`🌿 Scanning target branch '${targetBranch}' for all IaC files...`);
      
      // Recursively get all files from repository
      const allFiles = await this.getAllRepositoryFiles(owner, repo, targetBranch);
      
      console.log(`🔍 Debug: Total files found in repository: ${allFiles.length}`);
      
      // Log first 10 files for debugging
      if (allFiles.length > 0) {
        console.log('📁 First 10 files in repository:', allFiles.slice(0, 10).map(f => f.path));
      }
      
      // Filter for IaC files
      const iacFiles = allFiles.filter(file => 
        iacExtensions.some(ext => file.path.endsWith(ext)) && 
        !file.path.includes('node_modules/') &&
        !file.path.includes('.git/') &&
        file.type === 'file'
      );
      
      console.log(`📋 Found ${iacFiles.length} IaC files in repository`);
      console.log(`🎯 Looking for extensions: ${iacExtensions.join(', ')}`);
      
      if (iacFiles.length === 0 && allFiles.length > 0) {
        console.log('⚠️  No IaC files found. Repository contains:');
        const fileExtensions = [...new Set(allFiles.map(f => {
          const ext = f.path.split('.').pop();
          return ext ? `.${ext}` : 'no-extension';
        }))];
        console.log(`📄 File extensions in repository: ${fileExtensions.join(', ')}`);
      }
      
      return iacFiles;
      
    } catch (error) {
      console.error('Failed to get all IaC files:', error);
      return [];
    }
  }

  // **NEW: Recursively get all files from repository**
  async getAllRepositoryFiles(owner, repo, branch, path = '') {
    try {
      console.log(`🔍 Scanning directory: "${path}" in branch "${branch}"`);
      
      const response = await this.octokit.repos.getContent({
        owner,
        repo,
        path,
        ref: branch,
      });

      const files = [];
      const items = Array.isArray(response.data) ? response.data : [response.data];
      
      console.log(`📂 Found ${items.length} items in directory "${path}"`);

      for (const item of items) {
        console.log(`  - ${item.type}: ${item.path}`);
        
        if (item.type === 'file') {
          files.push(item);
        } else if (item.type === 'dir') {
          console.log(`🔽 Recursively scanning subdirectory: ${item.path}`);
          // Recursively scan subdirectories
          const subFiles = await this.getAllRepositoryFiles(owner, repo, branch, item.path);
          console.log(`📁 Found ${subFiles.length} files in subdirectory: ${item.path}`);
          files.push(...subFiles);
        }
      }

      console.log(`📋 Total files collected from "${path}": ${files.length}`);
      return files;
    } catch (error) {
      console.error(`❌ Failed to scan directory "${path}":`, error.message);
      if (error.status === 404) {
        console.error(`❌ Directory "${path}" not found in branch "${branch}"`);
      }
      return [];
    }
  }

  // **NEW: Fetch content for all IaC files**
  async fetchAllFileContents(repository, pullRequestNumber, allIacFiles) {
    const [owner, repo] = repository.split('/');
    const fileContents = {};

    try {
      const pullRequest = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: pullRequestNumber,
      });

      const targetBranch = pullRequest.data.base.ref;

      const fetchPromises = allIacFiles.map(async (file) => {
        try {
          const response = await this.octokit.repos.getContent({
            owner,
            repo,
            path: file.path,
            ref: targetBranch,
          });

          if (response.data.type === 'file') {
            const content = Buffer.from(response.data.content, 'base64').toString('utf8');
            fileContents[file.path] = content;
            console.log(`✅ Fetched: ${file.path} (${content.length} chars)`);
          }
        } catch (error) {
          console.error(`Failed to fetch ${file.path}:`, error.message);
          fileContents[file.path] = null;
        }
      });

      await Promise.all(fetchPromises);
    } catch (error) {
      console.error('Failed to fetch all file contents:', error);
    }

    return fileContents;
  }

  // **LEGACY: Fetch only changed files (kept for backward compatibility)**
  async fetchFileContents(repository, pullRequestNumber, filePaths) {
    const [owner, repo] = repository.split('/');
    const fileContents = {};

    try {
      const pullRequest = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: pullRequestNumber,
      });

      const headSha = pullRequest.data.head.sha;

      const fetchPromises = filePaths.map(async (filePath) => {
        try {
          const response = await this.octokit.repos.getContent({
            owner,
            repo,
            path: filePath,
            ref: headSha,
          });

          if (response.data.type === 'file') {
            const content = Buffer.from(response.data.content, 'base64').toString('utf8');
            fileContents[filePath] = content;
          }
        } catch (error) {
          console.error(`Failed to fetch ${filePath}:`, error.message);
          fileContents[filePath] = null;
        }
      });

      await Promise.all(fetchPromises);
    } catch (error) {
      console.error('Failed to fetch PR details:', error);
      throw new Error(`Failed to fetch file contents: ${error.message}`);
    }

    return fileContents;
  }

  async getChangedFiles(repository, pullRequestNumber) {
    const [owner, repo] = repository.split('/');

    try {
      const files = await this.octokit.pulls.listFiles({
        owner,
        repo,
        pull_number: pullRequestNumber,
      });

      return files.data
        .filter(file => file.status !== 'removed')
        .map(file => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          patch: file.patch,
        }));
    } catch (error) {
      console.error('Failed to get changed files:', error);
      throw new Error(`Failed to get changed files: ${error.message}`);
    }
  }

  async postComment(repository, pullRequestNumber, comment) {
    const [owner, repo] = repository.split('/');

    try {
      const existingComments = await this.octokit.issues.listComments({
        owner,
        repo,
        issue_number: pullRequestNumber,
      });

      const botComments = existingComments.data.filter(comment =>
        comment.body.includes('Generated by IaC Architecture Generator')
      );

      if (botComments.length > 0) {
        const latestBotComment = botComments[botComments.length - 1];
        
        const updatedComment = await this.octokit.issues.updateComment({
          owner,
          repo,
          comment_id: latestBotComment.id,
          body: comment,
        });

        return updatedComment.data;
      } else {
        const newComment = await this.octokit.issues.createComment({
          owner,
          repo,
          issue_number: pullRequestNumber,
          body: comment,
        });

        return newComment.data;
      }
    } catch (error) {
      console.error('Failed to post comment:', error);
      throw new Error(`Failed to post GitHub comment: ${error.message}`);
    }
  }

  async uploadImage(repository, imagePath, fileName) {
    const [owner, repo] = repository.split('/');
    
    try {
      const fs = await import('fs/promises');
      const imageBuffer = await fs.readFile(imagePath);
      const base64Content = imageBuffer.toString('base64');

      const response = await this.octokit.repos.createOrUpdateFileContents({
        owner,
        repo,
        path: `diagrams/${fileName}`,
        message: `Add infrastructure diagram: ${fileName}`,
        content: base64Content,
        branch: 'main',
      });

      return response.data.content.html_url;
    } catch (error) {
      console.error('Failed to upload image:', error);
      throw new Error(`Failed to upload diagram image: ${error.message}`);
    }
  }

  async createGist(files, description = 'Infrastructure Diagram', isPublic = true) {
    try {
      const gistFiles = {};
      
      for (const [filename, content] of Object.entries(files)) {
        if (typeof content === 'string') {
          gistFiles[filename] = { content };
        } else if (content.path) {
          const fs = await import('fs/promises');
          const fileContent = await fs.readFile(content.path, 'utf8');
          gistFiles[filename] = { content: fileContent };
        }
      }

      const gist = await this.octokit.gists.create({
        files: gistFiles,
        description,
        public: isPublic,
      });

      return gist.data.html_url;
    } catch (error) {
      console.error('Failed to create gist:', error);
      throw new Error(`Failed to create gist: ${error.message}`);
    }
  }

  async uploadImageToImgur(imagePath) {
    try {
      const fs = await import('fs/promises');
      const imageBuffer = await fs.readFile(imagePath);
      const base64Image = imageBuffer.toString('base64');

      const response = await fetch('https://api.imgur.com/3/image', {
        method: 'POST',
        headers: {
          'Authorization': `Client-ID ${process.env.IMGUR_CLIENT_ID}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: base64Image,
          type: 'base64',
          title: 'Infrastructure Diagram',
          description: 'Generated infrastructure diagram',
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        return data.data.link;
      } else {
        throw new Error(`Imgur API error: ${data.data.error}`);
      }
    } catch (error) {
      console.error('Failed to upload to Imgur:', error);
      throw new Error(`Failed to upload image to Imgur: ${error.message}`);
    }
  }

  async processWebhookEvent(eventType, payload) {
    if (eventType !== 'pull_request') {
      return { processed: false, reason: 'Not a pull request event' };
    }

    const { action, pull_request, repository } = payload;
    
    if (!['opened', 'synchronized', 'reopened'].includes(action)) {
      return { processed: false, reason: `Action '${action}' not supported` };
    }

    const changedFiles = await this.getChangedFiles(
      repository.full_name,
      pull_request.number
    );

    const iacFiles = changedFiles.filter(file =>
      file.filename.endsWith('.tf') ||
      file.filename.endsWith('.ts') ||
      file.filename.endsWith('.py') ||
      file.filename.match(/\.tf\.json$/)
    );

    if (iacFiles.length === 0) {
      return { processed: false, reason: 'No IaC files in changes' };
    }

    return {
      processed: true,
      repository: repository.full_name,
      pull_request_number: pull_request.number,
      changed_files: iacFiles.map(f => f.filename),
      trigger_analysis: true,
    };
  }

  async getPullRequestDetails(repository, pullRequestNumber) {
    const [owner, repo] = repository.split('/');

    try {
      const pullRequest = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: pullRequestNumber,
      });

      return {
        title: pullRequest.data.title,
        body: pullRequest.data.body,
        head_sha: pullRequest.data.head.sha,
        base_sha: pullRequest.data.base.sha,
        head_branch: pullRequest.data.head.ref,
        base_branch: pullRequest.data.base.ref,
        author: pullRequest.data.user.login,
        created_at: pullRequest.data.created_at,
        updated_at: pullRequest.data.updated_at,
      };
    } catch (error) {
      console.error('Failed to get PR details:', error);
      throw new Error(`Failed to get pull request details: ${error.message}`);
    }
  }

  async addLabels(repository, pullRequestNumber, labels) {
    const [owner, repo] = repository.split('/');

    try {
      await this.octokit.issues.addLabels({
        owner,
        repo,
        issue_number: pullRequestNumber,
        labels,
      });
    } catch (error) {
      console.error('Failed to add labels:', error);
    }
  }

  async requestReview(repository, pullRequestNumber, reviewers) {
    const [owner, repo] = repository.split('/');

    try {
      await this.octokit.pulls.requestReviewers({
        owner,
        repo,
        pull_number: pullRequestNumber,
        reviewers,
      });
    } catch (error) {
      console.error('Failed to request review:', error);
    }
  }
}