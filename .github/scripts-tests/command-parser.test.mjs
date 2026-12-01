import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCommand,
  parseUsernameArg,
  extractAllLinkedIssueNumbers,
  extractLinkedIssueNumber
} from '../scripts/lib/command-parser.mjs';

describe('Command Parser & Reference Extractor', () => {
  test('parses valid standalone commands accurately', () => {
    assert.deepEqual(parseCommand('/claim'), {
      command: 'claim',
      args: [],
      rawArgs: '',
      rawLine: '/claim'
    });

    assert.deepEqual(parseCommand('  /assign   @contributor-1  '), {
      command: 'assign',
      args: ['@contributor-1'],
      rawArgs: '@contributor-1',
      rawLine: '/assign   @contributor-1'
    });

    assert.deepEqual(parseCommand('/level 2'), {
      command: 'level',
      args: ['2'],
      rawArgs: '2',
      rawLine: '/level 2'
    });

    assert.deepEqual(parseCommand('Hello!\n/unassign @bob\nThanks'), {
      command: 'unassign',
      args: ['@bob'],
      rawArgs: '@bob',
      rawLine: '/unassign @bob'
    });
  });

  test('ignores commands inside fenced code blocks, blockquotes, inline code, or prose', () => {
    assert.equal(parseCommand('```\n/claim\n```'), null);
    assert.equal(parseCommand('~~~\n/assign @someone\n~~~'), null);
    assert.equal(parseCommand('> /claim'), null);
    assert.equal(parseCommand('>`/assign @someone`'), null);
    assert.equal(parseCommand('`/claim`'), null);
    assert.equal(parseCommand('Please run /claim when ready'), null);
    assert.equal(parseCommand('/unknowncmd arg'), null);
    assert.equal(parseCommand(null), null);
  });

  test('validates GitHub usernames safely against hostile inputs', () => {
    assert.equal(parseUsernameArg('@alice-dev'), 'alice-dev');
    assert.equal(parseUsernameArg('Bob123'), 'Bob123');
    assert.equal(parseUsernameArg(''), null);
    assert.equal(parseUsernameArg('@-bad'), null);
    assert.equal(parseUsernameArg('@user;rm -rf /'), null);
    assert.equal(parseUsernameArg('@user/repo'), null);
  });

  test('extracts linked issue numbers while ignoring HTML comments and code fences', () => {
    const body = `
<!-- Closes #999 -->
<!<!--nested-->-- Fixes #777 -->
\`\`\`md
Fixes #888
\`\`\`
~~~
Resolves #555
~~~
## Description
This PR Closes #42 and resolves: #17.
\`\`\`
Resolves #444
<!-- Unclosed comment Fixes #666
`;
    assert.deepEqual(extractAllLinkedIssueNumbers(body), [42, 17]);
    assert.equal(extractLinkedIssueNumber(body), 42);
    assert.equal(extractLinkedIssueNumber('Closes #21\n<!-- Unclosed Fixes #33'), 21);
    assert.equal(extractLinkedIssueNumber('Related to #55 without closing keyword'), null);
  });
});
