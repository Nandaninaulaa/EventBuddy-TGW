import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { handleIssueOpened } from '../scripts/issue-intake.mjs';
import { MARKERS } from '../scripts/lib/constants.mjs';

function makeMockClient({ comments = [], failList = false } = {}) {
  const created = [];
  return {
    owner: 'TGW-Innovators',
    repo: 'EventBuddy-TGW',
    created,
    listComments: async () => {
      if (failList) {
        throw new Error('GitHub API GET /issues/10/comments failed with HTTP 500');
      }
      return comments;
    },
    createComment: async (issueNumber, body) => {
      created.push({ issueNumber, body });
      return { id: 100 };
    }
  };
}

describe('Issue Intake Automation', () => {
  test('posts one onboarding welcome comment for human-created issues', async () => {
    const client = makeMockClient();
    const res = await handleIssueOpened({
      client,
      event: {
        action: 'opened',
        issue: {
          number: 10,
          user: { login: 'new-contributor', type: 'User' }
        }
      }
    });

    assert.equal(res.handled, true);
    assert.equal(res.action, 'welcome_posted');
    assert.equal(client.created.length, 1);
    assert.ok(client.created[0].body.includes(MARKERS.ISSUE_INTAKE));
    assert.ok(client.created[0].body.includes('CONTRIBUTING.md'));
    assert.ok(client.created[0].body.includes('SECURITY.md'));
    assert.ok(client.created[0].body.includes('automatically assign yourself'));
    assert.ok(!/confirmation.*before work begins/i.test(client.created[0].body));
    assert.ok(!client.created[0].body.includes('discord.gg'));
  });

  test('ignores bot authors and pull requests', async () => {
    const client = makeMockClient();

    const botRes = await handleIssueOpened({
      client,
      event: {
        action: 'opened',
        issue: { number: 11, user: { login: 'dependabot[bot]', type: 'Bot' } }
      }
    });
    assert.equal(botRes.handled, false);

    const prRes = await handleIssueOpened({
      client,
      event: {
        action: 'opened',
        issue: { number: 12, user: { login: 'alice', type: 'User' }, pull_request: {} }
      }
    });
    assert.equal(prRes.handled, false);
    assert.equal(client.created.length, 0);
  });

  test('prevents duplicate welcome comments using stable HTML marker', async () => {
    const client = makeMockClient({
      comments: [{ id: 1, body: `${MARKERS.ISSUE_INTAKE}\nAlready welcomed` }]
    });

    const res = await handleIssueOpened({
      client,
      event: {
        action: 'opened',
        issue: { number: 13, user: { login: 'alice', type: 'User' } }
      }
    });

    assert.equal(res.handled, false);
    assert.equal(client.created.length, 0);
  });

  test('fails clearly on GitHub API errors instead of posting duplicate welcomes', async () => {
    const client = makeMockClient({ failList: true });
    await assert.rejects(
      () =>
        handleIssueOpened({
          client,
          event: {
            action: 'opened',
            issue: { number: 10, user: { login: 'alice', type: 'User' } }
          }
        }),
      /HTTP 500/
    );
    assert.equal(client.created.length, 0);
  });

  test('rejects malformed payloads cleanly', async () => {
    const client = makeMockClient();
    await assert.rejects(
      () => handleIssueOpened({ client, event: { action: 'opened', issue: {} } }),
      /Malformed issue event payload/
    );
  });
});
