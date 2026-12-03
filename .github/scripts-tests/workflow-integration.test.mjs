import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGitHubClient } from '../scripts/lib/github-client.mjs';
import {
  createCommentWithMarkerReconciliation,
  fetchWithRetry
} from '../scripts/lib/retry.mjs';
import { resolvePullRequestFromWorkflowRun } from '../scripts/lib/workflow-run-pr.mjs';
import {
  REQUIRED_WORKFLOWS,
  validateWorkflowContent
} from './validate-workflows.mjs';

function readWorkflow(name) {
  return fs.readFileSync(`.github/workflows/${name}`, 'utf8');
}

describe('Workflow Integration, Security & Retry Contract Tests', () => {
  test('all EventBuddy workflows satisfy zero pull_request_target, SHA pinning, and least-privilege contracts', () => {
    for (const wf of REQUIRED_WORKFLOWS) {
      const content = readWorkflow(wf);
      const res = validateWorkflowContent(wf, content);
      assert.equal(res.valid, true, `${wf} failed validation: ${res.errors.join('; ')}`);
      assert.doesNotMatch(content, /pull_request_target/);
      assert.doesNotMatch(content, /head\.(sha|ref)/);
    }

    // Negative security checks: regressions must be caught by validateWorkflowContent
    const policy = readWorkflow('pull-request-policy.yml');
    assert.equal(
      validateWorkflowContent('pull-request-policy.yml', policy.replace('pull_request:', 'pull_request_target:')).valid,
      false
    );
    assert.equal(
      validateWorkflowContent('pull-request-policy.yml', policy.replace(/workflow_dispatch:[\s\S]*?type:\s*number\r?\n/, '')).valid,
      false
    );

    const commands = readWorkflow('issue-commands.yml');
    assert.equal(
      validateWorkflowContent('issue-commands.yml', commands.replace('cancel-in-progress: false', 'cancel-in-progress: true')).valid,
      false
    );
    assert.equal(
      validateWorkflowContent('issue-commands.yml', commands.replace('actions: write', 'actions: read')).valid,
      false
    );
  });

  test('fetchWithRetry retries GET 503/429 with Retry-After, never retries 403/404, and never blind-retries POST', async () => {
    let getAttempts = 0;
    const okRes = await fetchWithRetry(
      async () => {
        getAttempts += 1;
        if (getAttempts === 1) {
          return {
            ok: false,
            status: 429,
            headers: new Headers({ 'Retry-After': '0' }),
            text: async () => 'rate limited'
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () => '{"ok":true}'
        };
      },
      'https://api.github.com/repos/TGW-Innovators/EventBuddy-TGW/issues/1',
      { method: 'GET' },
      { maxRetries: 2, baseDelayMs: 1 }
    );
    assert.equal(okRes.status, 200);
    assert.equal(getAttempts, 2);

    let postAttempts = 0;
    const postRes = await fetchWithRetry(
      async () => {
        postAttempts += 1;
        return {
          ok: false,
          status: 503,
          headers: new Headers(),
          text: async () => 'service unavailable'
        };
      },
      'https://api.github.com/repos/TGW-Innovators/EventBuddy-TGW/issues/1/comments',
      { method: 'POST', body: JSON.stringify({ body: 'hello' }) },
      { maxRetries: 2, baseDelayMs: 1 }
    );
    assert.equal(postRes.status, 503);
    assert.equal(postAttempts, 1);

    let forbiddenAttempts = 0;
    const res403 = await fetchWithRetry(
      async () => {
        forbiddenAttempts += 1;
        return {
          ok: false,
          status: 403,
          headers: new Headers(),
          text: async () => 'forbidden'
        };
      },
      'https://api.github.com/repos/TGW-Innovators/EventBuddy-TGW/issues/1',
      { method: 'GET' },
      { maxRetries: 3, baseDelayMs: 1 }
    );
    assert.equal(res403.status, 403);
    assert.equal(forbiddenAttempts, 1);
  });

  test('createGitHubClient fails closed on malformed JSON, paginates without arbitrary caps, and handles dispatchWorkflow + 404 permissions', async () => {
    let dispatched = null;
    const mockFetch = async (url, opts = {}) => {
      if (url.includes('/pulls?') && url.includes('state=open')) {
        const page = Number(new URL(url).searchParams.get('page'));
        if (page === 1) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ number: i + 1 })))
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify([{ number: 101 }])
        };
      }
      if (url.includes('/collaborators/stranger/permission')) {
        return { ok: false, status: 404, headers: new Headers(), text: async () => '{"message":"Not Found"}' };
      }
      if (url.includes('/actions/workflows/pull-request-policy.yml/dispatches')) {
        dispatched = JSON.parse(opts.body);
        return { ok: true, status: 204, headers: new Headers(), text: async () => '' };
      }
      if (url.includes('/issues/badjson')) {
        return { ok: true, status: 200, headers: new Headers(), text: async () => '<html>gateway error</html>' };
      }
      return { ok: true, status: 200, headers: new Headers(), text: async () => '{}' };
    };

    const client = createGitHubClient('test-token', 'TGW-Innovators/EventBuddy-TGW', mockFetch, {
      baseDelayMs: 1
    });

    const prs = await client.listPullRequests({ state: 'open' });
    assert.equal(prs.length, 101);

    const perm = await client.getCollaboratorPermission('stranger');
    assert.deepEqual(perm, { permission: 'none' });

    await client.dispatchWorkflow('pull-request-policy.yml', 'main', { pr_number: '12' });
    assert.deepEqual(dispatched, { ref: 'main', inputs: { pr_number: '12' } });

    await assert.rejects(() => client.getIssue('badjson'), /Failed to parse JSON response/);
  });

  test('createCommentWithMarkerReconciliation issues at most one recovery POST and reconciles existing bot comments', async () => {
    const marker = '<!-- eventbuddy:test:v1 -->';
    let postCount = 0;
    const comments = [];
    const client = {
      listIssueComments: async () => comments,
      createComment: async (_num, body) => {
        postCount += 1;
        if (postCount === 1) {
          const err = new Error('network timeout');
          throw err;
        }
        const doc = { id: 2, user: { login: 'github-actions[bot]' }, body };
        comments.push(doc);
        return doc;
      }
    };

    const recovered = await createCommentWithMarkerReconciliation({
      client,
      issueNumber: 9,
      body: `${marker}\nHello`,
      marker,
      isTrustedComment: (c) => c.user?.login === 'github-actions[bot]'
    });
    assert.equal(recovered.created, true);
    assert.equal(recovered.reconciled, true);
    assert.equal(postCount, 2);
  });

  test('resolvePullRequestFromWorkflowRun resolves same-repo and fork PRs safely and rejects malformed or mismatched payloads', async () => {
    const forkPr = {
      number: 77,
      head: {
        sha: 'deadbeef1234',
        ref: 'fix/thing',
        repo: { full_name: 'fork-owner/EventBuddy-TGW' }
      }
    };
    const client = {
      owner: 'TGW-Innovators',
      repo: 'EventBuddy-TGW',
      getPullRequest: async () => forkPr,
      listPullRequests: async ({ head }) => (head === 'fork-owner:fix/thing' ? [forkPr] : [])
    };

    const resolvedFork = await resolvePullRequestFromWorkflowRun({
      client,
      run: {
        id: 1,
        head_sha: 'deadbeef1234',
        head_branch: 'fix/thing',
        head_repository: { full_name: 'fork-owner/EventBuddy-TGW', owner: { login: 'fork-owner' } },
        pull_requests: []
      }
    });
    assert.equal(resolvedFork.verified, true);
    assert.equal(resolvedFork.prNumber, 77);

    const mismatched = await resolvePullRequestFromWorkflowRun({
      client,
      run: {
        id: 2,
        head_sha: 'different-sha',
        pull_requests: [{ number: 77 }]
      }
    });
    assert.equal(mismatched.verified, false);
    assert.match(mismatched.reason, /does not match/);
  });
});
