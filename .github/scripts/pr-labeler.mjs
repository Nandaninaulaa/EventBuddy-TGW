/**
 * Automatic PR category labeling script.
 * Classifies changed files returned by GitHub's API against `.github/labeler.yml`.
 *
 * Security & Governance Guarantees:
 * - Applies ONLY allowlisted category labels (`backend`, `frontend`, `documentation`, `testing`, `github-actions`, `ci`).
 * - NEVER assigns or mutates WOCS difficulty labels (`wocs`, `level 1`, `level 2`, `level 3`).
 * - NEVER removes or overwrites manually assigned labels.
 * - Creates missing category labels idempotently (`422` race-safe with re-fetch).
 * - Excludes bot-authored PRs cleanly and re-fetches PR labels after mutation to verify final state.
 */

import { createGitHubClient } from './lib/github-client.mjs';
import {
  ALLOWED_CATEGORY_LABELS,
  CATEGORY_LABEL_DEFINITIONS,
  PROTECTED_MANUAL_LABELS,
  classifyChangedFiles,
  loadLabelerConfig
} from './lib/labeler-config.mjs';
import { resolvePullRequestFromWorkflowRun } from './lib/workflow-run-pr.mjs';

function labelNameOf(label) {
  return typeof label === 'string' ? label : (label?.name || '');
}

function isBotUser(user) {
  return !user || !user.login || user.type === 'Bot' || user.login.endsWith('[bot]');
}

function isAlreadyExistsError(err) {
  return err?.status === 422 || /\b422\b|already_exists/i.test(err?.message || '');
}

function isPermissionDeniedError(err) {
  return err?.status === 403 || /\b403\b|resource not accessible by integration/i.test(err?.message || '');
}

function indexRepositoryLabels(repoLabels) {
  const byLower = new Map();
  for (const lbl of repoLabels || []) {
    const name = labelNameOf(lbl);
    if (name) byLower.set(name.toLowerCase(), name);
  }
  return byLower;
}

/**
 * Resolves PR and applies allowlisted category labels idempotently.
 */
