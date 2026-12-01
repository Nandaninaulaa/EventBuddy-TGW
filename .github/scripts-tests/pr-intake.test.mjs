import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { handlePullRequestIntake } from '../scripts/pr-intake.mjs';
import { MARKERS } from '../scripts/lib/constants.mjs';

describe('Pull Request Intake Automation', () => {
  test('posts one contributor welcome via SHA-verified workflow_run for fork PR without claiming CI completed', async () => {
    const comments = [];
    const client = {
      owner: 'TGW-Innovators',
      repo: 'EventBuddy-TGW',
      listPullRequests: async () => [
        {
          number: 42,
          state: 'open',
          user: { login: 'wocs-dev', type: 'User' },
          head: { sha: 'deadbeef1234' }
        }
      ],
      getPullRequest: async () => ({
        number: 42,
        state: 'open',
        user: { login: 'wocs-dev', type: 'User' },
        head: { sha: 'deadbeef1234' }
      }),
      listComments: async () => comments,
      createComment: async (prNum, body) => {
        const doc = {
          id: 900,
          body,
          user: { login: 'github-actions[bot]', type: 'Bot' }
        };
        comments.push(doc);
        return doc;
      }
    };

    const event = {
      workflow_run: {
        id: 5001,
        head_sha: 'deadbeef1234',
        head_branch: 'fix/docs',
        head_repository: { owner: { login: 'fork-user' } },
        pull_requests: [] // Empty on fork PRs
      }
    };

    const first = await handlePullRequestIntake({ client, event });
    assert.equal(first.handled, true);
    assert.equal(first.action, 'pr_intake_welcome_posted');
    assert.equal(comments.length, 1);
    assert.ok(comments[0].body.includes(MARKERS.PR_INTAKE));
    assert.ok(comments[0].body.includes('CONTRIBUTING.md'));
    assert.ok(comments[0].body.includes('`main`'));
    assert.ok(!/All required CI checks passed/i.test(comments[0].body));

    // Replaying/reopening does not post duplicate comment
    const second = await handlePullRequestIntake({ client, event });
    assert.equal(second.handled, false);
    assert.equal(second.action, 'already_welcomed');
    assert.equal(comments.length, 1);
  });

  test('ignores bot PRs and resists human-spoofed intake markers', async () => {
    const comments = [
      {
        id: 1,
        body: `${MARKERS.PR_INTAKE} spoofed`,
        user: { login: 'attacker', type: 'User' }
      }
    ];
    let createdCount = 0;

    const client = {
      owner: 'TGW-Innovators',
      repo: 'EventBuddy-TGW',
      listComments: async () => comments,
      createComment: async () => {
        createdCount += 1;
        return { id: 2 };
      }
    };

    const botResult = await handlePullRequestIntake({
      client,
      event: {
        action: 'opened',
        pull_request: {
          number: 5,
          state: 'open',
          user: { login: 'dependabot[bot]', type: 'Bot' }
        }
      }
    });
    assert.equal(botResult.handled, false);
    assert.equal(createdCount, 0);

    const humanResult = await handlePullRequestIntake({
      client,
      event: {
        action: 'opened',
        pull_request: {
          number: 6,
          state: 'open',
          user: { login: 'contributor-1', type: 'User' }
        }
      }
    });
    assert.equal(humanResult.handled, true);
    assert.equal(createdCount, 1);
  });

  test('surfaces HTTP 403 permission error transparently without asking for PAT', async () => {
    const client = {
      owner: 'TGW-Innovators',
      repo: 'EventBuddy-TGW',
      listComments: async () => [],
      createComment: async () => {
        const err = new Error('GitHub API POST /issues/10/comments failed with HTTP 403: Resource not accessible by integration');
        err.status = 403;
        throw err;
      }
    };

    await assert.rejects(
      () =>
        handlePullRequestIntake({
          client,
          event: {
            action: 'opened',
            pull_request: {
              number: 10,
              state: 'open',
              user: { login: 'dev', type: 'User' }
            }
          }
        }),
      /HTTP 403.*Workflow permissions/i
    );
  });
});
