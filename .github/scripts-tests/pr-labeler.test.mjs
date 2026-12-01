import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyChangedFiles,
  parseLabelerConfig
} from '../scripts/lib/labeler-config.mjs';
import { handlePullRequestLabeling } from '../scripts/pr-labeler.mjs';

describe('Pull Request Category Labeler Automation', () => {
  test('parseLabelerConfig ignores unauthorized WOCS labels and matches EventBuddy paths cleanly', () => {
    const rules = parseLabelerConfig(`
backend:
  - changed-files:
      - any-glob-to-any-file:
          - "backend/**"
wocs:
  - changed-files:
      - any-glob-to-any-file:
          - "**/*"
level 2:
  - changed-files:
      - any-glob-to-any-file:
          - "**/*"
testing:
  - changed-files:
      - any-glob-to-any-file:
          - "**/*.test.*"
`);

    assert.deepEqual(Object.keys(rules), ['backend', 'testing']);
    const matched = classifyChangedFiles(
      [{ filename: 'backend/routes/rounds.js' }, { filename: 'backend/tests/rounds.test.js' }],
      rules
    );
    assert.deepEqual(matched, ['backend', 'testing']);
  });

  test('applies missing category labels additively, preserves manual labels, creates missing repo labels race-safely on 422, and verifies final PR state', async () => {
    let prLabels = [{ name: 'wocs' }, { name: 'level 2' }];
    const repoLabels = [{ name: 'documentation' }];
    let createCalls = 0;

    const client = {
      owner: 'TGW-Innovators',
      repo: 'EventBuddy-TGW',
      getPullRequest: async () => ({
        number: 18,
        state: 'open',
        user: { login: 'contributor-a', type: 'User' },
        labels: prLabels
      }),
      listPullRequestFiles: async () => [
        { filename: 'backend/routes/rounds.js' },
        { filename: 'backend/tests/rounds.test.js' },
        { filename: '.github/workflows/ci.yml' }
      ],
      listRepositoryLabels: async () => repoLabels,
      createLabel: async (def) => {
        createCalls += 1;
        if (def.name === 'backend') {
          // Simulate concurrent creation race returning 422
          repoLabels.push({ name: 'backend' });
          const err = new Error('GitHub API POST /labels failed with HTTP 422: already_exists');
          err.status = 422;
          throw err;
        }
        repoLabels.push({ name: def.name });
        return { name: def.name };
      },
      addLabels: async (num, labels) => {
        for (const name of labels) {
          prLabels.push({ name });
        }
        return prLabels;
      }
    };

    const result = await handlePullRequestLabeling({
      client,
      dispatchPrNumber: 18
    });

    assert.equal(result.handled, true);
    assert.equal(result.action, 'labels_applied');
    assert.ok(createCalls >= 1);
    assert.deepEqual(
      result.appliedLabels.sort(),
      ['backend', 'ci', 'github-actions', 'testing']
    );
    // Existing manual WOCS labels untouched
    assert.ok(result.finalLabels.includes('wocs'));
    assert.ok(result.finalLabels.includes('level 2'));
    assert.ok(!result.appliedLabels.includes('wocs'));
    assert.ok(!result.appliedLabels.includes('level 1'));
  });

  test('excludes bot PRs and surfaces HTTP 403 permission failures transparently', async () => {
    const botClient = {
      getPullRequest: async () => ({
        number: 3,
        state: 'open',
        user: { login: 'dependabot[bot]', type: 'Bot' },
        labels: []
      })
    };

    const botRes = await handlePullRequestLabeling({ client: botClient, dispatchPrNumber: 3 });
    assert.equal(botRes.handled, false);
    assert.equal(botRes.action, 'skipped_bot_author');

    const deniedClient = {
      getPullRequest: async () => ({
        number: 22,
        state: 'open',
        user: { login: 'human-user', type: 'User' },
        labels: []
      }),
      listPullRequestFiles: async () => [{ filename: 'frontend/src/App.jsx' }],
      listRepositoryLabels: async () => [{ name: 'frontend' }],
      addLabels: async () => {
        const err = new Error('GitHub API POST /issues/22/labels failed with HTTP 403: Resource not accessible by integration');
        err.status = 403;
        throw err;
      }
    };

    await assert.rejects(
      () => handlePullRequestLabeling({ client: deniedClient, dispatchPrNumber: 22 }),
      /HTTP 403.*Workflow permissions/i
    );
  });
});