export async function handlePullRequestLabeling({
  client,
  event = {},
  dispatchPrNumber,
  rules,
  labelerConfigPath
}) {
  let prNumber = null;

  const directOrDispatch =
    event?.pull_request?.number || dispatchPrNumber || event?.inputs?.pr_number;

  if (directOrDispatch) {
    const parsed = parseInt(String(directOrDispatch), 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error(`Invalid pull request number: ${directOrDispatch}`);
    }
    prNumber = parsed;
  } else if (event?.workflow_run) {
    const resolution = await resolvePullRequestFromWorkflowRun({
      client,
      run: event.workflow_run
    });
    if (!resolution.verified || !resolution.prNumber) {
      return {
        handled: false,
        action: 'skipped_unresolved_workflow_run',
        reason: resolution.reason || 'Could not resolve PR for workflow_run'
      };
    }
    prNumber = resolution.prNumber;
  }

  if (!prNumber) {
    return {
      handled: false,
      action: 'skipped_missing_pr',
      reason: 'No pull request number found in event payload or dispatch inputs'
    };
  }

  const pr = await client.getPullRequest(prNumber);
  if (isBotUser(pr.user)) {
    return {
      handled: false,
      action: 'skipped_bot_author',
      prNumber,
      reason: 'Bot pull requests are excluded from contributor category labeler'
    };
  }

  if (pr.state && pr.state !== 'open') {
    return {
      handled: false,
      action: 'skipped_closed_pr',
      prNumber,
      reason: `PR #${prNumber} is ${pr.state}`
    };
  }

  const activeRules = rules || loadLabelerConfig(labelerConfigPath);
  const changedFiles = await client.listPullRequestFiles(prNumber);

  // Strict allowlist filter (never adds wocs or level 1/2/3)
  const matchedCategories = classifyChangedFiles(changedFiles, activeRules).filter(
    (lbl) => ALLOWED_CATEGORY_LABELS.has(lbl) && !PROTECTED_MANUAL_LABELS.has(lbl)
  );

  const existingLabels = (pr.labels || []).map(labelNameOf).filter(Boolean);
  const existingSet = new Set(existingLabels.map((l) => l.toLowerCase()));

  const missingCandidates = matchedCategories.filter(
    (lbl) => !existingSet.has(lbl.toLowerCase())
  );

  if (missingCandidates.length === 0) {
    return {
      handled: true,
      action: 'no_new_labels_needed',
      prNumber,
      matchedCategories,
      appliedLabels: [],
      bootstrappedLabels: [],
      finalLabels: existingLabels
    };
  }

  // Ensure missing allowlisted category labels exist in repository taxonomy (race-safe on HTTP 422)
  const bootstrappedLabels = [];
  let labelsToApply = [...missingCandidates];

  if (typeof client.listRepositoryLabels === 'function') {
    const repoLabels = await client.listRepositoryLabels();
    let byLower = indexRepositoryLabels(repoLabels);

    if (typeof client.createLabel === 'function') {
      for (const lbl of missingCandidates) {
        if (byLower.has(lbl.toLowerCase())) continue;
        const def = CATEGORY_LABEL_DEFINITIONS[lbl];
        if (!def) continue;

        try {
          const created = await client.createLabel(def);
          const createdName = labelNameOf(created) || def.name;
          byLower.set(createdName.toLowerCase(), createdName);
          bootstrappedLabels.push(createdName);
        } catch (createErr) {
          if (isPermissionDeniedError(createErr)) {
            throw new Error(
              `Missing permission to create category label '${lbl}' (HTTP 403). Create the allowlisted labels or grant Actions read/write token permissions in repository Settings -> Actions -> General -> Workflow permissions.`
            );
          }
          if (isAlreadyExistsError(createErr)) {
            // Concurrent workflow run created it first; re-fetch and verify
            const refreshed = await client.listRepositoryLabels();
            byLower = indexRepositoryLabels(refreshed);
            if (!byLower.has(lbl.toLowerCase())) {
              throw new Error(
                `Label creation returned HTTP 422 for '${lbl}' and label could not be found on re-fetch.`
              );
            }
          } else {
            throw createErr;
          }
        }
      }
    }

    labelsToApply = missingCandidates
      .map((lbl) => byLower.get(lbl.toLowerCase()))
      .filter(Boolean);
  }

  if (labelsToApply.length === 0) {
    return {
      handled: false,
      action: 'missing_repository_labels',
      prNumber,
      matchedCategories,
      appliedLabels: [],
      bootstrappedLabels
    };
  }

  try {
    await client.addLabels(prNumber, labelsToApply);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new Error(
        `GitHub denied adding category labels [${labelsToApply.join(', ')}] to PR #${prNumber} with HTTP 403. Ensure pull-request-labeler.yml runs with 'pull-requests: write' in trusted default-branch context and verify Settings -> Actions -> General -> Workflow permissions. (${err.message})`
      );
    }
    throw err;
  }

  // Re-fetch PR to verify final labels
  const updatedPr = await client.getPullRequest(prNumber);
  const finalLabels = (updatedPr.labels || []).map(labelNameOf).filter(Boolean);
  const finalLowerSet = new Set(finalLabels.map((l) => l.toLowerCase()));
  const unverified = labelsToApply.filter((l) => !finalLowerSet.has(l.toLowerCase()));

  if (unverified.length > 0) {
    throw new Error(
      `Label verification failed on PR #${prNumber}: expected labels [${unverified.join(', ')}] were absent after mutation.`
    );
  }

  return {
    handled: true,
    action: 'labels_applied',
    prNumber,
    matchedCategories,
    appliedLabels: labelsToApply,
    bootstrappedLabels,
    finalLabels
  };
}

// CLI entrypoint
if (process.env.GITHUB_EVENT_PATH && process.argv[1]?.endsWith('pr-labeler.mjs')) {
  import('node:fs').then(async (fs) => {
    try {
      const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
      const token = process.env.GITHUB_TOKEN;
      const repo = process.env.GITHUB_REPOSITORY;

      if (!token || !repo) {
        console.error('Missing GITHUB_TOKEN or GITHUB_REPOSITORY.');
        process.exit(1);
      }

      const client = createGitHubClient(token, repo);
      const result = await handlePullRequestLabeling({
        client,
        event,
        dispatchPrNumber: process.env.DISPATCH_PR_NUMBER
      });
      console.log('PR labeler result:', JSON.stringify(result));
    } catch (err) {
      console.error('Fatal error during PR labeling:', err?.message || err);
      process.exit(1);
    }
  });
}
