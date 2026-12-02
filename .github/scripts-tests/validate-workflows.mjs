import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const WORKFLOWS_DIR = '.github/workflows';

function hasCheckoutWithRef(content, expectedRefPattern) {
  const checkoutRegex = new RegExp(
    `uses:\\s*actions\\/checkout@[0-9a-f]{40}(?:\\s*#[^\\r\\n]*)?\\r?\\n\\s+with:\\s*\\r?\\n(?:\\s+(?!-\\s)(?!#)[a-zA-Z0-9_-]+:[^\\r\\n]*\\r?\\n)*?\\s+ref:\\s*${expectedRefPattern.source}`,
    'm'
  );
  return checkoutRegex.test(content);
}

function validateWorkflows() {
  const files = fs
    .readdirSync(WORKFLOWS_DIR)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));

  console.log(`Validating ${files.length} workflow files in ${WORKFLOWS_DIR}...`);

  let hasErrors = false;

  for (const file of files) {
    const filePath = path.join(WORKFLOWS_DIR, file);
    const content = fs.readFileSync(filePath, 'utf8');
    console.log(`\nChecking ${filePath}:`);

    // 1. Disallow pull_request_target unless explicitly reviewed/needed
    if (content.includes('pull_request_target')) {
      console.error(`  ❌ Forbidden trigger: pull_request_target detected in ${file}. Use pull_request, issue_comment, or workflow_run instead.`);
      hasErrors = true;
    } else {
      console.log('  ✔ Zero pull_request_target triggers');
    }

    // 2. Require explicit least-privilege permissions block per workflow
    if (!/^\s*permissions:/m.test(content)) {
      console.error(`  ❌ Missing permissions block in ${file}.`);
      hasErrors = true;
    } else {
      console.log('  ✔ Explicit permissions block present');
    }

    const permMatch = content.match(/^permissions:[ \t]*\r?\n((?:[ \t]+[a-z-]+:[ \t]*(?:read|write)[ \t]*(?:\r?\n|$))+)/m);
    const declaredPerms = {};
    if (!permMatch) {
      console.error(`  ❌ Could not parse top-level permissions block in ${file}.`);
      hasErrors = true;
    } else {
      for (const pLine of permMatch[1].trim().split(/\r?\n/)) {
        const kv = pLine.trim().match(/^([a-z-]+):\s*(read|write)$/);
        if (kv) declaredPerms[kv[1]] = kv[2];
      }
    }

    const expectedPermissionsByWorkflow = {
      'ci.yml': { contents: 'read' },
      'codeql.yml': { actions: 'read', contents: 'read', 'security-events': 'write' },
      'issue-intake.yml': { contents: 'read', 'issues': 'write' },
      'issue-commands.yml': { contents: 'read', 'issues': 'write', 'pull-requests': 'write' },
      'pull-request-policy.yml': { contents: 'read', 'pull-requests': 'read', 'issues': 'read' },
      'pull-request-label-check.yml': { contents: 'read', 'pull-requests': 'read', 'issues': 'read' },
      'pull-request-intake.yml': { contents: 'read', 'pull-requests': 'write' },
      'pull-request-labeler.yml': { contents: 'read', issues: 'read', 'pull-requests': 'write' },
      'pull-request-summary.yml': { contents: 'read', actions: 'read', 'pull-requests': 'write' }
    };

    const expectedPerms = expectedPermissionsByWorkflow[file];
    if (expectedPerms) {
      const actualKeys = Object.keys(declaredPerms).sort();
      const expectedKeys = Object.keys(expectedPerms).sort();
      const sameKeys = JSON.stringify(actualKeys) === JSON.stringify(expectedKeys);
      const sameVals = sameKeys && expectedKeys.every((k) => declaredPerms[k] === expectedPerms[k]);
      if (!sameVals) {
        console.error(
          `  ❌ Unexpected permissions in ${file}: got ${JSON.stringify(declaredPerms)}, expected ${JSON.stringify(expectedPerms)}.`
        );
        hasErrors = true;
      } else {
        console.log(`  ✔ Least-privilege permissions verified: ${JSON.stringify(declaredPerms)}`);
      }
    }

    // 3. Enforce full 40-character commit SHA pinning on all external actions
    const usesMatches = content.matchAll(/uses:\s*([^\s#]+)(?:\s*#\s*([^\s\r\n]+))?/g);
    for (const match of usesMatches) {
      const actionRef = match[1];
      const commentTag = match[2];
      const parts = actionRef.split('@');
      if (parts.length !== 2 || !/^[0-9a-f]{40}$/i.test(parts[1])) {
        console.error(`  ❌ Unpinned action reference: ${actionRef}. Must pin to a full 40-char commit SHA.`);
        hasErrors = true;
      } else {
        console.log(`  ✔ Pinned action: ${parts[0]}@${parts[1].slice(0, 7)} (${commentTag || 'no tag comment'})`);
      }
    }

    // 4. Reject unsafe concurrency combinations (queue + cancel-in-progress: true)
    if (content.includes('queue:') && /cancel-in-progress:\s*true/.test(content)) {
      console.error(`  ❌ Unsafe concurrency configuration in ${file}: queue cannot be combined with cancel-in-progress: true.`);
      hasErrors = true;
    }

    // 5. Reject direct untrusted GitHub event expression interpolation inside run blocks
    const lines = content.split(/\r?\n/);
    let inRun = false;
    let runIndent = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const runMatch = line.match(/^(\s*)run:\s*/);
      if (runMatch) {
        inRun = true;
        runIndent = runMatch[1].length;
        if (/\${{\s*github\.event\.(comment|issue|pull_request|head_commit)\./i.test(line)) {
          console.error(`  ❌ Untrusted GitHub expression in run line ${i + 1}: ${line}`);
          hasErrors = true;
        }
        continue;
      }

      if (inRun) {
        if (line.trim() === '') continue;
        const indent = line.match(/^(\s*)/)[1].length;
        if (indent <= runIndent && /^[a-zA-Z0-9_-]+:/.test(line.trim())) {
          inRun = false;
        } else if (/\${{\s*github\.event\.(comment|issue|pull_request|head_commit)\./i.test(line)) {
          console.error(`  ❌ Untrusted GitHub expression in run block line ${i + 1}: ${line}`);
          hasErrors = true;
        }
      }
    }

    // 6. Workflow-specific invariants
    if (file === 'ci.yml' && !content.includes('name: Automation & Workflow Validation')) {
      console.error('  ❌ ci.yml must include the Automation & Workflow Validation job.');
      hasErrors = true;
    }
    if (file === 'pull-request-summary.yml') {
      if (!hasCheckoutWithRef(content, /\$\{\{\s*github\.event\.repository\.default_branch\s*\}\}/)) {
        console.error('  ❌ pull-request-summary.yml must only check out the trusted default branch.');
        hasErrors = true;
      }
      if (/head\.(sha|ref)/.test(content) || content.includes('download-artifact')) {
        console.error('  ❌ pull-request-summary.yml must never touch PR head refs or download PR artifacts.');
        hasErrors = true;
      }
    }
    if (file === 'pull-request-intake.yml') {
      if (!hasCheckoutWithRef(content, /\$\{\{\s*github\.event\.repository\.default_branch\s*\}\}/)) {
        console.error('  ❌ pull-request-intake.yml must only check out the trusted default branch.');
        hasErrors = true;
      }
      if (/head\.(sha|ref)/.test(content) || content.includes('download-artifact')) {
        console.error('  ❌ pull-request-intake.yml must never touch PR head refs or download PR artifacts.');
        hasErrors = true;
      }
    }
    if (file === 'pull-request-labeler.yml') {
      if (!hasCheckoutWithRef(content, /\$\{\{\s*github\.event\.repository\.default_branch\s*\}\}/)) {
        console.error('  ❌ pull-request-labeler.yml must only check out the trusted default branch.');
        hasErrors = true;
      }
      if (/head\.(sha|ref)/.test(content) || content.includes('download-artifact')) {
        console.error('  ❌ pull-request-labeler.yml must never touch PR head refs or download PR artifacts.');
        hasErrors = true;
      }
    }
    if (file === 'pull-request-policy.yml') {
      if (!hasCheckoutWithRef(content, /\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}/)) {
        console.error('  ❌ pull-request-policy.yml actions/checkout step must explicitly configure ref: ${{ github.event.pull_request.base.sha }}.');
        hasErrors = true;
      } else {
        console.log('  ✔ Trusted PR base SHA checkout enforced');
      }
      if (/head\.(sha|ref)/.test(content)) {
        console.error('  ❌ pull-request-policy.yml must never reference PR head checkout refs.');
        hasErrors = true;
      }
      if (!content.includes('if [ -f .github/scripts/pr-policy.mjs ]; then') || !content.includes('Bootstrap Notice')) {
        console.error('  ❌ pull-request-policy.yml must verify .github/scripts/pr-policy.mjs exists in trusted checkout and emit an explicit Bootstrap Notice when absent.');
        hasErrors = true;
      } else {
        console.log('  ✔ Explicit trusted-base bootstrap guard verified');
      }
    }
    if (file === 'pull-request-label-check.yml') {
      if (!hasCheckoutWithRef(content, /\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}/)) {
        console.error('  ❌ pull-request-label-check.yml actions/checkout step must explicitly configure ref: ${{ github.event.pull_request.base.sha }}.');
        hasErrors = true;
      } else {
        console.log('  ✔ Trusted PR base SHA checkout enforced');
      }
      if (/head\.(sha|ref)/.test(content)) {
        console.error('  ❌ pull-request-label-check.yml must never reference PR head checkout refs.');
        hasErrors = true;
      }
      if (!content.includes('if [ -f .github/scripts/pr-label-check.mjs ]; then') || !content.includes('Bootstrap Notice')) {
        console.error('  ❌ pull-request-label-check.yml must verify .github/scripts/pr-label-check.mjs exists in trusted checkout and emit an explicit Bootstrap Notice when absent.');
        hasErrors = true;
      } else {
        console.log('  ✔ Explicit trusted-base bootstrap guard verified');
      }
    }
  }

  // Ensure all required governance & automation workflows are present
  for (const requiredWorkflow of [
    'pull-request-policy.yml',
    'pull-request-label-check.yml',
    'pull-request-intake.yml',
    'pull-request-labeler.yml',
    'pull-request-summary.yml'
  ]) {
    if (!files.includes(requiredWorkflow)) {
      console.error(`  ❌ Required workflow file missing: ${requiredWorkflow}`);
      hasErrors = true;
    }
  }

  // 7. Validate dependabot.yml, labeler.yml, and ISSUE_TEMPLATE configuration files (tabs, formatting, required fields)
  console.log('\nChecking .github configuration YAML files...');
  const configFiles = [
    '.github/dependabot.yml',
    '.github/labeler.yml',
    ...fs
      .readdirSync('.github/ISSUE_TEMPLATE')
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
      .map((f) => path.join('.github/ISSUE_TEMPLATE', f))
  ];
  for (const cfg of configFiles) {
    const raw = fs.readFileSync(cfg, 'utf8');
    if (/\t/.test(raw)) {
      console.error(`  ❌ Tab character detected in YAML file: ${cfg}`);
      hasErrors = true;
    } else if (cfg.endsWith('dependabot.yml')) {
      if (!/^version:\s*2/m.test(raw) || !/^updates:/m.test(raw)) {
        console.error(`  ❌ Invalid dependabot.yml: missing version: 2 or updates:`);
        hasErrors = true;
      } else {
        console.log(`  ✔ Configuration valid: ${cfg}`);
      }
    } else if (cfg.endsWith('labeler.yml')) {
      if (/\blevel\s+[123]\b|\bwocs\b/i.test(raw)) {
        console.error('  ❌ Invalid labeler.yml: automatic rules must never configure wocs or difficulty level labels.');
        hasErrors = true;
      } else {
        console.log(`  ✔ Configuration valid: ${cfg}`);
      }
    } else if (cfg.endsWith('config.yml')) {
      if (!/blank_issues_enabled:\s*(true|false)/.test(raw)) {
        console.error(`  ❌ Invalid issue template config.yml: missing blank_issues_enabled`);
        hasErrors = true;
      } else {
        console.log(`  ✔ Configuration valid: ${cfg}`);
      }
    } else {
      if (!/^name:/m.test(raw) || !/^description:/m.test(raw) || !/^body:/m.test(raw)) {
        console.error(`  ❌ Invalid issue form template: ${cfg}`);
        hasErrors = true;
      } else {
        console.log(`  ✔ Configuration valid: ${cfg}`);
      }
    }
  }

  // 8. Run actionlint if installed locally or in CI
  console.log('\nChecking workflow syntax with actionlint (if installed)...');
  try {
    execSync('actionlint', { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
    console.log('  ✔ actionlint PASSED with 0 errors.');
  } catch (err) {
    const msg = `${err.stderr || ''} ${err.stdout || ''} ${err.message || ''}`;
    if (err.code === 'ENOENT' || msg.includes('not recognized') || msg.includes('not found')) {
      console.log('  ℹ actionlint binary not found locally; structural rules passed and CI enforces actionlint.');
    } else {
      console.error('  ❌ actionlint reported errors:\n', err.stdout || err.stderr || err.message);
      hasErrors = true;
    }
  }

  if (hasErrors) {
    console.error('\nWorkflow security & pinning validation FAILED.');
    process.exit(1);
  } else {
    console.log('\nAll workflow files PASSED security & pinning validation.');
  }
}

validateWorkflows();
