#!/usr/bin/env node

import fetch from 'node-fetch';

// Mock GitHub PR webhook payload
const testPayload = {
  action: 'opened',
  pull_request: {
    number: 123,
    title: 'Add new infrastructure components',
    user: {
      login: 'test-user'
    },
    head: {
      sha: 'abc123',
      ref: 'feature/new-infra'
    },
    base: {
      sha: 'def456',
      ref: 'main'
    }
  },
  repository: {
    full_name: 'test-org/test-repo',
    name: 'test-repo'
  }
};

async function testWebhook() {
  console.log('🧪 Testing webhook endpoint...\n');

  try {
    const response = await fetch('http://localhost:8124/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'pull_request',
        'User-Agent': 'GitHub-Hookshot/test'
      },
      body: JSON.stringify(testPayload)
    });

    console.log(`Status: ${response.status} ${response.statusText}`);
    
    const responseText = await response.text();
    console.log('Response:', responseText);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testWebhook();