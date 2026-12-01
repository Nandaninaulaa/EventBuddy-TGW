import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPullRequestLabels } from '../scripts/pr-label-check.mjs';

describe('Pull Request WOCS Label Check', () => {
  test('passes non-WOCS PR without requiring WOCS labels', async () => {
    const client = {
      getPullRequest: async () => ({
        number: 7,
        draft: false,
        body: 'Closes #1',
        labels: [{ name: 'documentation' }]
      }),
      getIssue: async () => ({ number: 1, labels: [{ name: 'documentation' }] })
    };

    const res = await checkPullRequestLabels({
      client,
      prNumber: 7,
      retryDelayMs: 0
    });
    assert.equal(res.ok, true);
    assert.equal(res.isWocs, false);
    assert.equal(res.attempts, 1);
  });

  test('retries boundedly until asynchronous WOCS labels settle', async () => {
    let calls = 0;
    let sleepCalls = 0;
    const client = {
      getPullRequest: async () => {
        calls += 1;
        return {
          number: 8,
          draft: false,
          body: 'Closes #2',
          labels:
            calls < 2
              ? [{ name: 'wocs' }]
              : [{ name: 'wocs' }, { name: 'level 2' }]
        };
      },
      getIssue: async () => ({ number: 2, labels: [{ name: 'wocs' }] })
    };

    const res = await checkPullRequestLabels({
      client,
      prNumber: 8,
      maxAttempts: 3,
      retryDelayMs: 10,
      sleepFn: async () => {
        sleepCalls += 1;
      }
    });

    assert.equal(res.ok, true);
    assert.equal(res.attempts, 2);
    assert.equal(sleepCalls, 1);
  });

  test('fails on missing or conflicting WOCS difficulty labels', async () => {
    const conflictClient = {
      getPullRequest: async () => ({
        number: 9,
        draft: false,
        body: 'Closes #2',
        labels: [{ name: 'wocs' }, { name: 'level 1' }, { name: 'level 2' }]
      }),
      getIssue: async () => ({ number: 2, labels: [{ name: 'wocs' }] })
    };

    const res = await checkPullRequestLabels({
      client: conflictClient,
      prNumber: 9,
      maxAttempts: 2,
      retryDelayMs: 0
    });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('Multiple WOCS difficulty labels')));
  });
});
