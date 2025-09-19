#!/usr/bin/env node

import { Octokit } from '@octokit/rest';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testGitHubToken() {
  console.log('🔍 Testing GitHub Token...\n');

  const token = process.env.GITHUB_TOKEN;
  
  if (!token) {
    console.log('❌ GITHUB_TOKEN not found in environment variables');
    console.log('   Please check your .env file');
    process.exit(1);
  }

  console.log(`📝 Token found: ${token.substring(0, 10)}...${token.slice(-8)}`);

  const octokit = new Octokit({
    auth: token,
  });

  try {
    // Test 1: Get authenticated user info
    console.log('1️⃣ Testing authentication...');
    const { data: user } = await octokit.rest.users.getAuthenticated();
    console.log(`   ✅ Authenticated as: ${user.login}`);
    console.log(`   📧 Email: ${user.email || 'Not public'}`);
    console.log(`   🏢 Company: ${user.company || 'Not specified'}`);

    // Test 2: Check rate limits
    console.log('\n2️⃣ Checking API rate limits...');
    const { data: rateLimit } = await octokit.rest.rateLimit.get();
    const core = rateLimit.resources.core;
    console.log(`   📊 Core API: ${core.remaining}/${core.limit} requests remaining`);
    console.log(`   🔄 Resets at: ${new Date(core.reset * 1000).toLocaleString()}`);

    // Test 3: List user repositories (to test repo access)
    console.log('\n3️⃣ Testing repository access...');
    const { data: repos } = await octokit.rest.repos.listForAuthenticatedUser({
      per_page: 5,
      sort: 'updated'
    });
    console.log(`   📁 Found ${repos.length} recent repositories:`);
    repos.forEach((repo, i) => {
      console.log(`   ${i + 1}. ${repo.full_name} (${repo.private ? 'private' : 'public'})`);
    });

    // Test 4: Check token scopes
    console.log('\n4️⃣ Checking token permissions...');
    const response = await octokit.request('GET /user');
    const scopes = response.headers['x-oauth-scopes'];
    console.log(`   🔐 Token scopes: ${scopes || 'No scopes header'}`);

    console.log('\n✅ GitHub token is working correctly!');
    console.log('\n📋 Summary:');
    console.log(`   • User: ${user.login}`);
    console.log(`   • Rate limit: ${core.remaining}/${core.limit}`);
    console.log(`   • Scopes: ${scopes || 'Unknown'}`);

    // Recommendations
    console.log('\n💡 Recommendations:');
    if (scopes && !scopes.includes('repo')) {
      console.log('   ⚠️  Consider adding "repo" scope for full repository access');
    }
    if (core.remaining < 100) {
      console.log('   ⚠️  Low rate limit remaining - consider waiting before heavy usage');
    }

  } catch (error) {
    console.log('❌ GitHub API test failed:');
    console.log(`   Error: ${error.message}`);
    
    if (error.status === 401) {
      console.log('   🔐 Authentication failed - check if token is valid');
    } else if (error.status === 403) {
      console.log('   🚫 Forbidden - check token permissions/scopes');
    } else if (error.status === 404) {
      console.log('   🔍 Not found - check if resource exists and token has access');
    }
    
    console.log(`   Status: ${error.status}`);
    process.exit(1);
  }
}

testGitHubToken();