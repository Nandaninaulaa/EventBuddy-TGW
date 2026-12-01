/**
 * Verified Pull Request resolver for `workflow_run` automation events.
 * Resolves associated PRs strictly by comparing PR head SHA against `workflow_run.head_sha`.
 */

function matchesWorkflowRunSha(pr, run) {
  if (!pr || !run?.head_sha) return false;
  return pr.head?.sha === run.head_sha;
}

/**
 * Resolves the pull request associated with a `workflow_run` payload.
 * Supports both same-repo PRs (`workflow_run.pull_requests`) and fork PRs
 * where `workflow_run.pull_requests` is empty, verifying the head SHA before
 * trusting any match.
 *
 * @param {object} params
 * @param {object} params.client - GitHub API client
 * @param {object} params.run - `event.workflow_run` payload
 * @returns {Promise<{ verified: boolean, prNumber?: number, pr?: object, reason?: string }>}
 */
export async function resolvePullRequestFromWorkflowRun({ client, run }) {
  if (!run || !run.id) {
    return { verified: false, reason: 'Malformed workflow_run payload: missing workflow_run.id' };
  }

  const headSha = run.head_sha;
  const candidate = Array.isArray(run.pull_requests) ? run.pull_requests[0] : null;

  if (candidate && candidate.number) {
    if (!headSha) {
      return {
        verified: false,
        reason: `workflow_run ${run.id} is missing head_sha to verify PR #${candidate.number}`
      };
    }

    const fetchedPr = await client.getPullRequest(candidate.number);
    if (fetchedPr && fetchedPr.head?.sha === headSha) {
      return { verified: true, prNumber: fetchedPr.number || candidate.number, pr: fetchedPr };
    }

    if (fetchedPr) {
      return {
        verified: false,
        reason: `Pull request #${candidate.number} head SHA (${fetchedPr.head?.sha || 'unknown'}) does not match workflow_run head_sha (${headSha})`
      };
    }
  }

  if (!headSha) {
    return {
      verified: false,
      reason: 'No associated pull request found in workflow_run metadata and workflow_run.head_sha is missing'
    };
  }

  // Fork fallback query by head owner:branch
  const headRepoFull = run.head_repository?.full_name || '';
  const headOwner =
    run.head_repository?.owner?.login ||
    (headRepoFull.includes('/') ? headRepoFull.split('/')[0] : '');
  const headBranch = run.head_branch || '';

  if (typeof client.listPullRequests !== 'function') {
    return {
      verified: false,
      reason: `Cannot resolve fork PR for head_sha ${headSha}: client.listPullRequests unavailable`
    };
  }

  if (headOwner && headBranch) {
    const targeted = await client.listPullRequests({
      state: 'open',
      head: `${headOwner}:${headBranch}`
    });
    const exactMatches = (Array.isArray(targeted) ? targeted : []).filter((pr) =>
      matchesWorkflowRunSha(pr, run)
    );
    if (exactMatches.length === 1) {
      return { verified: true, prNumber: exactMatches[0].number, pr: exactMatches[0] };
    }
    if (exactMatches.length > 1) {
      return {
        verified: false,
        reason: `Ambiguous pull request association: ${exactMatches.length} open PRs matched SHA ${headSha}`
      };
    }
  }

  const allPrs = await client.listPullRequests({ state: 'all' });
  const exactMatches = (Array.isArray(allPrs) ? allPrs : []).filter((pr) =>
    matchesWorkflowRunSha(pr, run)
  );
  if (exactMatches.length === 1) {
    return { verified: true, prNumber: exactMatches[0].number, pr: exactMatches[0] };
  }
  if (exactMatches.length > 1) {
    return {
      verified: false,
      reason: `Ambiguous pull request association: ${exactMatches.length} PRs matched SHA ${headSha}`
    };
  }

  return {
    verified: false,
    reason: `No pull request found matching workflow_run head_sha ${headSha}`
  };
}
