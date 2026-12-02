import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleIssueComment,
  isAuthorizedMaintainer,
  parseMentorAllowlist
} from '../scripts/issue-command.mjs';
import { WHATSAPP_COMMUNITY_URL } from '../scripts/lib/constants.mjs';
import { buildClaimConfirmationMarker } from '../scripts/lib/response-templates.mjs';

function makeIssueCommandClient(overrides = {}) {
  const state = {
    issue: {
      number: 25,
      state: 'open',
      locked: false,
      assignees: [],
      labels: [{ name: 'documentation' }],
      ...(overrides.issue || {})
    },
    pr: {
      number: 25,
      state: 'open',
      user: { login: 'contributor-a' },
      body: '## Description\nFix docs\n\nCloses #25',
      labels: [],
      ...(overrides.pr || {})
    },
    linkedIssue: {
      number: 25,
      state: 'open',
      assignees: [{ login: 'contributor-a' }],
      labels: [{ name: 'wocs' }],
      ...(overrides.linkedIssue || {})
    },
    comments: [...(overrides.comments || [])],
    permissions: {
      'maintainer-1': 'maintain',
      'admin-1': 'admin',
      'writer-1': 'write',
      'triage-1': 'triage',
      'reader-1': 'read',
      'contributor-a': 'read',
      ...(overrides.permissions || {})
    },
    calls: {
      createdComments: [],
      addedAssignees: [],
      removedAssignees: [],
      addedLabels: [],
      removedLabels: []
    }
  };

  let getIssueCount = 0;

  const client = {
    owner: 'TGW-Innovators',
    repo: 'EventBuddy-TGW',
    state,
    getIssue: async (num) => {
      getIssueCount += 1;
      if (typeof overrides.onGetIssue === 'function') {
        return overrides.onGetIssue(num, getIssueCount, state);
      }
      return num === state.linkedIssue.number && overrides.useLinkedOnGet
        ? state.linkedIssue
        : state.issue;
    },
    getPullRequest: async () => state.pr,
    listComments: async () => state.comments,
    createComment: async (num, body) => {
      if (typeof overrides.onCreateComment === 'function') {
        overrides.onCreateComment(num, body, state);
      }
      state.calls.createdComments.push({ num, body });
      state.comments.push({
        id: state.comments.length + 1,
        body,
        user: { login: 'github-actions[bot]', type: 'Bot' }
      });
      return { id: state.comments.length };
    },
    addAssignees: async (num, assignees) => {
      state.calls.addedAssignees.push({ num, assignees });
      if (overrides.failAddAssignees) {
        const err = new Error('GitHub API POST /assignees failed with HTTP 403: forbidden');
        err.status = 403;
        throw err;
      }
      if (overrides.simulateRaceAssignee) {
        state.issue.assignees.push({ login: overrides.simulateRaceAssignee });
      }
      if (!overrides.skipAddAssigneesEffect) {
        for (const a of assignees) {
          state.issue.assignees.push({ login: a });
        }
      }
      return state.issue;
    },
    removeAssignees: async (num, assignees) => {
      state.calls.removedAssignees.push({ num, assignees });
      const lower = new Set(assignees.map((a) => a.toLowerCase()));
      state.issue.assignees = state.issue.assignees.filter(
        (a) => !lower.has(a.login.toLowerCase())
      );
      return state.issue;
    },
    addLabels: async (num, labels) => {
      state.calls.addedLabels.push({ num, labels });
      for (const l of labels) {
        if (!state.pr.labels.some((x) => (x.name || x) === l)) {
          state.pr.labels.push({ name: l });
        }
      }
    },
    removeLabel: async (num, label) => {
      state.calls.removedLabels.push({ num, label });
      state.pr.labels = state.pr.labels.filter((x) => (x.name || x) !== label);
    },
    getCollaboratorPermission: async (username) => {
      if (overrides.failPermissionApi) {
        throw new Error('HTTP 500 Permission check failed');
      }
      return { permission: state.permissions[username] || 'none' };
    }
  };

  return client;
}

describe('Issue & PR Command Automation', () => {
  test('ignores bot comments and malformed payloads cleanly', async () => {
    const client = makeIssueCommandClient();

    const botRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'github-actions[bot]', type: 'Bot' }, body: '/claim' }
      }
    });
    assert.equal(botRes.handled, false);
    assert.equal(client.state.calls.createdComments.length, 0);

    await assert.rejects(
      () => handleIssueComment({ client, event: { action: 'created', issue: {} } }),
      /Malformed issue_comment payload/
    );
  });

  test('/claim automatically assigns the commenter, verifies assignment, posts WhatsApp invite, removes claim-intent flow, and is idempotent', async () => {
    const client = makeIssueCommandClient({
      issue: { number: 123, state: 'open', locked: false, assignees: [] }
    });
    const res1 = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 123 },
        comment: { user: { login: 'contributor123', type: 'User' }, body: '/claim' }
      }
    });

    assert.equal(res1.handled, true);
    assert.equal(res1.action, 'claimed');
    assert.equal(res1.assignee, 'contributor123');
    assert.equal(client.state.calls.addedAssignees.length, 1);
    assert.deepEqual(client.state.issue.assignees, [{ login: 'contributor123' }]);

    const confirmation = client.state.calls.createdComments[0].body;
    const expectedMarker = buildClaimConfirmationMarker('contributor123', 123);
    assert.ok(confirmation.includes(expectedMarker));
    assert.ok(confirmation.includes('@contributor123'));
    assert.ok(confirmation.includes('#123'));
    assert.ok(confirmation.includes(WHATSAPP_COMMUNITY_URL));
    assert.ok(confirmation.includes('successfully assigned'));
    assert.ok(!confirmation.includes('claim-request'));
    assert.ok(!/maintainer.*confirm|\/assign @/i.test(confirmation));

    // Repeated /claim by the already-assigned caller handles idempotently without re-assigning or reposting WhatsApp confirmation
    const res2 = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 123 },
        comment: { user: { login: 'contributor123', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(res2.handled, false);
    assert.equal(res2.action, 'claim_already_assigned');
    assert.equal(client.state.calls.addedAssignees.length, 1);
    assert.ok(client.state.calls.createdComments[1].body.includes('already assigned'));
    assert.ok(!client.state.calls.createdComments[1].body.includes(WHATSAPP_COMMUNITY_URL));
    assert.ok(!client.state.calls.createdComments[1].body.includes(expectedMarker));
  });

  test('/claim recovers missing confirmation once when assignment succeeded earlier but confirmation comment failed', async () => {
    let failFirstComment = true;
    const expectedMarker = buildClaimConfirmationMarker('contributor123', 123);
    const client = makeIssueCommandClient({
      issue: { number: 123, state: 'open', locked: false, assignees: [] },
      onCreateComment: () => {
        if (failFirstComment) {
          failFirstComment = false;
          throw new Error('GitHub API POST /issues/123/comments failed with HTTP 502');
        }
      }
    });

    // 1. Assignment succeeds, but posting the confirmation comment fails
    await assert.rejects(
      () =>
        handleIssueComment({
          client,
          event: {
            action: 'created',
            issue: { number: 123 },
            comment: { user: { login: 'contributor123', type: 'User' }, body: '/claim' }
          }
        }),
      /HTTP 502/
    );
    assert.deepEqual(client.state.issue.assignees, [{ login: 'contributor123' }]);
    assert.equal(client.state.calls.addedAssignees.length, 1);
    assert.equal(client.state.calls.createdComments.length, 0);

    // Even a human-spoofed marker comment must NOT prevent recovery
    client.state.comments.push({
      id: 999,
      body: expectedMarker,
      user: { login: 'spoofer', type: 'User' }
    });

    // 2. Retry /claim -> detects verified existing assignment + missing trusted confirmation -> recovers once without re-assigning
    const retryRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 123 },
        comment: { user: { login: 'contributor123', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(retryRes.handled, true);
    assert.equal(retryRes.action, 'claim_confirmation_recovered');
    assert.equal(retryRes.assignee, 'contributor123');
    assert.equal(client.state.calls.addedAssignees.length, 1);
    assert.equal(client.state.calls.removedAssignees.length, 0);
    assert.equal(client.state.calls.createdComments.length, 1);
    assert.ok(client.state.calls.createdComments[0].body.includes(expectedMarker));
    assert.ok(client.state.calls.createdComments[0].body.includes(WHATSAPP_COMMUNITY_URL));

    // 3. Subsequent /claim after recovery does not post another confirmation copy
    const thirdRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 123 },
        comment: { user: { login: 'contributor123', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(thirdRes.handled, false);
    assert.equal(thirdRes.action, 'claim_already_assigned');
    assert.equal(client.state.calls.addedAssignees.length, 1);
    assert.equal(client.state.calls.createdComments.length, 2);
    assert.ok(!client.state.calls.createdComments[1].body.includes(WHATSAPP_COMMUNITY_URL));
  });

  test('/claim rejects username arguments, closed/locked issues, existing assignees, API errors, and concurrent races safely', async () => {
    // 1. Rejects /claim @other-user
    const argClient = makeIssueCommandClient();
    const argRes = await handleIssueComment({
      client: argClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim @someone-else' }
      }
    });
    assert.equal(argRes.handled, false);
    assert.equal(argClient.state.calls.addedAssignees.length, 0);

    // 2. Closed issue
    const closedClient = makeIssueCommandClient({ issue: { state: 'closed' } });
    const closedRes = await handleIssueComment({
      client: closedClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(closedRes.handled, false);
    assert.equal(closedClient.state.calls.addedAssignees.length, 0);
    assert.ok(closedClient.state.calls.createdComments[0].body.includes('closed'));

    // 3. Locked issue
    const lockedClient = makeIssueCommandClient({ issue: { locked: true } });
    const lockedRes = await handleIssueComment({
      client: lockedClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(lockedRes.handled, false);
    assert.equal(lockedClient.state.calls.addedAssignees.length, 0);
    assert.ok(lockedClient.state.calls.createdComments[0].body.includes('locked'));

    // 4. Existing assignee preserved
    const existingClient = makeIssueCommandClient({ issue: { assignees: [{ login: 'first-claimer' }] } });
    const existingRes = await handleIssueComment({
      client: existingClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'second-claimer', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(existingRes.handled, false);
    assert.equal(existingClient.state.calls.addedAssignees.length, 0);
    assert.deepEqual(existingClient.state.issue.assignees, [{ login: 'first-claimer' }]);

    // 5. Verification failure does NOT publish WhatsApp / false success
    const unverifiedClient = makeIssueCommandClient({ skipAddAssigneesEffect: true });
    const unverifiedRes = await handleIssueComment({
      client: unverifiedClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(unverifiedRes.handled, false);
    assert.ok(!unverifiedClient.state.calls.createdComments[0].body.includes(WHATSAPP_COMMUNITY_URL));

    // 6. Assignment API error does NOT publish false success
    const failApiClient = makeIssueCommandClient({ failAddAssignees: true });
    await assert.rejects(
      () =>
        handleIssueComment({
          client: failApiClient,
          event: {
            action: 'created',
            issue: { number: 25 },
            comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim' }
          }
        }),
      /HTTP 403/
    );
    assert.equal(failApiClient.state.calls.createdComments.length, 0);

    // 7. Concurrent claim race rolls back only automated second claimant and preserves first assignee
    const raceClient = makeIssueCommandClient({ simulateRaceAssignee: 'first-winner' });
    const raceRes = await handleIssueComment({
      client: raceClient,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/claim' }
      }
    });
    assert.equal(raceRes.handled, false);
    assert.equal(raceRes.action, 'claim_rolled_back_race');
    assert.deepEqual(raceClient.state.issue.assignees, [{ login: 'first-winner' }]);
    assert.ok(!raceClient.state.calls.createdComments[0].body.includes(WHATSAPP_COMMUNITY_URL));
  });

  test('/help and /status reflect autonomous /claim without requiring maintainer confirmation', async () => {
    const client = makeIssueCommandClient();
    await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/help' }
      }
    });
    await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/status' }
      }
    });

    const helpBody = client.state.calls.createdComments[0].body;
    const statusBody = client.state.calls.createdComments[1].body;
    assert.ok(helpBody.includes('Automatically assign yourself'));
    assert.ok(!/approval|withdraw a claim/i.test(helpBody));
    assert.ok(statusBody.includes('self-assign automatically'));
    assert.ok(!/from a maintainer/i.test(statusBody));
  });

  test('/assign enforces maintainer/mentor authorization (rejects triage and read)', async () => {
    const client = makeIssueCommandClient();

    const triageRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'triage-1', type: 'User' }, body: '/assign @contributor-a' }
      }
    });
    assert.equal(triageRes.handled, false);
    assert.equal(client.state.calls.addedAssignees.length, 0);

    // Maintainer succeeds and verifies fresh state
    const maintRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'maintainer-1', type: 'User' }, body: '/assign @contributor-a' }
      }
    });
    assert.equal(maintRes.handled, true);
    assert.equal(maintRes.action, 'assigned');
    assert.equal(client.state.issue.assignees[0].login, 'contributor-a');
  });

  test('/assign never overwrites an existing human assignment', async () => {
    const client = makeIssueCommandClient({
      issue: { assignees: [{ login: 'existing-human' }] }
    });

    const res = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'admin-1', type: 'User' }, body: '/assign @contributor-a' }
      }
    });

    assert.equal(res.handled, false);
    assert.equal(client.state.calls.addedAssignees.length, 0);
    assert.deepEqual(client.state.issue.assignees, [{ login: 'existing-human' }]);
  });

  test('/assign handles concurrent manual-assignment race safely via rollback of only automated target', async () => {
    const client = makeIssueCommandClient({
      simulateRaceAssignee: 'manual-assignee'
    });

    const res = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'maintainer-1', type: 'User' }, body: '/assign @contributor-a' }
      }
    });

    assert.equal(res.handled, false);
    assert.equal(res.action, 'assign_rolled_back_race');
    assert.deepEqual(client.state.issue.assignees, [{ login: 'manual-assignee' }]);
  });

  test('/unclaim and /unassign verify assignment removal cleanly', async () => {
    const client = makeIssueCommandClient({
      issue: { assignees: [{ login: 'contributor-a' }] }
    });

    const unclaimRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'contributor-a', type: 'User' }, body: '/unclaim' }
      }
    });
    assert.equal(unclaimRes.handled, true);
    assert.equal(client.state.issue.assignees.length, 0);

    // Maintainer /unassign
    client.state.issue.assignees = [{ login: 'contributor-b' }];
    const unassignRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 25 },
        comment: { user: { login: 'maintainer-1', type: 'User' }, body: '/unassign @contributor-b' }
      }
    });
    assert.equal(unassignRes.handled, true);
    assert.equal(client.state.issue.assignees.length, 0);
  });

  test('/level replaces conflicting level labels, verifies final PR state, and rejects unauthorized callers', async () => {
    const client = makeIssueCommandClient({
      useLinkedOnGet: true,
      pr: {
        number: 50,
        user: { login: 'contributor-a' },
        body: 'Closes #25',
        labels: [{ name: 'level 1' }, { name: 'level 3' }]
      }
    });

    const unauthRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 50, pull_request: {} },
        comment: { user: { login: 'triage-1', type: 'User' }, body: '/level 2' }
      }
    });
    assert.equal(unauthRes.handled, false);
    assert.equal(client.state.calls.addedLabels.length, 0);

    const authRes = await handleIssueComment({
      client,
      event: {
        action: 'created',
        issue: { number: 50, pull_request: {} },
        comment: { user: { login: 'maintainer-1', type: 'User' }, body: '/level 2' }
      }
    });
    assert.equal(authRes.handled, true);
    assert.equal(authRes.action, 'level_applied');
    const finalLabels = client.state.pr.labels.map((l) => l.name);
    assert.ok(finalLabels.includes('wocs'));
    assert.ok(finalLabels.includes('level 2'));
    assert.ok(!finalLabels.includes('level 1'));
    assert.ok(!finalLabels.includes('level 3'));
  });

  test('/level respects confirmed mentor allowlist and rejects PRs with unassigned linked issues', async () => {
    const mentors = parseMentorAllowlist('@external-mentor, mentor-two');
    const client = makeIssueCommandClient({
      useLinkedOnGet: true,
      linkedIssue: { number: 25, state: 'open', assignees: [{ login: 'someone-else' }], labels: [] },
      pr: { number: 50, user: { login: 'contributor-a' }, body: 'Closes #25', labels: [] }
    });

    assert.equal(await isAuthorizedMaintainer(client, 'external-mentor', mentors), true);

    const res = await handleIssueComment({
      client,
      confirmedMentors: mentors,
      event: {
        action: 'created',
        issue: { number: 50, pull_request: {} },
        comment: { user: { login: 'external-mentor', type: 'User' }, body: '/level 1' }
      }
    });

    assert.equal(res.handled, false);
    assert.equal(res.reason, 'Linked issue not assigned to PR author');
    assert.equal(client.state.calls.addedLabels.length, 0);
  });

  test('reports GitHub permission API failures instead of authorizing silently', async () => {
    const client = makeIssueCommandClient({ failPermissionApi: true });
    await assert.rejects(
      () => isAuthorizedMaintainer(client, 'maintainer-1', []),
      /HTTP 500/
    );
  });
});
